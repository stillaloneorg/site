import type { Context } from "hono";
import type { AccountEnv } from "./session";

declare global {
  namespace Cloudflare {
    interface StagingEnv {
      GITHUB_CLIENT_ID: string;
      GITHUB_CLIENT_SECRET: string;
    }
    interface ProductionEnv {
      GITHUB_CLIENT_ID: string;
      GITHUB_CLIENT_SECRET: string;
    }
  }
}

export type Account = { id: string; email: string; terms_version: string | null; github_id: number | null };
type GitHubEmail = { email: string; verified: boolean; primary: boolean };

function callbackUrl(c: Context<AccountEnv>) {
  return new URL("/auth/github/callback", c.req.url).href;
}

export function authorizeUrl(c: Context<AccountEnv>, state: string) {
  const url = new URL("https://github.com/login/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: c.env.GITHUB_CLIENT_ID, redirect_uri: callbackUrl(c), scope: "user:email", state,
  }).toString();
  return url.href;
}

async function identity(c: Context<AccountEnv>, code: string) {
  const exchange = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST", headers: { Accept: "application/json", "User-Agent": "stillalone-site" },
    body: new URLSearchParams({
      client_id: c.env.GITHUB_CLIENT_ID, client_secret: c.env.GITHUB_CLIENT_SECRET,
      code, redirect_uri: callbackUrl(c),
    }),
  });
  if (!exchange.ok) throw new Error("GitHub code exchange failed");
  const { access_token } = await exchange.json<{ access_token?: string }>();
  if (typeof access_token !== "string" || !access_token) throw new Error("Missing GitHub access token");

  const options = {
    headers: { Authorization: "Bearer " + access_token, Accept: "application/vnd.github+json", "User-Agent": "stillalone-site" },
  };
  const user = await fetch("https://api.github.com/user", options);
  if (!user.ok) throw new Error("GitHub user request failed");
  const { id } = await user.json<{ id: number }>();
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Invalid GitHub user id");
  const response = await fetch("https://api.github.com/user/emails", options);
  if (!response.ok) throw new Error("GitHub email request failed");
  const emails = await response.json<GitHubEmail[]>();
  return { id, emails: emails.filter(row => row.verified === true)
    .sort((a, b) => Number(b.primary) - Number(a.primary)).map(row => row.email.trim().toLowerCase()) };
}

type Match = { error: "failed" | "linked_elsewhere" | "no_email" }
  | { account: Account | null; email: string; githubId?: number };

export async function matchGitHub(c: Context<AccountEnv>, code: string): Promise<Match> {
  let user;
  try {
    user = await identity(c, code);
  } catch {
    return { error: "failed" };
  }
  const db = c.env.DB;
  const select = "SELECT id, email, terms_version, github_id FROM people WHERE deleted_at IS NULL AND ";
  const linked = await db.prepare(select + "github_id = ?").bind(user.id).first<Account>();
  if (linked) return { account: linked, email: linked.email };

  for (const email of user.emails) {
    const account = await db.prepare(select + "email = ?").bind(email).first<Account>();
    if (!account) continue;
    if (account.github_id !== null && account.github_id !== user.id) return { error: "linked_elsewhere" };
    if (account.github_id === null) {
      try {
        const update = await db.prepare("UPDATE people SET github_id = ? WHERE id = ? AND github_id IS NULL AND deleted_at IS NULL")
          .bind(user.id, account.id).run();
        if (update.meta.changes !== 1) return { error: "failed" };
      } catch (error) {
        if (String(error).includes("people.github_id")) return { error: "failed" };
        throw error;
      }
    }
    return { account, email };
  }
  const [email] = user.emails;
  return email ? { account: null, email, githubId: user.id } : { error: "no_email" };
}
