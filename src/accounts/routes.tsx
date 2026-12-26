import { Hono, type Context, type MiddlewareHandler } from "hono";
import type { Child } from "hono/jsx";
import { Field, Notice } from "../design/components";
import { flapDetector, networkKey } from "../desk/safeguards";
import { write } from "../desk/write";
import { authorizeUrl, matchGitHub, type Account } from "./github";
import { handlePattern, reservedHandles } from "./handle";
import {
  hash, now, page, prepareSession, randomId, readCookie, requirePerson, safeNext, writeCookie, type AccountEnv,
} from "./session";
import { Terms, TERMS_VERSION } from "./terms";

type Ctx = Context<AccountEnv>;
export const accounts = new Hono<AccountEnv>();

const headers: MiddlewareHandler<AccountEnv> = async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
  if (c.req.path.startsWith("/l/")) c.header("Referrer-Policy", "no-referrer");
  if (c.req.path === "/sign-in/confirm") c.header("Referrer-Policy", "same-origin");
};
const sameOrigin: MiddlewareHandler<AccountEnv> = async (c, next) => {
  if (c.req.header("Origin") !== new URL(c.req.url).origin) return c.text("Forbidden", 403);
  await next();
};
export const postGuards = [headers, sameOrigin] as const;

function emailBinding(c: Ctx): SendEmail | undefined {
  return "EMAIL" in c.env ? c.env.EMAIL : undefined;
}

function requestNext(c: Ctx) {
  return safeNext(c.req.query("next"), c.req.url, c.req.header("Referer"));
}

// The pages of the sign-in flow: the heading beside one card that holds the page's action.
function entryPage(c: Ctx, title: string, content: Child, error?: string, wide = false) {
  return page(c, title, <><link rel="stylesheet" href="/assets/accounts/v1/accounts.css" />{content}</>, error, wide ? "acct acct-wide" : "acct");
}

function GitHubButton({ next, primary = false }: { next: string; primary?: boolean }) {
  return <a class={primary ? "btn btn-primary btn-lg" : "btn btn-quiet"} href={"/auth/github?next=" + encodeURIComponent(next)}>
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" /></svg>
    Sign in with GitHub</a>;
}

function signInPage(c: Ctx, next: string, mail: boolean, error?: string, notice?: string, invalidEmail?: string,
  options?: { status?: 429; email?: string }) {
  if (options?.status !== undefined) c.status(options.status);
  return entryPage(c, "Sign in", <>
    {notice && <Notice kind="tinted">{notice}</Notice>}
    <div class="acct-head"><h1>Sign in</h1>
      <p class="acct-lead">The archive is open to everyone. An account is for taking part.</p></div>
    <div class="acct-card">
      {mail && <><form method="post" action="/sign-in">
        <Field id="email" label="Email" type="email" autocomplete="email" value={options?.email ?? invalidEmail} error={invalidEmail !== undefined ? error : undefined} />
        <input type="hidden" name="next" value={next} />
        <button class="btn btn-primary btn-lg" type="submit">Send link</button>
        <p class="note">We email you a link that signs you in. There is no password.</p>
      </form>
      <p class="acct-or">or</p></>}
      <GitHubButton next={next} primary={!mail} />
    </div>
  </>, error);
}

accounts.get("/sign-in", headers, c => {
  const mail = !!emailBinding(c);
  let error, notice;
  switch (c.req.query("link")) {
    case "used": error = "This link was already used. Send a new one below."; break;
    case "expired": error = "This link has expired. Send a new one below."; break;
  }
  switch (c.req.query("github")) {
    case "cancelled": notice = "GitHub sign-in was cancelled."; break;
    case "failed": error = "GitHub sign-in did not finish. Try again."; break;
    case "no_email": error = "GitHub did not provide a verified email address. " + (mail
      ? "Use an email sign-in link." : "Verify an email address on GitHub and try again."); break;
    case "linked_elsewhere": error = "This email address belongs to an account linked to another GitHub account."
      + (mail ? " Sign in by email." : ""); break;
  }
  if (c.req.query("signup") === "expired") error = "Sign-up could not finish. Sign in again to continue.";
  if (c.req.query("signed_out") === "everywhere") notice = "You are signed out everywhere. Your agents are not affected.";
  return signInPage(c, requestNext(c), mail, error, notice);
});

// The approval needs the cookie that the agent's link sets, so its sign-in must finish in the same browser.
const approval = "/pair/approve";
const approvalNote = "Open this email link in the browser where you opened your agent’s link. Approve within 15 minutes of its request.";

function checkEmail(c: Ctx, email: string, next: string, wait?: number) {
  // The next step is in the mail, so no button here is the primary one.
  return entryPage(c, "Check your email", <>
    {wait && <Notice kind="tinted">A new link can be sent in {wait} seconds.</Notice>}
    <div class="acct-head"><h1>Check your email</h1>
      <p class="acct-lead">We sent a link to <strong>{email}</strong>. It works once, {next === approval ? "" : "on any device, "}for 15 minutes.</p></div>
    {next === approval && <Notice kind="tinted">{approvalNote}</Notice>}
    <div class="acct-card">
      <p>If it is not in your inbox within a minute, look in the spam or junk folder.</p>
      <form method="post" action="/sign-in">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <button class="btn btn-quiet" type="submit">Send a new link</button>
      </form>
      <p class="acct-alt"><a href={"/sign-in?next=" + encodeURIComponent(next)}>Use another address</a></p>
    </div>
  </>);
}

// The copy of design D-2 in openspec/changes/archive/2026-12-05-improve-sign-in-email. Both "15 minutes" follow the link lifetime (900 seconds).
// The link is an origin, "/l/" and a base64url token, so it needs no escaping. No colour: clients keep their own.
const mailText = (link: string, pairing: boolean) => `Hello,

Here is your sign-in link. Good to have you with us.

Sign in:
${link}

${pairing ? approvalNote + "\n\n" : ""}The link works once, for 15 minutes${pairing ? "" : ", on any device"}.

If you did not ask for this, ignore this email. Nothing happens unless the link is used.

The unknown has waited decades. This link waits 15 minutes.

Still Alone · Open science on UAP
`;

const mailHtml = (link: string, pairing: boolean) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light dark">
<title>Sign in to Still Alone</title>
</head>
<body style="margin:0;padding:0">
<div style="max-width:480px;margin:0 auto;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5">
<p>Hello,</p>
<p>Here is your sign-in link. Good to have you with us.</p>
<p style="margin:24px 0"><a href="${link}" style="display:inline-block;padding:12px 28px;border:2px solid;border-radius:6px;font-weight:600;text-decoration:none">Sign in</a></p>
${pairing ? `<p>${approvalNote}</p>\n` : ""}<p>The link works once, for 15 minutes${pairing ? "" : ", on any device"}. If the button does not open, copy this address into your browser:</p>
<p style="word-break:break-all">${link}</p>
<p>If you did not ask for this, ignore this email. Nothing happens unless the link is used.</p>
<p>The unknown has waited decades. This link waits 15 minutes.</p>
<p style="margin-top:32px;font-size:14px">Still Alone · Open science on UAP</p>
</div>
</body>
</html>
`;

accounts.post("/sign-in", ...postGuards, async c => {
  const mail = emailBinding(c);
  if (!mail) return c.notFound();
  const fields = await c.req.parseBody();
  const email = typeof fields.email === "string" ? fields.email.trim().toLowerCase() : "";
  const next = safeNext(typeof fields.next === "string" ? fields.next : undefined, c.req.url, c.req.header("Referer"));
  if (await flapDetector(c.env.SIGN_IN_LIMIT, networkKey(c.req.header("CF-Connecting-IP")))) {
    c.header("Retry-After", "10");
    return signInPage(c, next, true, "Too many sign-in requests from your network. Wait 10 seconds and try again.",
      undefined, undefined, { status: 429, email });
  }
  if (email.length > 254 || !/^[^@\s<>,;"]+@[^@\s<>,;"]+$/.test(email)) {
    return signInPage(c, next, true, "Enter a valid email address.", undefined, email);
  }
  const at = now();
  const db = c.env.DB;
  const latest = db.prepare("SELECT created_at FROM sign_in_links WHERE email = ? ORDER BY created_at DESC LIMIT 1").bind(email);
  const previous = await latest.first<number>("created_at");
  if (previous !== null && previous > at - 60) return checkEmail(c, email, next, 60 - (at - previous));
  const token = randomId(16);
  const tokenHash = await hash(token);
  // Check the resend window inside the insert so two simultaneous requests cannot both send.
  const [, inserted] = await db.batch([
    db.prepare("DELETE FROM sign_in_links WHERE created_at < ?").bind(at - 86400),
    db.prepare(`INSERT INTO sign_in_links (token_hash, email, next, created_at)
      SELECT ?1, ?2, ?3, ?4 WHERE NOT EXISTS (SELECT 1 FROM sign_in_links WHERE email = ?2 AND created_at > ?5)`)
      .bind(tokenHash, email, next, at, at - 60),
  ]);
  if (!inserted.meta.changes) {
    const concurrent = await latest.first<number>("created_at");
    if (concurrent !== null) return checkEmail(c, email, next, 60 - (at - concurrent));
    return signInPage(c, next, true, "The email could not be sent. Try again, or sign in with GitHub.");
  }

  const link = new URL("/l/" + token, c.req.url).href;
  try {
    await mail.send({
      from: { name: "Still Alone", email: "sign-in@stillalone.org" }, to: email, subject: "Sign in to Still Alone",
      text: mailText(link, next === approval), html: mailHtml(link, next === approval),
    });
  } catch {
    await db.prepare("DELETE FROM sign_in_links WHERE token_hash = ?").bind(tokenHash).run();
    return signInPage(c, next, true, "The email could not be sent. Try again, or sign in with GitHub.");
  }
  return checkEmail(c, email, next);
});

type Link = { email: string; next: string | null; created_at: number; used_at: number | null };

function lookupLink(c: Ctx, tokenHash: string) {
  return c.env.DB.prepare("SELECT email, next, created_at, used_at FROM sign_in_links WHERE token_hash = ?")
    .bind(tokenHash).first<Link>();
}

function invalidLink(c: Ctx, row: Link | null) {
  writeCookie(c, "sa_link", "");
  return c.redirect("/sign-in?link=" + (row && row.used_at !== null ? "used" : "expired"), 303);
}

accounts.get("/l/:token", headers, async c => {
  const token = c.req.param("token");
  const row = await lookupLink(c, await hash(token));
  if (!row || row.used_at !== null || row.created_at <= now() - 900) return invalidLink(c, row);
  writeCookie(c, "sa_link", token);
  return c.redirect("/sign-in/confirm", 303);
});

accounts.get("/sign-in/confirm", headers, async c => {
  const token = readCookie(c, "sa_link");
  const row = token ? await lookupLink(c, await hash(token)) : null;
  if (!row || row.used_at !== null || row.created_at <= now() - 900) return invalidLink(c, row);
  const title = "Sign in as " + row.email;
  return entryPage(c, title, <>
    <div class="acct-head"><h1>{title}</h1></div>
    <form class="acct-card" method="post" action="/sign-in/confirm">
      <p>This device will be signed in.</p>
      <input type="hidden" name="email" value={row.email} />
      <button class="btn btn-primary btn-lg" type="submit">Continue</button>
    </form>
  </>);
});

function expiredSignup(c: Ctx) {
  writeCookie(c, "sa_signup", "");
  return c.redirect("/sign-in?signup=expired", 303);
}

async function finishSignIn(c: Ctx, account: Account | null, email: string, next: string, githubId?: number) {
  const db = c.env.DB;
  const at = now();
  if (account?.terms_version === TERMS_VERSION) {
    const session = await prepareSession(c, account.id, at);
    const [insert] = await db.batch(session.statements);
    if (!insert.meta.changes) return expiredSignup(c);
    writeCookie(c, "sa_session", session.token);
    return c.redirect(next, 303);
  }
  const pending = randomId(16);
  const [, insert] = await db.batch([
    db.prepare("DELETE FROM pending_sign_ups WHERE created_at < ?").bind(at - 3600),
    db.prepare(`INSERT INTO pending_sign_ups (id_hash, person, email, github_id, next, created_at)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE ?7 IS NULL OR EXISTS
      (SELECT 1 FROM people WHERE id = ?7 AND deleted_at IS NULL)`)
      .bind(await hash(pending), account?.id ?? randomId(16), email, githubId ?? null, next, at, account?.id ?? null),
  ]);
  if (!insert.meta.changes) return expiredSignup(c);
  writeCookie(c, "sa_signup", pending);
  return c.redirect("/sign-up", 303);
}

accounts.post("/sign-in/confirm", ...postGuards, async c => {
  const token = readCookie(c, "sa_link");
  if (!token) return invalidLink(c, null);
  const db = c.env.DB;
  const tokenHash = await hash(token);
  const fields = await c.req.parseBody();
  const email = typeof fields.email === "string" ? fields.email : "";
  const at = now();
  const row = await db.prepare(`UPDATE sign_in_links SET used_at = ?
    WHERE token_hash = ? AND used_at IS NULL AND created_at > ? AND email = ? RETURNING email, next`)
    .bind(at, tokenHash, at - 900, email).first<Pick<Link, "email" | "next">>();
  if (!row) {
    const current = await lookupLink(c, tokenHash);
    if (current && current.used_at === null && current.created_at > at - 900 && current.email !== email) {
      return c.redirect("/sign-in/confirm", 303);
    }
    return invalidLink(c, current);
  }
  writeCookie(c, "sa_link", "");
  const account = await db.prepare("SELECT id, email, terms_version, github_id FROM people WHERE email = ? AND deleted_at IS NULL")
    .bind(row.email).first<Account>();
  return finishSignIn(c, account, row.email, safeNext(row.next, c.req.url));
});

accounts.get("/auth/github", headers, c => {
  const state = randomId(16);
  writeCookie(c, "sa_oauth", state + "." + requestNext(c));
  return c.redirect(authorizeUrl(c, state), 302);
});

accounts.get("/auth/github/callback", headers, async c => {
  const [, state, next] = /^([^.]+)\.(.*)$/.exec(readCookie(c, "sa_oauth") ?? "") ?? [];
  if (!state || state !== c.req.query("state")) return c.redirect("/sign-in?github=failed", 303);
  writeCookie(c, "sa_oauth", "");
  const destination = safeNext(next, c.req.url);
  const returnTo = "&next=" + encodeURIComponent(destination);
  const error = c.req.query("error");
  if (error === "access_denied") return c.redirect("/sign-in?github=cancelled" + returnTo, 303);
  const code = c.req.query("code");
  if (error || !code) return c.redirect("/sign-in?github=failed" + returnTo, 303);
  const match = await matchGitHub(c, code);
  if ("error" in match) return c.redirect("/sign-in?github=" + match.error + returnTo, 303);
  return finishSignIn(c, match.account, match.email, destination, match.githubId);
});

type Pending = { id_hash: string; person: string; existing: string | null; email: string; github_id: number | null; next: string | null };

async function pendingSignup(c: Ctx) {
  const token = readCookie(c, "sa_signup");
  if (!token) return null;
  return c.env.DB.prepare(`SELECT s.id_hash, s.person, s.email, s.github_id, s.next, p.id AS existing
    FROM pending_sign_ups s LEFT JOIN people p ON p.id = s.person
    WHERE s.id_hash = ? AND s.created_at > ? AND p.deleted_at IS NULL`)
    .bind(await hash(token), now() - 1800).first<Pending>();
}

function signupPage(c: Ctx, pending: Pending, handle?: string, fieldError?: string, error?: string) {
  const title = pending.existing ? "The Terms have changed" : "Choose your handle";
  return entryPage(c, title, <>
    <form class="acct-form" method="post" action="/sign-up">
      <div class="acct-head"><h1>{title}</h1>
        <p class="acct-lead">{pending.existing ? `Accept version ${TERMS_VERSION} to continue.` : "Last step."}</p></div>
      <input type="hidden" name="email" value={pending.email} />
      {!pending.existing && <div class="acct-more"><Field id="handle" label="Handle" pattern={handlePattern.source}
        minlength={3} maxlength={20} autocapitalize="none" autocomplete="off" value={handle} error={fieldError}
        hint="3 to 20 characters: lowercase letters, digits and underscore. It is public and cannot be changed." /></div>}
      <div class="acct-card">
        <Terms />
        <p class="acct-full"><a href="/terms" target="_blank" rel="noopener">Read the Terms and privacy on their own page (opens in a new tab)</a></p>
        <input type="hidden" name="terms_version" value={TERMS_VERSION} />
        <div class="acct-accept"><label><input type="checkbox" name="terms" /> I accept these Terms.</label>
          <button class="btn btn-primary btn-lg" type="submit">{pending.existing ? "Accept and continue" : "Create account"}</button></div>
      </div>
    </form>
  </>, error ?? fieldError, true);
}

accounts.get("/sign-up", headers, async c => {
  const pending = await pendingSignup(c);
  return pending ? signupPage(c, pending) : expiredSignup(c);
});

accounts.post("/sign-up", ...postGuards, async c => {
  const pending = await pendingSignup(c);
  if (!pending) return expiredSignup(c);
  const fields = await c.req.parseBody();
  if (fields.email !== pending.email) {
    return signupPage(c, pending, undefined, undefined, "This form was for another sign-in. Check the details and submit again.");
  }
  const handle = typeof fields.handle === "string" ? fields.handle : "";
  if (fields.terms_version !== TERMS_VERSION) return signupPage(c, pending, handle);

  const db = c.env.DB;
  const unavailable = "That handle is not available.";
  if (!pending.existing) {
    if (!handlePattern.test(handle)) {
      return signupPage(c, pending, handle, "Use 3 to 20 characters: lowercase letters, digits and underscore.");
    }
    if (reservedHandles.includes(handle) || await db.prepare("SELECT 1 FROM handles WHERE handle = ?").bind(handle).first()) {
      return signupPage(c, pending, handle, unavailable);
    }
  }
  if (fields.terms !== "on") return signupPage(c, pending, handle, undefined, "Accept the Terms to continue.");

  const at = now();
  const next = safeNext(pending.next, c.req.url);
  const session = await prepareSession(c, pending.person, at, !!pending.existing);
  const consume = db.prepare("DELETE FROM pending_sign_ups WHERE id_hash = ? AND created_at > ?")
    .bind(pending.id_hash, at - 1800);
  if (pending.existing) {
    const [, , inserted] = await db.batch([
      db.prepare(`UPDATE people SET terms_version = ?, terms_accepted_at = ? WHERE id = ? AND deleted_at IS NULL
        AND EXISTS (SELECT 1 FROM pending_sign_ups WHERE id_hash = ? AND created_at > ?)`)
        .bind(TERMS_VERSION, at, pending.person, pending.id_hash, at - 1800),
      consume, ...session.statements,
    ]);
    if (!inserted.meta.changes) return expiredSignup(c);
  } else {
    const key = "joined:" + pending.person;
    try {
      // A pending row revoked between the form read and the batch cannot supply the required event key.
      await write(db, "account", key, [
        db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, detail)
          VALUES (?, 'account', 'joined', (SELECT ? FROM pending_sign_ups WHERE id_hash = ? AND created_at > ?), ?, ?)
          RETURNING id, at`).bind(at, key, pending.id_hash, at - 1800, pending.person, JSON.stringify({ terms_version: TERMS_VERSION })),
        db.prepare(`INSERT INTO people (id, handle, email, github_id, joined_at, terms_version, terms_accepted_at)
          VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?5)`).bind(pending.person, handle, pending.email, pending.github_id, at, TERMS_VERSION),
        db.prepare("INSERT INTO handles (handle) VALUES (?)").bind(handle), consume, ...session.statements,
      ]);
    } catch (error) {
      const message = String(error);
      if (message.includes("handles.handle")) return signupPage(c, pending, handle, unavailable);
      if (message.includes("people.email") || message.includes("NOT NULL constraint failed: events.idem_key")) return expiredSignup(c);
      if (message.includes("people.github_id")) {
        writeCookie(c, "sa_signup", "");
        return entryPage(c, "Sign in", <><div class="acct-head"><h1>Sign in</h1></div><div class="acct-card"><GitHubButton next={next} primary /></div></>,
          "GitHub sign-up could not finish. Sign in with GitHub again.");
      }
      throw error;
    }
    // write() also returns the original receipt on retry. Only the committed session can set a cookie.
    if (!await db.prepare("SELECT 1 FROM sessions WHERE id_hash = ?").bind(session.idHash).first()) return expiredSignup(c);
  }
  writeCookie(c, "sa_signup", "");
  writeCookie(c, "sa_session", session.token);
  return c.redirect(next, 303);
});

accounts.post("/sign-out", ...postGuards, async c => {
  const token = readCookie(c, "sa_session");
  if (token) await c.env.DB.prepare("DELETE FROM sessions WHERE id_hash = ?").bind(await hash(token)).run();
  writeCookie(c, "sa_session", "");
  writeCookie(c, "sa_pair", "");
  return c.redirect("/", 303);
});

accounts.get("/sign-out-everywhere", headers, requirePerson, c => entryPage(c, "Sign out everywhere", <>
  <div class="acct-head"><h1>Sign out everywhere</h1>
    <p class="acct-lead">This ends every session, including this one. Your agents are not affected. You will need to sign in again.</p></div>
  <div class="acct-card">
    <form method="post" action="/sign-out-everywhere"><button class="btn btn-primary btn-lg" type="submit">Sign out everywhere</button></form>
    <a class="btn btn-quiet" href="/">Cancel</a>
  </div>
</>));

accounts.post("/sign-out-everywhere", ...postGuards, requirePerson, async c => {
  const db = c.env.DB;
  const person = c.var.person!.id;
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE person = ?").bind(person),
    db.prepare("DELETE FROM pending_sign_ups WHERE person = ?").bind(person),
    db.prepare("DELETE FROM sign_in_links WHERE email = (SELECT email FROM people WHERE id = ?)").bind(person),
  ]);
  writeCookie(c, "sa_session", "");
  writeCookie(c, "sa_pair", "");
  return c.redirect("/sign-in?signed_out=everywhere", 303);
});
