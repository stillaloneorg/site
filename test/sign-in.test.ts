/// <reference types="vite/client" />

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/index";
import { safeNext } from "../src/accounts/session";
import { deleteAccount } from "../src/desk/people";
import {
  acceptTerms, ageLinks, confirmEmail, countingDb, device, expectError, fakeGitHub, githubCallbackUrl, hidden,
  origin, pendingForm, redirect, sendLink, signedInPerson, signInAgain, testEnv, type Device,
} from "./helpers/sign-in";

const email = "marta@example.org";
const other = "other@example.org";
let env: ReturnType<typeof testEnv>;
let browser: Device;

beforeEach(() => {
  env = testEnv();
  browser = device(env);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("Review document returns are parsed on this origin and re-encoded", () => {
  const next = "/review/line?document=br-an%2FARX.0.0.197%2Fd001";
  for (const value of [next, next.replaceAll("%2F", "/"), origin + next]) {
    expect(safeNext(value, origin + "/sign-in")).toBe(next);
  }
});

it("Review document returns reject ambiguous parameters and invalid document ids", () => {
  const doc = "br-an%2FARX.0.0.197%2Fd001";
  for (const query of [
    `document=${doc}&document=${doc}`, `document=${doc}&collection=y`,
    "document=br-an%2FARX.0.0.197%2Fd000", "document=bad",
    `document=${doc}%26collection%3Dy`, "document=br-an%2FARX%2Fd0001",
  ]) expect(safeNext("/review/line?" + query, origin)).toBe("/review");
  expect(safeNext("https://other.example/review/line?document=" + doc, origin)).toBe("/");
});

it("Sign-in returns keep the review document, team, join and account paths together", () => {
  const line = "/review/line?document=br-an%2FARX.0.0.197%2Fd001";
  for (const path of [line, "/team/southern-cross", "/join", "/account/team", "/account"]) {
    expect(safeNext(path, origin + "/sign-in")).toBe(path);
  }
  for (const path of ["//other.example/team/a", "/team/a/b", "/join/x", "/account?x=1"]) {
    expect(safeNext(path, origin + "/sign-in")).toBe("/");
  }
});

it("Email sign-in keeps a document through signup and a later sign-in", async () => {
  const destination = "/review/line?document=br-an%2FARX.0.0.197%2Fd001";
  for (const newAccount of [true, false]) {
    const client = device(env);
    const form = await (await client.get("/sign-in?next=" + encodeURIComponent(destination))).text();
    await returnAfterEmail(client, form, destination, newAccount);
  }
});

async function rows(sql: string, ...args: (string | number)[]) {
  return (await env.DB.prepare(sql).bind(...args).all()).results;
}

describe("Email link", () => {
  it("A new address gets a link and reaches sign-up", async () => {
    const address = "new@example.org";
    const signIn = await browser.get("/sign-in");
    expect(signIn.headers.get("Cache-Control")).toBe("no-store");
    const start = await signIn.text();
    expect(start).toContain("We email you a link that signs you in. There is no password.");
    const sent = await sendLink(browser, address, start);
    const receipt = (await sent.text()).replace(/<[^>]+>/g, "");
    for (const copy of ["Check your email", "We sent a link to " + address + ". It works once, on any device, for 15 minutes.",
      "Send a new link", "Use another address"]) expect(receipt).toContain(copy);
    expect(env.EMAIL.messages).toHaveLength(1);
    const recipients = [env.EMAIL.messages[0].to].flat();
    expect(recipients.map(to => typeof to === "string" ? to : to?.email)).toEqual([address]);
    const link = env.EMAIL.lastLink();
    const url = new URL(link);
    expect(url.origin).toBe(origin);
    expect(url.pathname).toMatch(/^\/l\/[A-Za-z0-9_-]{22}$/);
    expect(url.search).toBe("");
    const token = url.pathname.slice(3);
    const links = await rows("SELECT * FROM sign_in_links");
    expect(links).toHaveLength(1);
    expect(links[0].token_hash).toEqual(expect.any(String));
    expect(Object.values(links[0])).not.toContain(token);

    const reader = device(env);
    for (const opener of [device(env), reader]) {
      const opened = await opener.get(link);
      expect(opened.headers.get("Referrer-Policy")).toBe("no-referrer");
      expect(opened.headers.get("Cache-Control")).toBe("no-store");
      const confirm = redirect(opened, "/sign-in/confirm");
      opener.cookie("__Host-sa_link");
      const response = await opener.get(confirm);
      expect(response.headers.get("Referrer-Policy")).toBe("same-origin");
      const page = await response.text();
      for (const copy of ["Sign in as " + address, "This device will be signed in.", "Continue"]) expect(page).toContain(copy);
      expect(page).not.toContain(token);
    }
    const signup = redirect(await reader.post("/sign-in/confirm", { email: address }), "/sign-up");
    expect(await (await reader.get(signup)).text()).toContain("Choose your handle");
  });

  it("A used link shows that it was used and offers a new one", async () => {
    await signedInPerson(env);
    await ageLinks(env.DB, email);
    await sendLink(browser, email);
    redirect(await browser.get(env.EMAIL.lastLink()), "/sign-in/confirm");
    const retained = browser.cookie("__Host-sa_link");
    redirect(await browser.post("/sign-in/confirm", { email }), "/");
    const before = await rows("SELECT id_hash FROM sessions ORDER BY id_hash");
    redirect(await device(env, retained).post("/sign-in/confirm", { email }), "/sign-in?link=used");
    const page = await browser.get(redirect(await browser.get(env.EMAIL.lastLink()), "/sign-in?link=used"));
    const html = await page.text();
    expectError(html, "This link was already used. Send a new one below.");
    expect(html).toMatch(/<input\b[^>]*\bname="email"/);
    expect(html).toContain("Send link");
    expect(await rows("SELECT id_hash FROM sessions ORDER BY id_hash")).toEqual(before);
  });

  it("An expired link does not sign anyone in", async () => {
    await sendLink(browser, email);
    const link = env.EMAIL.lastLink();
    // Keep a valid confirm cookie across expiry to check the POST independently of the GET.
    redirect(await browser.get(link), "/sign-in/confirm");
    await env.DB.prepare("UPDATE sign_in_links SET created_at = created_at - 960 WHERE email = ?").bind(email).run();
    for (const response of [await device(env).get(link), await browser.post("/sign-in/confirm", { email })]) {
      const page = await browser.get(redirect(response, "/sign-in?link=expired"));
      expectError(await page.text(), "This link has expired. Send a new one below.");
    }
    expect(await rows("SELECT person FROM sessions")).toEqual([]);
    expect(await rows("SELECT person FROM pending_sign_ups")).toEqual([]);
  });

  it("A stale confirmation shows the current link's email before consuming it", async () => {
    await sendLink(browser, email);
    const first = await browser.get(redirect(await browser.get(env.EMAIL.lastLink()), "/sign-in/confirm"));
    await sendLink(browser, other);
    redirect(await browser.get(env.EMAIL.lastLink()), "/sign-in/confirm");
    const stale = await browser.post("/sign-in/confirm", { email: hidden(await first.text(), "email") });
    expect(stale.status).toBe(303);
    const form = await (await browser.get(redirect(stale, "/sign-in/confirm"))).text();
    expect(form).toContain("Sign in as " + other);
    expect(await rows("SELECT used_at FROM sign_in_links")).toEqual([{ used_at: null }, { used_at: null }]);
    expect(await rows("SELECT email FROM pending_sign_ups")).toEqual([]);
    redirect(await browser.post("/sign-in/confirm", { email: hidden(form, "email") }), "/sign-up");
    expect(await rows("SELECT email FROM pending_sign_ups")).toEqual([{ email: other }]);
  });

  it("A stale sign-up form creates no account for the current pending email", async () => {
    const first = await pendingForm(env, browser, email);
    await pendingForm(env, browser, other);
    const response = await acceptTerms(browser, first, { handle: "marta_r" });
    expect(response.status).toBe(200);
    const form = await response.text();
    expectError(form, "This form was for another sign-in. Check the details and submit again.");
    expect(hidden(form, "email")).toBe(other);
    expect(await rows("SELECT email FROM people")).toEqual([]);
    expect(await rows("SELECT email FROM pending_sign_ups ORDER BY email")).toEqual([{ email }, { email: other }]);
  });

  it("A resend inside the wait sends nothing", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
    await sendLink(browser, email);
    expect(env.EMAIL.messages).toHaveLength(1);
    await env.DB.prepare("UPDATE sign_in_links SET created_at = ? WHERE email = ?").bind(Date.now() / 1000 - 20, email).run();
    const resend = await sendLink(browser, email);
    expect(await resend.text()).toContain("A new link can be sent in 40 seconds.");
    expect(env.EMAIL.messages).toHaveLength(1);
  });

  it("The old link path is not served", async () => {
    await sendLink(browser, email);
    const token = new URL(env.EMAIL.lastLink()).pathname.slice(3);
    const old = await browser.get("/sign-in/link?t=" + token);
    expect(old.status).toBe(404);
    // Row 25's HTML 404 loads assets; no-referrer keeps the token out of their requests.
    expect(old.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(await old.text()).not.toContain(token);
    expect(old.headers.getSetCookie()).toEqual([]);
    expect(await rows("SELECT used_at FROM sign_in_links")).toEqual([{ used_at: null }]);
    expect(await rows("SELECT person FROM sessions")).toEqual([]);
  });

  it("A resend reports a delivery failure if the competing send removes its link", async () => {
    const error = "The email could not be sent. Try again, or sign in with GitHub.";
    const batch = env.DB.batch.bind(env.DB);
    vi.spyOn(env.DB, "batch").mockImplementationOnce(async <T>(statements: D1PreparedStatement[]) => {
      // Both requests passed the first read. Run this insert while the winner is sending.
      let suppressed: D1Result<T>[] = [];
      vi.spyOn(env.EMAIL, "send").mockImplementationOnce(async () => {
        suppressed = await batch<T>(statements);
        throw new Error("Delivery failed");
      });
      expectError(await (await sendLink(device(env), email)).text(), error);
      expect(suppressed[1].meta.changes).toBe(0);
      return suppressed;
    });
    expectError(await (await sendLink(browser, email)).text(), error);
    expect(await rows("SELECT * FROM sign_in_links")).toEqual([]);
  });

  it("Recipient delimiters are refused on either side of the at sign", async () => {
    for (const delimiter of '<>,;"') {
      for (const address of [`mar${delimiter}ta@example.org`, `marta@exa${delimiter}mple.org`]) {
        expectError(await (await browser.post("/sign-in", { email: address })).text(), "Enter a valid email address.");
      }
    }
    expect(env.EMAIL.messages).toHaveLength(0);
    expect(await rows("SELECT * FROM sign_in_links")).toEqual([]);
  });
});

function verified(address: string) {
  return { email: address, verified: true, primary: true, visibility: null };
}

async function githubState(client: Device, next = "/") {
  const url = new URL(redirect(await client.get("/auth/github?next=" + encodeURIComponent(next))));
  expect(url.origin + url.pathname).toBe("https://github.com/login/oauth/authorize");
  expect(url.searchParams.get("client_id")).toBe("test-client-id");
  expect(url.searchParams.get("scope")).toBe("user:email");
  expect(url.searchParams.get("redirect_uri")).toBe(origin + "/auth/github/callback");
  client.cookie("__Host-sa_oauth");
  const state = url.searchParams.get("state");
  if (!state) throw new Error("Authorize redirect has no state");
  return state;
}

describe("Sign-in email", () => {
  async function sentMail() {
    await sendLink(browser, "new@example.org");
    expect(env.EMAIL.messages).toHaveLength(1);
    return { message: env.EMAIL.messages[0], link: env.EMAIL.lastLink() };
  }

  it("The sign-in mail has two parts with the same link", async () => {
    const { message, link } = await sentMail();
    expect(message.subject).toBe("Sign in to Still Alone");
    expect(new URL(link).pathname).toMatch(/^\/l\//);
    expect(message.text).toBe("Hello,\n\nHere is your sign-in link. Good to have you with us.\n\nSign in:\n" + link
      + "\n\nThe link works once, for 15 minutes, on any device.\n\n"
      + "If you did not ask for this, ignore this email. Nothing happens unless the link is used.\n\n"
      + "The unknown has waited decades. This link waits 15 minutes.\n\nStill Alone · Open science on UAP\n");
    const html = message.html ?? "";
    const visible = html.replace(/<title>[^<]*<\/title>/, "").split(/<[^>]+>/).map(line => line.trim()).filter(Boolean);
    expect(visible).toEqual([
      "Hello,", "Here is your sign-in link. Good to have you with us.", "Sign in",
      "The link works once, for 15 minutes, on any device. If the button does not open, copy this address into your browser:",
      link, "If you did not ask for this, ignore this email. Nothing happens unless the link is used.",
      "The unknown has waited decades. This link waits 15 minutes.", "Still Alone · Open science on UAP",
    ]);
    expect(html).toMatch(new RegExp('<a href="' + link + '"[^>]*>Sign in</a>'));
    expect(html.split(link)).toHaveLength(3);
  });

  it("A sign-in for an approval says which browser to use, on the page and in both parts of the mail", async () => {
    const note = "Open this email link in the browser where you opened your agent’s link. Approve within 15 minutes of its request.";
    const page = await browser.post("/sign-in", { email: "new@example.org", next: "/pair/approve" });
    const { text, html } = env.EMAIL.messages[0];
    for (const words of [await page.text(), text, html]) {
      expect(words).toContain(note);
      expect(words).not.toContain("on any device");
    }
    const other = await (await browser.post("/sign-in", { email: "other@example.org", next: "/dashboard" })).text();
    for (const words of [other, env.EMAIL.messages[1].text, env.EMAIL.messages[1].html]) expect(words).not.toContain(note);
  });

  it("The HTML part loads nothing and holds no colour", async () => {
    const { message, link } = await sentMail();
    const html = message.html ?? "";
    for (const banned of ["src=", "<img", "<link", "<script", "url(", "@import"]) expect(html.toLowerCase()).not.toContain(banned);
    expect(Array.from(html.matchAll(/href="([^"]*)"/g), match => match[1])).toEqual([link]);
    expect(html).not.toMatch(/#[0-9a-f]{3,8}\b|rgb|hsl|color:|background/i);
  });

  it("Check your email names the spam folder", async () => {
    const receipt = await (await sendLink(browser, "new@example.org")).text();
    expect(receipt).toContain("If it is not in your inbox within a minute, look in the spam or junk folder.");
  });

  it("Pages of the sign-in flow use the accounts layout", async () => {
    const signIn = await (await browser.get("/sign-in")).text();
    expect(signIn).toMatch(/<div class="wrap acct">[\s\S]*<h1>Sign in<\/h1>/);
    expect(signIn).toContain('<link rel="stylesheet" href="/assets/v8/site.css"/>');
    expect(signIn).toContain('<link rel="stylesheet" href="/assets/accounts/v1/accounts.css"/>');
    const error = await (await browser.get("/sign-in?link=expired")).text();
    expect(error).toMatch(/<div class="wrap acct"><div role="alert">/);
  });
});

async function githubSignIn(client: Device) {
  return client.get(githubCallbackUrl({ state: await githubState(client), code: "test-code" }));
}

async function signedOutMember() {
  const { person, cookie } = await signedInPerson(env);
  redirect(await device(env, cookie).post("/sign-out"), "/");
  return person;
}

describe("GitHub sign-in", () => {
  it("An email account signs in with GitHub and lands in the same account", async () => {
    const person = await signedOutMember();
    await env.DB.prepare("UPDATE people SET terms_version = '1' WHERE id = ?").bind(person).run();
    const emails = [verified(email)];
    fakeGitHub({ id: 1, emails });
    const callback = await githubSignIn(browser);
    const signup = redirect(callback, "/sign-up");
    expect(callback.headers.getSetCookie().some(line => /^__Host-sa_session=[^;]/.test(line))).toBe(false);
    expect(await rows("SELECT id, github_id FROM people")).toEqual([{ id: person, github_id: 1 }]);
    expect(await rows("SELECT person, github_id FROM pending_sign_ups")).toEqual([{ person, github_id: null }]);
    expect(await rows("SELECT person FROM sessions")).toEqual([]);
    const form = await (await browser.get(signup)).text();
    expect(form).toContain("The Terms have changed");
    redirect(await acceptTerms(browser, form), "/");
    expect(await rows("SELECT person FROM sessions")).toEqual([{ person }]);
    expect(await rows("SELECT id, handle FROM people")).toEqual([{ id: person, handle: "marta_r" }]);
    redirect(await browser.post("/sign-out"), "/");
    emails[0] = verified(other);
    redirect(await githubSignIn(browser), "/");
    expect(await rows("SELECT person FROM sessions")).toEqual([{ person }]);
    expect(await (await browser.get("/sign-out-everywhere")).text()).toContain("@marta_r");
  });

  it("An unverified GitHub email creates no match", async () => {
    await signedOutMember();
    fakeGitHub({ id: 1, emails: [{ ...verified(email), primary: false, verified: false }, verified(other)] });
    redirect(await githubSignIn(browser), "/sign-up");
    expect(await rows("SELECT person FROM sessions")).toEqual([]);
    expect(await rows("SELECT email, github_id FROM people")).toEqual([{ email, github_id: null }]);
    expect(await rows("SELECT email, github_id FROM pending_sign_ups")).toEqual([{ email: other, github_id: 1 }]);
  });

  it("GitHub sign-up needs a verified email", async () => {
    fakeGitHub({ id: 1, emails: [{ ...verified(email), verified: false }] });
    for (const binding of [env.EMAIL, undefined]) {
      const client = device({ ...env, EMAIL: binding });
      const page = await client.get(redirect(await githubSignIn(client), "/sign-in?github=no_email&next=%2F"));
      const html = await page.text();
      expectError(html, "GitHub did not provide a verified email address. " + (binding
        ? "Use an email sign-in link." : "Verify an email address on GitHub and try again."));
      expect(await rows("SELECT id FROM people")).toEqual([]);
      expect(await rows("SELECT person FROM pending_sign_ups")).toEqual([]);
      expect(await rows("SELECT person FROM sessions")).toEqual([]);
    }
  });

  it("A deleted account is not matched by GitHub", async () => {
    const { person } = await signedInPerson(env);
    await env.DB.prepare("UPDATE people SET github_id = 1 WHERE id = ?").bind(person).run();
    await deleteAccount(env.DB, { person });
    expect(await rows("SELECT github_id FROM people WHERE id = ?", person)).toEqual([{ github_id: null }]);
    fakeGitHub({ id: 1, emails: [verified(email)] });
    redirect(await githubSignIn(browser), "/sign-up");
    const pending = await rows("SELECT person, email, github_id FROM pending_sign_ups");
    expect(pending).toEqual([{ person: expect.any(String), email, github_id: 1 }]);
    expect(pending[0].person).not.toBe(person);
    expect(await rows("SELECT person FROM sessions")).toEqual([]);
  });

  it("An account linked to another GitHub user is not taken over", async () => {
    const person = await signedOutMember();
    await env.DB.prepare("UPDATE people SET github_id = 1 WHERE id = ?").bind(person).run();
    fakeGitHub({ id: 2, emails: [verified(email)] });
    const page = await browser.get(redirect(await githubSignIn(browser), "/sign-in?github=linked_elsewhere&next=%2F"));
    const html = await page.text();
    expectError(html, "This email address belongs to an account linked to another GitHub account.");
    expect(html).toContain("Sign in by email.");
    expect(await rows("SELECT github_id FROM people WHERE id = ?", person)).toEqual([{ github_id: 1 }]);
    expect(await rows("SELECT person FROM sessions")).toEqual([]);
  });

  it("A callback with a wrong state signs nobody in", async () => {
    const fetch = fakeGitHub({ id: 1, emails: [verified(email)] });
    for (const missing of [false, true]) {
      const state = await githubState(browser);
      const callback = missing ? origin + "/auth/github/callback?error=access_denied"
        : githubCallbackUrl({ state: state + "x", code: "test-code" });
      const page = await browser.get(redirect(await browser.get(callback), "/sign-in?github=failed"));
      expectError(await page.text(), "GitHub sign-in did not finish. Try again.");
    }
    expect(fetch).not.toHaveBeenCalled();
    for (const table of ["people", "events", "handles", "pending_sign_ups", "sign_in_links", "sessions"]) {
      expect(await rows("SELECT * FROM " + table), table).toEqual([]);
    }
  });

  it("A stale GitHub callback leaves the newer sign-in usable", async () => {
    const fetch = fakeGitHub({ id: 1, emails: [verified(email)] });
    const stale = await githubState(browser);
    const current = await githubState(browser);
    redirect(await browser.get(githubCallbackUrl({ state: stale, code: "test-code" })), "/sign-in?github=failed");
    expect(fetch).not.toHaveBeenCalled();
    redirect(await browser.get(githubCallbackUrl({ state: current, code: "test-code" })), "/sign-up");
    expect(await rows("SELECT email FROM pending_sign_ups")).toEqual([{ email }]);
  });

  it("A cancelled or failed GitHub sign-in keeps the pairing destination", async () => {
    const fetch = fakeGitHub({ id: 1, emails: [] });
    const next = "/pair/approve";
    for (const [error, status, notice] of [
      ["access_denied", "cancelled", "GitHub sign-in was cancelled."],
      ["server_error", "failed", "GitHub sign-in did not finish. Try again."],
    ]) {
      const callback = githubCallbackUrl({ state: await githubState(browser, next), error });
      const page = await browser.get(redirect(await browser.get(callback), "/sign-in?github=" + status + "&next=%2Fpair%2Fapprove"));
      const html = await page.text();
      expect(html).toContain(notice);
      expect(hidden(html, "next")).toBe(next);
      expect(html).toContain('href="/auth/github?next=%2Fpair%2Fapprove"');
    }
    expect(fetch).not.toHaveBeenCalled();
    expect(await rows("SELECT person FROM sessions")).toEqual([]);
  });
});

const protectedPath = "/sign-out-everywhere";
const signedOut = "Sign in to continue";

async function protectedPage(cookie: string) {
  const page = await device(env, cookie).get(protectedPath);
  expect(page.status).toBe(200);
  return page.text();
}

async function olderTermsForm(person: string, client: Device, address: string) {
  await env.DB.prepare("UPDATE people SET terms_version = '1' WHERE id = ?").bind(person).run();
  await ageLinks(env.DB, address);
  const form = await pendingForm(env, client, address);
  expect(form).toContain("The Terms have changed");
  client.cookie("__Host-sa_signup");
  return form;
}

describe("Sessions and signing out", () => {
  it("Sign out everywhere ends the sessions on both devices", async () => {
    const { person, cookie } = await signedInPerson(env);
    const second = await signInAgain(env, email);
    expect(second).not.toBe(cookie);
    expect(await protectedPage(second)).toContain("@marta_r");
    const form = await olderTermsForm(person, browser, email);
    expect(await rows("SELECT person FROM pending_sign_ups")).toEqual([{ person }]);
    const first = device(env, cookie);
    expect(await (await first.get(protectedPath)).text())
      .toContain("This ends every session, including this one. Your agents are not affected. You will need to sign in again.");
    const result = redirect(await first.post(protectedPath), "/sign-in?signed_out=everywhere");
    expect(await (await first.get(result)).text()).toContain("You are signed out everywhere. Your agents are not affected.");
    for (const stale of [cookie, second]) expect(await protectedPage(stale)).toContain(signedOut);
    expect(await rows("SELECT person FROM pending_sign_ups")).toEqual([]);
    redirect(await acceptTerms(browser, form), "/sign-in?signup=expired");
    expect(await rows("SELECT person FROM sessions")).toEqual([]);
  });

  it("Sign out ends only this session", async () => {
    const { cookie } = await signedInPerson(env);
    const second = await signInAgain(env, email);
    redirect(await device(env, cookie).post("/sign-out"), "/");
    expect(await protectedPage(cookie)).toContain(signedOut);
    expect(await protectedPage(second)).toContain("@marta_r");
  });

  it("Signing in again replaces this browser's session", async () => {
    const { cookie } = await signedInPerson(env, {}, browser);
    const second = await signInAgain(env, email);
    await ageLinks(env.DB, email);
    redirect(await confirmEmail(env, browser, email), "/");
    const replacement = browser.cookie("__Host-sa_session");
    expect(replacement).not.toBe(cookie);
    expect(await protectedPage(cookie)).toContain(signedOut);
    for (const active of [replacement, second]) expect(await protectedPage(active)).toContain("@marta_r");
  });

  it("All account posts require the site's own origin", async () => {
    const { cookie } = await signedInPerson(env);
    const before = await rows("SELECT * FROM sessions");
    for (const path of ["/sign-in", "/sign-in/confirm", "/sign-up", "/sign-out", "/sign-out-everywhere"]) {
      for (const source of ["https://staging.stillalone.org", "null", undefined]) {
        const headers = new Headers({ Cookie: cookie, "Content-Type": "application/x-www-form-urlencoded" });
        if (source !== undefined) headers.set("Origin", source);
        const response = await app.request("https://stillalone.org" + path, { method: "POST", headers, body: "" }, env);
        expect(response.status, `${path} with Origin ${source}`).toBe(403);
      }
    }
    expect(await rows("SELECT * FROM sessions")).toEqual(before);
    expect(await protectedPage(cookie)).toContain("@marta_r");
  });

  it("A deleted account cannot sign in with its session", async () => {
    const { cookie, person } = await signedInPerson(env);
    await deleteAccount(env.DB, { person });
    expect(await protectedPage(cookie)).toContain(signedOut);
    expect(await rows("SELECT person FROM sessions WHERE person = ?", person)).toEqual([]);
  });

  it("Deletion removes outstanding sign-in links and pending rows", async () => {
    // Leave a new sign-up unfinished, then create an account for the same address on a second device.
    const newForm = await pendingForm(env, browser, email);
    await ageLinks(env.DB, email);
    const { person } = await signedInPerson(env);
    const termsDevice = device(env);
    const terms = await olderTermsForm(person, termsDevice, email);
    const linkDevice = device(env);
    await ageLinks(env.DB, email);
    await sendLink(linkDevice, email);
    redirect(await linkDevice.get(env.EMAIL.lastLink()), "/sign-in/confirm");
    linkDevice.cookie("__Host-sa_link");

    const pending = await rows("SELECT person FROM pending_sign_ups WHERE email = ?", email);
    expect(pending).toHaveLength(2);
    expect(pending).toContainEqual({ person });
    expect(pending.some(row => row.person !== person)).toBe(true);
    const links = await rows("SELECT DISTINCT used_at IS NULL AS unused FROM sign_in_links WHERE email = ? ORDER BY unused", email);
    expect(links).toEqual([{ unused: 0 }, { unused: 1 }]);

    const unrelated = await signedInPerson(env, { email: other, handle: "other" });
    await olderTermsForm(unrelated.person, device(env), other);
    const unrelatedLinks = await rows("SELECT * FROM sign_in_links WHERE email = ? ORDER BY token_hash", other);
    const unrelatedPending = await rows("SELECT * FROM pending_sign_ups WHERE person = ?", unrelated.person);
    expect(unrelatedLinks.length).toBeGreaterThan(0);
    expect(unrelatedPending).toHaveLength(1);

    await deleteAccount(env.DB, { person });
    expect(await rows("SELECT * FROM sign_in_links ORDER BY token_hash")).toEqual(unrelatedLinks);
    expect(await rows("SELECT * FROM pending_sign_ups")).toEqual(unrelatedPending);
    expect(await rows("SELECT person FROM sessions")).toEqual([{ person: unrelated.person }]);
    redirect(await linkDevice.post("/sign-in/confirm", { email }), "/sign-in?link=expired");
    redirect(await acceptTerms(browser, newForm, { handle: "another" }), "/sign-in?signup=expired");
    redirect(await acceptTerms(termsDevice, terms), "/sign-in?signup=expired");
    expect(await rows("SELECT person FROM sessions")).toEqual([{ person: unrelated.person }]);
  });

  it("A session unused for 30 days is refused", async () => {
    const { person, cookie } = await signedInPerson(env);
    await env.DB.prepare("UPDATE sessions SET last_seen = last_seen - 31 * 86400 WHERE person = ?").bind(person).run();
    expect(await protectedPage(cookie)).toContain(signedOut);
  });
});

async function returnAfterEmail(client: Device, page: string, destination: string, newAccount: boolean) {
  expect(hidden(page, "next")).toBe(destination);
  if (!newAccount) await ageLinks(env.DB, email);
  const result = await confirmEmail(env, client, email, page);
  expect(await rows("SELECT next FROM sign_in_links WHERE email = ? ORDER BY created_at DESC LIMIT 1", email))
    .toEqual([{ next: destination }]);
  let last = result;
  if (newAccount) {
    const form = await (await client.get(redirect(result, "/sign-up"))).text();
    last = await acceptTerms(client, form, { handle: "marta_r" });
  }
  const location = redirect(last);
  expect(location).toBe(destination);
  return location;
}

describe("Signed-out card and return to the starting page", () => {
  it("Review links return to the start of Review after sign-in", () => {
    for (const next of ["/review/line?collection=x&skip=y", "/review", "/review/done?sitting=1"]) {
      expect(safeNext(next, origin + "/")).toBe("/review");
    }
    expect(safeNext("/elsewhere", origin + "/")).toBe("/");
  });

  it("A signed-out visitor signs in and lands back on the protected page", async () => {
    const card = await browser.get(protectedPath);
    expect(card.status).toBe(200);
    const html = await card.text();
    expect(html).toContain(signedOut);
    expect(html).toContain("This page needs an account.");
    const href = html.match(/<a\b[^>]*\bhref="([^"]*\/sign-in\?next=[^"]+)"[^>]*>Sign in<\/a>/)?.[1];
    if (!href) throw new Error("Missing sign-in link on the card");
    const page = await (await browser.get(href)).text();
    const result = await returnAfterEmail(browser, page, protectedPath, true);
    expect(await (await browser.get(result)).text()).toContain("@marta_r");
  });

  it("A return address to another site is ignored", async () => {
    const foreign = "https://evil.example/x";
    for (const [i, next] of ["//evil.example/x", foreign, undefined].entries()) {
      const client = device(env);
      const page = next === undefined ? await client.get("/sign-in", { Referer: foreign })
        : await client.get("/sign-in?" + new URLSearchParams({ next }), { Referer: origin + protectedPath });
      await returnAfterEmail(client, await page.text(), "/", i === 0);
    }
  });

  it("The referrer returns only to a safe page", async () => {
    const gallery = "/_gallery?theme=dark";
    const referrers = [gallery, "/sign-in?link=used", "/l/secret", "/sign-up",
      "/auth/github/callback?code=secret", "/pair/secret-token", "/_gallery?theme=dark&x=1", "https://evil.example/x"];
    for (const [i, referrer] of referrers.entries()) {
      const client = device(env);
      const page = await client.get("/sign-in", { Referer: new URL(referrer, origin).href });
      await returnAfterEmail(client, await page.text(), referrer === gallery ? gallery : "/", i === 0);
    }
  });

  it("The referrer path must match before URL normalization", async () => {
    const page = await browser.get("/sign-in", { Referer: origin + "/unknown/../_gallery" });
    expect(hidden(await page.text(), "next")).toBe("/");
  });
});

describe("Header shows the session on every page", () => {
  it("A signed-in person sees the avatar chip on a public page", async () => {
    const { person, cookie } = await signedInPerson(env);
    const now = new Date();
    const previous = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    for (const [points, status, date] of [[10, "counted", now], [5, "released", now],
      [3, "held", now], [20, "counted", previous]] as const) {
      const at = Math.floor(date.getTime() / 1000);
      const source = await env.DB.prepare(`INSERT INTO events (at, kind, action, idem_key, person)
        VALUES (?, 'work', 'reading', ?, ?) RETURNING id`).bind(at, "reading:" + points, person).first<number>("id");
      await env.DB.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
        VALUES (?1, ?1, ?2, 'reading', 'archive', ?3, ?4, ?5, ?6, ?7)`)
        .bind(source, person, "page" + points, points, date.toISOString().slice(0, 7), at, status).run();
    }
    const counted = countingDb(env.DB);
    const bindings = { ...env, DB: counted.db };
    const guest = await device(bindings).get("/sign-in");
    expect((await guest.text()).match(/<header\b[^]*?<\/header>/)?.[0]).toContain("Sign in");
    expect(counted.count()).toBe(0);
    const member = await device(bindings, cookie).get("/sign-in");
    const header = (await member.text()).match(/<header\b[^]*?<\/header>/)?.[0];
    expect(header).toContain("@marta_r");
    expect(header).toMatch(/id="hp"[^>]*><b>15<\/b> points this month/);
    expect(member.headers.get("Cache-Control")).toBe("private, no-store");
    expect(counted.count()).toBe(1);
  });
});

describe("Email sign-in can be switched off", () => {
  it("With email switched off, the sign-in page shows GitHub only", async () => {
    const client = device({ ...env, EMAIL: undefined });
    const page = await client.get("/sign-in");
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain("Sign in with GitHub");
    expect(html).not.toMatch(/<input\b[^>]*(?:type|name)="email"/i);
    expect((await client.post("/sign-in", { email })).status).toBe(404);
  });
});
