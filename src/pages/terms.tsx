import type { Context } from "hono";
import type { AccountEnv } from "../accounts/session";
import { Terms } from "../accounts/terms";
import { Notice } from "../design/components";
import { CookieChoices } from "../tracking/consent";
import { staticPage } from "./page";
import { descriptions } from "../discovery/site";

export function draftMarks(html: string): string[] {
  const body = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  const terms = body.match(/<section\b[^>]*>\s*<h2\b[^>]*>\s*Terms, version\b[\s\S]*?<\/section>/i);
  if (!terms) return ["missing Terms"];
  return terms[0].replace(/<[^>]+>/g, "").match(/\[[^\]\n]+\]/g) ?? [];
}

const draft = draftMarks(String(<Terms />)).length > 0;

export function terms(c: Context<AccountEnv>) {
  const title = "Terms and privacy";
  const origin = new URL(c.req.url).origin;
  const canonical = origin + "/terms";
  const description = descriptions.terms;
  return staticPage(c, { title, description, canonical,
    structured: {
      "@context": "https://schema.org", "@type": "WebPage", name: title,
      url: canonical, description, inLanguage: "en",
    },
  }, (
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
          <li><code>__Host-sa_analytics</code> remembers your choice about page counting for 180 days. The site’s measurement script reads it before it starts Google Analytics.</li>
          <li><code>__Host-sa_recordings</code> remembers your choice about recordings for 180 days. The site’s measurement script reads it before it starts Microsoft Clarity.</li>
        </ul>
        <p>Set by Google Analytics, only if you allow page counting:</p>
        <ul>
          <li><code>_ga</code> and <code>_ga_…</code> last 180 days from your last visit. <code>_ga</code> holds a random identifier that lets Google tell one browser’s visits apart.</li>
        </ul>
        <p>Set by Microsoft Clarity, only if you allow recordings:</p>
        <ul>
          <li><code>_clck</code> holds a random identifier.</li>
          <li><code>_clsk</code> marks the current session.</li>
        </ul>
        <p>They last as long as Clarity sets them; the site cannot shorten them. Microsoft may also set cookies on its own domains.</p>
        <h3>Visit measurement</h3>
        <p>If you allow page counting, this site counts page views with Google Analytics 4 (Google). For each view the site gives Google the page’s path without anything after “?” or “#”, the same path as the title, and no referring page. Google also receives the random identifier in its <code>_ga</code> cookie and what any web request carries, such as your IP address and browser. The site sends no handle, email, page text or form content.</p>
        <h3>Session recordings</h3>
        <p>If you allow recordings, Microsoft Clarity records how the page is laid out and where you click, move and scroll. Every word and every field on the page is hidden before the recording starts, so Microsoft sees grey blocks, not text. No recording starts on an address with “?”, or with “#” unless it points to a place on the page. Microsoft also receives the random identifier in its <code>_clck</code> cookie and what any web request carries, such as your IP address and browser.</p>
        <p>The page an emailed sign-in link opens, agent pairing and the desk send nothing to either tool. On an error page Google receives only “/404” or “/500”, never the address you typed, and nothing is recorded. Google keeps the data tied to the <code>_ga</code> identifier for 2 months. Microsoft keeps recordings for the period Clarity sets. Both process this data outside Brazil. Declining stops that tool from your next page; recordings also stop when you return to an open tab. It does not recall what was already sent. The founder’s company in Brazil is responsible for this data; requests go to firstcontact@stillalone.org.</p>
        <CookieChoices c={c} />
        <h3>Films</h3>
        <p>The poster comes from this site. Playing a film loads YouTube (Google) from <code>youtube-nocookie.com</code>. Nothing is loaded from YouTube before you press Play.</p>      </section>
    </div>
  ));
}
