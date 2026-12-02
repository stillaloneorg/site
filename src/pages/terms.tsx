import type { Context } from "hono";
import type { AccountEnv } from "../accounts/session";
import { Terms } from "../accounts/terms";
import { Notice } from "../design/components";
import { staticPage } from "./page";

export function draftMarks(html: string): string[] {
  const body = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  const terms = body.match(/<section\b[^>]*>\s*<h2\b[^>]*>\s*Terms, version\b[\s\S]*?<\/section>/i);
  if (!terms) return ["missing Terms"];
  return terms[0].replace(/<[^>]+>/g, "").match(/\[[^\]\n]+\]/g) ?? [];
}

const draft = draftMarks(String(<Terms />)).length > 0;

export function terms(c: Context<AccountEnv>) {
  const title = "Terms and privacy";
  return staticPage(c, { title }, (
    <div class="wrap text-page">
      <h1>{title}</h1>
      {draft && <Notice kind="tinted">Draft for staging. These Terms are not in force; a lawyer reviews them before launch.</Notice>}
      <Terms />
      <section id="privacy">
        <h2>Privacy</h2>
        <p>Your email address is private. Today it is used only to sign you in. Later it will also be used to confirm an account deletion and to send receipts for gifts.</p>
        <p>Your handle is public. After you delete your account, past Git commits keep your handle with a project no-reply address, never your email. The site shows “former volunteer”.</p>
        <h3>Cookies</h3>
        <p>Each cookie is set by this site.</p>
        <ul>
          <li><code>theme</code> remembers your light or dark setting for one year. The page can read it.</li>
          <li><code>__Host-sa_session</code> keeps you signed in for 30 days.</li>
          <li><code>__Host-sa_link</code> keeps track of an email sign-in link in progress for 15 minutes.</li>
          <li><code>__Host-sa_signup</code> keeps track of sign-up in progress for 30 minutes.</li>
          <li><code>__Host-sa_oauth</code> keeps track of GitHub sign-in in progress for 10 minutes.</li>
          <li><code>__Host-sa_pair</code> keeps track of an agent approval in progress for 15 minutes.</li>
        </ul>
        <h3>Films</h3>
        <p>The poster comes from this site. Playing a film loads YouTube (Google) from <code>youtube-nocookie.com</code>. Nothing is loaded from YouTube before you press Play.</p>      </section>
    </div>
  ));
}
