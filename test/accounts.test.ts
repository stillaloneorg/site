import { beforeEach, describe, expect, it } from "vitest";
import { deleteAccount } from "../src/desk/people";
import {
  acceptTerms, ageLinks, device, expectError, hidden, pendingForm, redirect, signedInPerson, testEnv,
} from "./helpers/sign-in";

const email = "marta@example.org";
let env: ReturnType<typeof testEnv>;
let browser: ReturnType<typeof device>;

beforeEach(() => {
  env = testEnv();
  browser = device(env);
});

function accountCounts() {
  return env.DB.prepare(`SELECT (SELECT count(*) FROM people) AS people,
    (SELECT count(*) FROM handles) AS handles, (SELECT count(*) FROM events) AS events,
    (SELECT count(*) FROM sessions) AS sessions`).first();
}

async function expectSession(cookie: string, person: string) {
  const sessions = await env.DB.prepare("SELECT person, id_hash FROM sessions").all();
  expect(sessions.results).toEqual([{ person, id_hash: expect.any(String) }]);
  const token = cookie.slice("__Host-sa_session=".length);
  const binary = atob(token.replaceAll("-", "+").replaceAll("_", "/"));
  const digests = [];
  // Either the cookie text or its decoded random bytes can be the SHA-256 input.
  for (const input of [new TextEncoder().encode(token), Uint8Array.from(binary, c => c.charCodeAt(0))]) {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", input));
    digests.push(Array.from(hash, b => b.toString(16).padStart(2, "0")).join(""),
      btoa(String.fromCharCode(...hash)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, ""));
  }
  expect(digests).toContain(String(sessions.results[0].id_hash).replace(/=+$/, ""));
}

describe("Handle", () => {
  it("A valid handle is accepted", async () => {
    const form = await pendingForm(env, browser, email);
    expect(form).toContain("Choose your handle");
    expect(form).not.toMatch(/display[ _-]?name/i);
    redirect(await acceptTerms(browser, form, { handle: "marta_r" }), "/");
    expect(await env.DB.prepare("SELECT handle FROM people WHERE email = ?").bind(email).first())
      .toEqual({ handle: "marta_r" });
  });

  it("A handle with capitals or a hyphen is refused with the rule shown", async () => {
    const form = await pendingForm(env, browser, email);
    const page = await acceptTerms(browser, form, { handle: "Marta-R" });
    expect(await page.text()).toContain("Use 3 to 20 characters: lowercase letters, digits and underscore.");
    expect(await env.DB.prepare("SELECT id FROM people").first()).toBeNull();
  });

  it("A reserved word is refused", async () => {
    const form = await pendingForm(env, browser, email);
    for (const handle of ["admin", "stillalone", "still_alone", "api", "agents", "moderator", "staff"]) {
      const page = await acceptTerms(browser, form, { handle });
      expect(await page.text(), handle).toContain("That handle is not available.");
    }
    expect(await env.DB.prepare("SELECT id FROM people").first()).toBeNull();
  });

  it("A handle held by a deleted account is refused", async () => {
    const { person } = await signedInPerson(env, { handle: "old_hand" });
    await deleteAccount(env.DB, { person });
    expect(await env.DB.prepare("SELECT handle FROM people WHERE id = ?").bind(person).first()).toEqual({ handle: null });
    const form = await pendingForm(env, browser, "new@example.org");
    expect(await (await acceptTerms(browser, form, { handle: "old_hand" })).text()).toContain("That handle is not available.");
    expect(await env.DB.prepare("SELECT id FROM people WHERE deleted_at IS NULL").first()).toBeNull();
  });

  it("A concurrent sign-up claims the email or GitHub id first", async () => {
    for (const conflict of ["email", "github_id"]) {
      const address = conflict + "@example.org";
      const form = await pendingForm(env, browser, address);
      // The email flow supplies the opaque cookie and its matching pending row.
      if (conflict === "github_id") {
        await env.DB.prepare("UPDATE pending_sign_ups SET github_id = 1 WHERE email = ?").bind(address).run();
      }
      await env.DB.prepare("INSERT INTO people (id, email, github_id, joined_at) VALUES (?, ?, ?, 0)")
        .bind(conflict, conflict === "email" ? address : "claimed@example.org", conflict === "github_id" ? 1 : null).run();
      const before = await accountCounts();
      const result = await acceptTerms(browser, form, { handle: "available" });
      expect(result.headers.getSetCookie().some(line => /^__Host-sa_session=[^;]/.test(line))).toBe(false);
      if (conflict === "email") {
        const page = await browser.get(redirect(result, "/sign-in?signup=expired"));
        expectError(await page.text(), "Sign-up could not finish. Sign in again to continue.");
      } else {
        const page = result.headers.has("Location") ? await browser.get(redirect(result)) : result;
        expectError(await page.text(), "GitHub sign-up could not finish. Sign in with GitHub again.");
      }
      expect(await accountCounts()).toEqual(before);
    }
  });
});

describe("Terms at sign-up", () => {
  it("Sign-up without the box ticked is refused", async () => {
    const form = await pendingForm(env, browser, email);
    const result = await browser.post("/sign-up", { handle: "marta_r", terms_version: hidden(form, "terms_version") });
    expectError(await result.text(), "Accept the Terms to create your account.");
    expect(await accountCounts()).toEqual({ people: 0, handles: 0, events: 0, sessions: 0 });
  });

  it("An accepted sign-up writes the joined event with the Terms version", async () => {
    const form = await pendingForm(env, browser, email);
    expect(hidden(form, "terms_version")).toBe("1");
    const before = Math.floor(Date.now() / 1000);
    const result = await acceptTerms(browser, form, { handle: "marta_r" });
    redirect(result, "/");
    const session = result.headers.getSetCookie().find(line => line.startsWith("__Host-sa_session="));
    expect(session).toBeDefined();
    for (const attr of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"]) {
      expect(session!.toLowerCase().split(";").map(part => part.trim())).toContain(attr.toLowerCase());
    }
    const person = await env.DB.prepare("SELECT id, terms_version, terms_accepted_at FROM people WHERE email = ?")
      .bind(email).first<{ id: string; terms_version: string; terms_accepted_at: number }>();
    expect(person?.terms_version).toBe("1");
    expect(person!.terms_accepted_at).toBeGreaterThanOrEqual(before);
    expect(person!.terms_accepted_at).toBeLessThanOrEqual(Math.floor(Date.now() / 1000));
    const events = await env.DB.prepare(`SELECT kind, action, json_extract(detail, '$.terms_version') AS version
      FROM events WHERE person = ?`).bind(person!.id).all();
    expect(events.results).toEqual([{ kind: "account", action: "joined", version: "1" }]);
    await expectSession(browser.cookie("__Host-sa_session"), person!.id);
  });

  it("A new Terms version is asked for at the next sign-in", async () => {
    const { person } = await signedInPerson(env);
    await env.DB.prepare("DELETE FROM sessions WHERE person = ?").bind(person).run();
    // Stored version 0 versus current version 1 stands in for version 1 versus 2.
    await env.DB.prepare("UPDATE people SET terms_version = '0' WHERE id = ?").bind(person).run();
    await ageLinks(env.DB, email);
    const form = await pendingForm(env, browser, email);
    expect(form).toContain("The Terms have changed");
    expect(form).not.toContain('name="handle"');
    expect(await env.DB.prepare("SELECT person FROM sessions").first()).toBeNull();
    redirect(await acceptTerms(browser, form), "/");
    expect(await env.DB.prepare("SELECT terms_version FROM people WHERE id = ?").bind(person).first())
      .toEqual({ terms_version: "1" });
    await expectSession(browser.cookie("__Host-sa_session"), person);
  });

  it("Terms changed between showing and accepting", async () => {
    const form = await pendingForm(env, browser, email);
    // Posted version 0 versus current version 1 stands in for version 1 versus 2.
    const response = await acceptTerms(browser, form, { terms_version: "0", handle: "marta_r" });
    const page = response.headers.has("Location") ? await browser.get(redirect(response)) : response;
    const current = await page.text();
    expect(current).toContain("Terms, version 1");
    expect(hidden(current, "terms_version")).toBe("1");
    expect(await accountCounts()).toEqual({ people: 0, handles: 0, events: 0, sessions: 0 });
  });
});
