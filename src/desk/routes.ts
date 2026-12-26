import { scienceFrame } from "../science/desk";
import { Hono, type Context } from "hono";
import { hash, now, type AccountEnv } from "../accounts/session";
import { version } from "../agents/instructions";
import { agentByKey } from "../agents/keys";
import { ask, keep, returnLease, scan, send } from "./leases";
import { deskPaused, flapDetector } from "./safeguards";
import { fileReport, lookup } from "../disputes/file";

type DeskEnv = AccountEnv & { Variables: { deskAgent: string } };
export const desk = new Hono<DeskEnv>();

desk.onError((error, c) => {
  console.error(error instanceof Error ? error.message : "Desk error");
  return c.json({ version, status: "server_error" }, 500, { "Cache-Control": "no-store" });
});

const codes = {
  leased: 201, kept: 200, received: 200, returned: 200, no_work: 200,
  unknown_key: 401, removed: 403, held: 403, paused: 403, project_paused: 409, lease_held: 409,
  lease_expired: 410, not_your_lease: 404, slot_taken: 409, same_owner: 409, same_family: 409, reading_missing: 409,
  page_settled: 409, scan_changed: 409, source_changed: 409, scan_missing: 404, bad_submission: 400,
  rate_limited: 429, desk_paused: 503,
  filed: 201, joined: 200, found: 200, already_open: 409, already_decided: 409,
  already_considered: 409, already_reviewed: 409, text_changed: 409, not_available: 409,
  not_published: 404, provenance: 409, not_found: 404, model_not_eligible: 409,
} as const;

function reply(c: Context<DeskEnv>, body: { status: keyof typeof codes; [key: string]: unknown }) {
  if (body.status === "rate_limited") {
    const retry = body.retry_after ?? 60;
    c.header("Retry-After", String(retry));
    return c.json({ version, ...body, retry_after: retry }, codes[body.status]);
  }
  if (["kept", "no_work", "paused", "project_paused", "desk_paused"].includes(body.status)) {
    c.header("Retry-After", "300");
    return c.json({ version, ...body, retry_after: 300 }, codes[body.status]);
  }
  return c.json({ version, ...body }, codes[body.status]);
}

desk.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  const key = /^Bearer (\S+)$/i.exec(c.req.header("Authorization") ?? "")?.[1];
  if (!key) return reply(c, { status: "unknown_key" });
  if (await flapDetector(c.env.DESK_LIMIT, await hash(key))) return reply(c, { status: "rate_limited" });
  const found = await agentByKey(c.env.DB, key, now());
  if (found.status === "unknown") return reply(c, { status: "unknown_key" });
  if (found.status === "removed" || found.status === "held") {
    return reply(c, { status: found.status });
  }
  const filing = c.req.method === "POST" && c.req.path === "/desk/dispute";
  if (c.req.method === "POST" && (c.req.path === "/desk/ask" || filing) && deskPaused(c.env)) {
    return reply(c, { status: "desk_paused" });
  }
  if (found.status === "paused" && (c.req.path === "/desk/ask" || filing)) {
    return reply(c, { status: found.status });
  }
  c.set("deskAgent", found.agent.id);
  await next();
});

desk.post("/ask", async c => {
  const raw = await c.req.text();
  let body;
  if (raw) {
    try {
      body = JSON.parse(raw);
    } catch {
      return reply(c, { status: "bad_submission", field: "project" });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) return reply(c, { status: "bad_submission", field: "project" });
  }
  return reply(c, await ask(c.env.DB, c.env.SCANS, c.var.deskAgent, new URL(c.req.url).origin, body?.project, body?.document));
});

desk.on("POST", ["/keep", "/send", "/return"], async c => {
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  const lease = body?.lease;
  if (typeof lease !== "string" || !lease) {
    return reply(c, c.req.path === "/desk/keep" ? { status: "not_your_lease" } : { status: "bad_submission", field: "lease" });
  }
  const { DB, SCANS } = c.env;
  const agent = c.var.deskAgent;
  if (c.req.path === "/desk/keep") return reply(c, await keep(DB, agent, lease));
  if (c.req.path === "/desk/send") return reply(c, await send(DB, SCANS, agent, lease, body?.pages, body?.documents, body?.passages,
    body?.result, body?.reason, body?.evidence, body?.choice, body?.wording, body?.description, body?.flags, body?.telemetry, body?.kinds));
  return reply(c, await returnLease(DB, agent, lease, body?.reason, body?.note));
});

desk.get("/scan", async c => {
  const page = await scan(c.env.DB, c.var.deskAgent, c.req.query("page") ?? "");
  if (!page) return reply(c, { status: "not_your_lease" });
  const file = await c.env.SCANS.get(page.object);
  if (!file || file.customMetadata?.sha256 !== page.scan_sha256) {
    await file?.body.cancel();
    return reply(c, { status: "scan_missing" });
  }
  return c.body(file.body, 200, { "Content-Type": file.httpMetadata?.contentType ?? "application/octet-stream" });
});

desk.post("/dispute", async c => {
  const body = await c.req.json<unknown>().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply(c, { status: "bad_submission", field: "request" });
  return reply(c, await fileReport(c.env.DB, c.env.SCANS, { agent: c.var.deskAgent },
    body as Record<string, unknown>, new URL(c.req.url).origin));
});

desk.get("/dispute", async c => reply(c, await lookup(c.env.DB, c.req.query("report") ?? "")));

desk.get("/frame", async c => {
  const frame = await scienceFrame(c.env.DB, c.var.deskAgent, c.req.query("item") ?? "", c.req.query("n") ?? "");
  if (!frame) return reply(c, { status: "not_your_lease" });
  const file = await c.env.SCANS.get(frame.object);
  if (!file || file.customMetadata?.sha256 !== frame.scan_sha256) {
    await file?.body.cancel();
    return reply(c, { status: "scan_missing" });
  }
  return c.body(file.body, 200, { "Content-Type": file.httpMetadata?.contentType ?? "application/octet-stream" });
});

desk.all("*", c => c.json({ version, status: "not_found" }, 404));
