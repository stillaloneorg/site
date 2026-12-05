import { env } from "cloudflare:workers";
import { expect, vi } from "vitest";
import { app } from "../../src/index";

export const origin = "https://site.test";

export function fakeMail() {
  const messages: EmailMessageBuilder[] = [];
  return {
    messages,
    async send(message: EmailMessage | EmailMessageBuilder) {
      if (!("subject" in message)) throw new Error("Expected an email builder");
      messages.push(message);
      return { messageId: String(messages.length) };
    },
    lastLink() {
      const link = messages.at(-1)?.text?.match(/https:\/\/[^\s<>]+/)?.[0];
      if (!link) throw new Error("Missing sign-in link in last email");
      return link;
    },
  };
}

export function testEnv() {
  return {
    ...(env as Cloudflare.StagingEnv),
    EMAIL: fakeMail(),
    DESK_LIMIT: { async limit() { return { success: true }; } } as RateLimit,
    SIGN_IN_LIMIT: { async limit() { return { success: true }; } } as RateLimit,
    GITHUB_CLIENT_ID: "test-client-id",
    GITHUB_CLIENT_SECRET: "test-client-secret",
  };
}

type MailEnv = ReturnType<typeof testEnv>;
type Bindings = Omit<MailEnv, "EMAIL"> & { EMAIL?: SendEmail };

type GitHubEmail = { email: string; primary: boolean; verified: boolean; visibility: string | null };

export function fakeGitHub({ id, emails }: { id: number; emails: GitHubEmail[] }) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    const route = request.method + " " + request.url;
    if (route === "POST https://github.com/login/oauth/access_token") {
      if (!request.headers.get("Accept")?.includes("application/json")) throw new Error("The token exchange must request JSON");
      return Response.json({ access_token: "test-access-token", token_type: "bearer", scope: "user:email" });
    }
    const responses: Record<string, unknown> = {
      "GET https://api.github.com/user": { id, login: "octo" },
      "GET https://api.github.com/user/emails": emails,
    };
    // The callback may catch a fetch rejection. Record the failure in Vitest as well.
    expect.soft(Object.keys(responses), "Unexpected outbound request").toContain(route);
    if (!(route in responses)) throw new Error("Unexpected outbound request");
    return Response.json(responses[route]);
  });
}

export function githubCallbackUrl(params: { state: string; code?: string; error?: string }) {
  return origin + "/auth/github/callback?" + new URLSearchParams(params);
}

export function device(env: Bindings, initialCookie?: string) {
  const jar = new Map<string, string>();
  function store(pair: string, expired = false) {
    const i = pair.indexOf("=");
    const name = pair.slice(0, i);
    const value = pair.slice(i + 1);
    if (expired || !value) jar.delete(name);
    else jar.set(name, value);
  }
  if (initialCookie) store(initialCookie);

  async function request(path: string, init: RequestInit) {
    const headers = new Headers(init.headers);
    if (jar.size) headers.set("Cookie", Array.from(jar, ([k, v]) => k + "=" + v).join("; "));
    const url = new URL(path, origin);
    expect(url.origin).toBe(origin);
    const response = await app.request(url.href, { ...init, headers }, env);
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(";");
      store(pair, /;\s*Max-Age=0\b/i.test(line));
    }
    return response;
  }
  return {
    get: (path: string, headers?: Record<string, string>) => request(path, { headers }),
    post: (path: string, fields: Record<string, string> = {}) => request(path, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields),
    }),
    cookie(name: string) {
      const value = jar.get(name);
      if (!value) throw new Error("Missing cookie: " + name);
      return name + "=" + value;
    },
  };
}
export type Device = ReturnType<typeof device>;

export function redirect(response: Response, expected?: string) {
  expect([302, 303]).toContain(response.status);
  const location = response.headers.get("Location");
  if (!location) throw new Error("Missing redirect location");
  if (expected !== undefined) expect(new URL(location, origin).href).toBe(new URL(expected, origin).href);
  return location;
}

export function hidden(html: string, name: string) {
  const input = html.match(/<input\b[^>]*>/gi)?.find(tag =>
    tag.includes('name="' + name + '"') && tag.includes('type="hidden"'));
  const value = input?.match(/\svalue="([^"]*)"/)?.[1];
  if (value === undefined) throw new Error("Missing hidden field: " + name);
  return value.replaceAll("&amp;", "&");
}

export async function sendLink(browser: Device, email: string, page?: string) {
  const html = page ?? await (await browser.get("/sign-in")).text();
  return browser.post("/sign-in", { email, next: hidden(html, "next") });
}

export async function confirmEmail(env: MailEnv, browser: Device, email: string, page?: string) {
  expect((await sendLink(browser, email, page)).status).toBe(200);
  const confirm = redirect(await browser.get(env.EMAIL.lastLink()), "/sign-in/confirm");
  const form = await browser.get(confirm);
  expect(form.status).toBe(200);
  return browser.post("/sign-in/confirm", { email: hidden(await form.text(), "email") });
}

export async function pendingForm(env: MailEnv, browser: Device, email: string, page?: string) {
  const location = redirect(await confirmEmail(env, browser, email, page), "/sign-up");
  const form = await browser.get(location);
  expect(form.status).toBe(200);
  return form.text();
}

export function acceptTerms(browser: Device, form: string, fields: Record<string, string> = {}) {
  return browser.post("/sign-up", { email: hidden(form, "email"), terms: "on", terms_version: hidden(form, "terms_version"), ...fields });
}

export async function signedInPerson(env: MailEnv, { handle = "marta_r", email = "marta@example.org" } = {},
  browser = device(env)) {
  const form = await pendingForm(env, browser, email);
  redirect(await acceptTerms(browser, form, { handle }), "/");
  const person = await env.DB.prepare("SELECT id FROM people WHERE email = ?").bind(email).first<string>("id");
  if (!person) throw new Error("Sign-up did not create the person");
  return { person, cookie: browser.cookie("__Host-sa_session") };
}

// Put previous requests outside the resend wait before requesting another link.
export function ageLinks(db: D1Database, email: string) {
  return db.prepare("UPDATE sign_in_links SET created_at = created_at - 61 WHERE email = ?").bind(email).run();
}

export async function signInAgain(env: MailEnv, email: string) {
  const browser = device(env);
  await ageLinks(env.DB, email);
  redirect(await confirmEmail(env, browser, email), "/");
  return browser.cookie("__Host-sa_session");
}

export function expectError(html: string, notice: string) {
  expect(html).toContain(notice);
  expect(html).toContain("<title>Error: ");
  expect(html).toMatch(/<div\b[^>]*\brole="alert"/);
}

export function countingDb(db: D1Database) {
  let count = 0;
  const originals = new WeakMap<D1PreparedStatement, D1PreparedStatement>();
  function statement(stmt: D1PreparedStatement): D1PreparedStatement {
    const wrapped = new Proxy(stmt, {
      get(target, key: keyof D1PreparedStatement) {
        if (key === "bind") return (...args: unknown[]) => statement(target.bind(...args));
        return (...args: unknown[]) => {
          count++;
          return Reflect.apply(target[key], target, args);
        };
      },
    });
    originals.set(wrapped, stmt);
    return wrapped;
  }
  const wrapped = new Proxy(db, {
    get(target, key: keyof D1Database) {
      if (key === "prepare") return (sql: string) => statement(target.prepare(sql));
      if (key === "batch") return (stmts: D1PreparedStatement[]) => {
        count++;
        return target.batch(stmts.map(stmt => originals.get(stmt) ?? stmt));
      };
      if (key === "exec") return (sql: string) => {
        count++;
        return target.exec(sql);
      };
      return target[key].bind(target);
    },
  });
  return { db: wrapped, count: () => count };
}
