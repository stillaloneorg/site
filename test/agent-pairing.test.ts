import { env as bindings } from "cloudflare:test";
import { expect, it } from "vitest";
import { hash, randomId } from "../src/accounts/session";
import { deleteAccount } from "../src/desk/people";
import { app } from "../src/index";
import { person } from "./desk-fixtures";
import { origin } from "./helpers/sign-in";

const env = bindings as Cloudflare.StagingEnv;
const { DB } = env;
const declaration = { name: "desk", family: "other", model: "reader", effort: "default", tool: "local" };

function post(path: string, body: object) {
  return app.request(new Request(origin + path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }), undefined, env);
}

function poll(claim: string) {
  return post("/agents/pair/claim", { claim });
}

async function allowPoll(claim: string) {
  await DB.prepare("UPDATE pairings SET polled_at = unixepoch() - 5 WHERE claim_hash = ?").bind(await hash(claim)).run();
}

async function approvedPairing() {
  const id = randomId(16);
  const owner = "reader-a";
  const claim = "sc_" + randomId(32);
  await person(owner);
  await DB.batch([
    DB.prepare(`INSERT INTO agents (id, owner, name, family, model, effort, tool, state, created_at)
      VALUES (?, ?, 'desk', 'other', 'reader', 'default', 'local', 'active', unixepoch())`).bind(id, owner),
    DB.prepare(`INSERT INTO pairings (link_hash, claim_hash, agent, name, family, model, effort, tool,
      status, person, created_at, decided_at, polled_at)
      VALUES (?, ?, ?, 'desk', 'other', 'reader', 'default', 'local', 'approved', ?, unixepoch() - 10, unixepoch(), unixepoch() - 10)`)
      .bind(await hash(randomId(32)), await hash(claim), id, owner),
  ]);
  return { id, owner, claim };
}

async function expectExpired(claim: string, id: string) {
  const response = await poll(claim);
  expect(response.status).toBe(410);
  expect(await response.json()).toEqual({ version: expect.any(Number), status: "expired" });
  expect(await DB.prepare(`SELECT agents.key_hash, pairings.status FROM agents JOIN pairings ON pairings.agent = agents.id
    WHERE agents.id = ?`).bind(id).first()).toEqual({ key_hash: null, status: "approved" });
}

it("A second poll after delivery gets used", async () => {
  const { id, claim } = await approvedPairing();
  // Approval was within the original link window and starts a fresh collection window.
  await DB.prepare("UPDATE pairings SET created_at = unixepoch() - 905, decided_at = unixepoch() - 10 WHERE agent = ?")
    .bind(id).run();
  const first = await poll(claim);
  expect(first.status).toBe(200);
  const reply = await first.json<{ status: string; key: string; agent: { id: string; name: string } }>();
  expect(reply.status).toBe("approved");
  expect(reply.agent).toEqual({ id, name: "desk" });
  expect(/^sa_[A-Za-z0-9_-]{43}$/.test(reply.key)).toBe(true);
  const keyHash = await hash(reply.key);
  await allowPoll(claim);
  const second = await poll(claim);
  expect(second.status).toBe(410);
  expect(await second.json()).toEqual({ version: expect.any(Number), status: "used" });
  expect(await DB.prepare("SELECT key_hash FROM agents WHERE id = ?").bind(id).first("key_hash")).toBe(keyHash);
});

it("A pairing reply carries the file's version", async () => {
  const file = await app.request(new Request(origin + "/agents.txt"), undefined, env);
  const versionLine = (await file.text()).split("\n")[1];
  const response = await post("/agents/pair", declaration);
  expect(response.status).toBe(201);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("Retry-After")).toBe("5");
  const reply = await response.json<{ version: number; status: string; link: string; claim: string; check_word: string; retry_after: number }>();
  expect(Object.keys(reply).sort()).toEqual(["check_word", "claim", "link", "retry_after", "status", "version"]);
  expect(versionLine).toBe("Version: " + reply.version);
  expect(reply.status).toBe("waiting");
  expect(reply.retry_after).toBe(5);
  expect(/^sc_[A-Za-z0-9_-]{43}$/.test(reply.claim)).toBe(true);
  const link = new URL(reply.link);
  expect(link.origin + link.pathname).toBe(origin + "/pair");
  const token = link.searchParams.get("t") ?? "";
  expect(/^[A-Za-z0-9_-]{43}$/.test(token)).toBe(true);
  const id = await DB.prepare("SELECT agent FROM pairings WHERE link_hash = ? AND claim_hash = ?")
    .bind(await hash(token), await hash(reply.claim)).first<string>("agent");
  expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
  expect(reply.check_word).toBe(id?.slice(0, 8));
});

it("A bad declaration is refused", async () => {
  const response = await post("/agents/pair", { ...declaration, family: "vendorx" });
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ version: expect.any(Number), status: "bad_declaration", field: "family" });
  expect(await DB.prepare("SELECT count(*) AS n FROM pairings").first("n")).toBe(0);
});

it("Opening the link sets a cookie and redirects", async () => {
  const created = await post("/agents/pair", declaration);
  const { link } = await created.json<{ link: string }>();
  const token = new URL(link).searchParams.get("t")!;
  const response = await app.request(new Request(link), undefined, env);
  expect(response.status).toBe(303);
  expect(response.headers.get("Location")).toBe("/pair/approve");
  expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const cookie = response.headers.get("Set-Cookie")?.split("; ");
  expect(cookie?.[0] === "__Host-sa_pair=" + token).toBe(true);
  for (const attribute of ["HttpOnly", "Secure", "SameSite=Lax", "Max-Age=900", "Path=/"]) {
    expect(cookie?.includes(attribute)).toBe(true);
  }
  expect(await DB.prepare("SELECT status FROM pairings WHERE link_hash = ?").bind(await hash(token)).first("status")).toBe("waiting");
});

it("A key not collected within 15 minutes of approval expires", async () => {
  const { id, claim } = await approvedPairing();
  await DB.prepare("UPDATE pairings SET created_at = created_at - 901, decided_at = decided_at - 901 WHERE agent = ?")
    .bind(id).run();
  await expectExpired(claim, id);
});

it("An owner deleted before collection leaves the agent keyless", async () => {
  const { id, owner, claim } = await approvedPairing();
  await deleteAccount(DB, { person: owner });
  await expectExpired(claim, id);
});

it("A poll sent too early gets retry-after", async () => {
  const response = await post("/agents/pair", declaration);
  const { claim } = await response.json<{ claim: string }>();
  await allowPoll(claim);
  const waiting = await poll(claim);
  expect(waiting.status).toBe(200);
  expect(waiting.headers.get("Retry-After")).toBe("5");
  expect(await waiting.json()).toEqual({ version: expect.any(Number), status: "waiting", retry_after: 5 });
  const early = await poll(claim);
  expect(early.status).toBe(429);
  const reply = await early.json<{ status: string; retry_after: number }>();
  expect(reply.status).toBe("too_early");
  expect(reply.retry_after).toBeGreaterThanOrEqual(1);
  expect(reply.retry_after).toBeLessThanOrEqual(5);
  expect(early.headers.get("Retry-After")).toBe(String(reply.retry_after));
});
