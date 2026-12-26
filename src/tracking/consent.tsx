import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { html } from "hono/html";
import type { AccountEnv } from "../accounts/session";

const underneath = ["/l", "/pair", "/disputes", "/account", "/contests", "/internal"];
export function eligiblePath(path: string) {
  return !path.startsWith("/work/") && !/^\/review\/science\/(?:frame$|[^/]+\/[^/]+$)/.test(path)
    && path !== "/sign-in/confirm" && !underneath.some(p => path === p || path.startsWith(p + "/"));
}

const tools = [
  { name: "analytics", env: "GA4_MEASUREMENT_ID", cookie: "sa_analytics", label: "Counting page views" },
  { name: "recordings", env: "CLARITY_PROJECT_ID", cookie: "sa_recordings", label: "Recording visits" },
] as const;

type Tool = (typeof tools)[number];
type ToolName = Tool["name"];
const names = new Set<string>(tools.map(tool => tool.name));
const choiceCookie = { prefix: "host", secure: true, sameSite: "Lax", path: "/", maxAge: 15552000 } as const;
const clearCookie = { secure: true, path: "/", maxAge: 0 } as const;

function configuredId(c: Context<AccountEnv>, tool: Tool) {
  const id = c.env[tool.env];
  return typeof id === "string" ? id.trim() : "";
}

function savedChoice(c: Context, tool: Tool) {
  const value = getCookie(c, tool.cookie, "host");
  return value === "granted" || value === "denied" ? value : undefined;
}

// Decision 510a: the notice is asked only here. Unknown, XX, T1 and no cf count as here too.
const consentCountries = new Set([
  "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT",
  "NL", "PL", "PT", "RO", "SE", "SI", "SK", "AX", "GF", "GP", "MF", "MQ", "RE", "YT", "IS", "LI", "NO", "GB", "CH", "SJ",
]);

function consentRegion(c: Context) {
  const country = c.req.raw.cf?.country;
  return typeof country !== "string" || !/^[A-Z]{2}$/.test(country) || country === "XX" || consentCountries.has(country);
}

function strings(value: unknown) {
  if (typeof value === "string") return [value];
  if (Array.isArray(value) && value.every(item => typeof item === "string")) return value;
  return undefined;
}

function destination(back: unknown, origin: string) {
  if (typeof back !== "string") return "/terms#cookie-choices";
  const result = back.split("#", 1)[0];
  const pathPart = result.split("?", 1)[0];
  try {
    if (result.startsWith("/") && URL.canParse(result, origin)) {
      const u = new URL(result, origin);
      if (u.origin === origin && u.pathname === pathPart) return u.pathname + u.search;
    }
  } catch {}
  return "/terms#cookie-choices";
}

function expireAnalytics(c: Context) {
  for (const name of Object.keys(getCookie(c))) {
    if (!/^[\w!#$%&'*.^`|~+-]+$/.test(name)) continue;
    if (name === "_ga" || name.startsWith("_ga_")) setCookie(c, name, "", clearCookie);
  }
}

function expireRecordings(c: Context) {
  const domain = new URL(c.req.url).hostname;
  for (const name of ["_clck", "_clsk"]) {
    setCookie(c, name, "", clearCookie);
    setCookie(c, name, "", { ...clearCookie, domain });
  }
}

export async function choose(c: Context<AccountEnv>) {
  const body = await c.req.parseBody({ all: true }).catch(() => undefined);
  if (!body) return c.text("Bad request", 400);
  const offers = strings(body.offer);
  if (!offers?.length || offers.some(name => !names.has(name))) return c.text("Bad request", 400);
  for (const tool of tools) {
    if (body[tool.name] !== undefined && body[tool.name] !== "granted") return c.text("Bad request", 400);
  }
  const decline = body.decline !== undefined;
  for (const tool of tools) {
    if (!offers.includes(tool.name)) continue;
    const value = body[tool.name] === "granted" && !decline ? "granted" : "denied";
    setCookie(c, tool.cookie, value, choiceCookie);
    if (value === "denied" && tool.name === "analytics") expireAnalytics(c);
    if (value === "denied" && tool.name === "recordings") expireRecordings(c);
  }
  return c.redirect(destination(body.back, new URL(c.req.url).origin), 303);
}

export function CookieChoices({ c }: { c: Context<AccountEnv> }) {
  const shown = tools.filter(tool => configuredId(c, tool) !== "");
  const undecided = consentRegion(c) ? "you have not chosen" : "on until you decline";
  return (
    <>
      <h3 id="cookie-choices">Your choice</h3>
      {shown.length === 0 ? null : <p>In the European Union, Iceland, Liechtenstein, Norway, the United Kingdom and Switzerland, and wherever the site cannot tell your country, each tool listed below stays off until you allow it. Elsewhere each is on until you decline it here.</p>}
      {shown.length === 0 ? <p>This site measures no visits now.</p> : shown.map(tool => {
        const choice = savedChoice(c, tool), service = tool.label.toLowerCase();
        const state = choice === "granted" ? "allowed" : choice === "denied" ? "declined" : undecided;
        return (
          <>
            <p>{tool.label}: {state}.</p>
            <form method="post" action="/terms">
              <input type="hidden" name="offer" value={tool.name} />
              <button class="btn btn-outline btn-sm" name={tool.name} value="granted" aria-label={"Allow " + service}>Allow</button>
              <button class="btn btn-outline btn-sm" name="decline" value="all" aria-label={"Decline " + service}>Decline</button>
            </form>
          </>
        );
      })}
    </>
  );
}

const noticeFields: Record<ToolName, { id: string; label: string }> = {
  analytics: { id: "consent-analytics", label: "Count page views (Google Analytics)" },
  recordings: { id: "consent-recordings", label: "Record clicks and scrolls with all text hidden (Microsoft Clarity)" },
};

const noticeCss = ".consent{position:fixed;left:0;right:0;bottom:0;z-index:10;background:var(--surface);color:var(--text);border-top:1px solid var(--text-2);padding:var(--space-3) var(--gutter)}.consent p{margin:0 0 var(--space-2)}.consent form{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2) var(--space-4)}.consent-choice{display:inline-flex;align-items:center;gap:var(--space-2)}.consent input:focus{outline:2px solid var(--text)}";
const dockCss = "body{padding-bottom:16rem}html{scroll-padding-bottom:16rem}@media (min-width:48rem){body{padding-bottom:8rem}html{scroll-padding-bottom:8rem}}";

export function ConsentNotice({ offer, back, sample }: { offer: ToolName[]; back: string; sample?: boolean }) {
  const notice = (
    <>
      <p>May this site measure your visit? Tick a box and save to allow that use. <a href="/terms#cookie-choices">Details</a></p>
      <form method="post" action="/terms">
        {offer.map(name => {
          const field = noticeFields[name];
          return (
            <>
              {sample ? null : <input type="hidden" name="offer" value={name} />}
              <span class="consent-choice">
                <input type="checkbox" id={field.id} name={name} value="granted" />
                <label for={field.id}>{field.label}</label>
              </span>
            </>
          );
        })}
        {sample ? null : <input type="hidden" name="back" value={back} />}
        <button class="btn btn-outline btn-sm">Save choices</button>{" "}
        <button class="btn btn-outline btn-sm" name="decline" value="all">Decline</button>
      </form>
      <style>{noticeCss + (sample ? ".consent-sample{position:static}" : dockCss)}</style>
    </>
  );
  return sample
    ? <div class="consent consent-sample" inert>{notice}</div>
    : <aside class="consent" aria-label="Visit measurement">{notice}</aside>;
}

function measureScript(path: string, ga: string | undefined, clarity: string | undefined, byDefault: boolean) {
  return html`<script defer src="/assets/tracking/v4/measure.js" data-route="${path}"${ga ? html` data-ga="${ga}"` : ""}${clarity ? html` data-clarity="${clarity}"` : ""}${byDefault ? html` data-default="on"` : ""}></script>`;
}

export const measurement: MiddlewareHandler<AccountEnv> = async (c, next) => {
  await next();
  const type = c.res.headers.get("Content-Type");
  if (c.req.method !== "GET" || !eligiblePath(c.req.path) || ![200, 404, 500].includes(c.res.status) || !type?.startsWith("text/html")) return;
  const configured = tools.flatMap(tool => {
    const id = configuredId(c, tool);
    return id ? [{ tool, id }] : [];
  });
  if (configured.length === 0) return;
  const cache = c.res.headers.get("Cache-Control")?.toLowerCase();
  if (!cache?.includes("no-store")) c.header("Cache-Control", "private, no-cache");
  else if (!cache.includes("private")) c.header("Cache-Control", "private, no-store");
  const asked = consentRegion(c);
  const offer: ToolName[] = [];
  let ga: string | undefined;
  let clarity: string | undefined;
  for (const { tool, id } of configured) {
    const choice = savedChoice(c, tool);
    if (choice === "granted" || (choice === undefined && !asked)) {
      if (tool.name === "analytics") ga = id;
      else clarity = id;
    } else if (choice === undefined) offer.push(tool.name);
  }
  let markup: string;
  if (c.res.status !== 200) {
    if (ga === undefined) return;
    markup = String(html`<script defer src="/assets/tracking/v4/measure.js" data-label="${"/" + c.res.status}" data-ga="${ga}"${asked ? "" : html` data-default="on"`}></script>`);
  } else {
    const noReferrer = c.res.headers.get("Referrer-Policy")?.split(",").some(token => token.trim().toLowerCase() === "no-referrer");
    const noticeAllowed = c.req.path !== "/terms" && !noReferrer;
    const url = new URL(c.req.url);
    markup = (noticeAllowed && offer.length ? String(<ConsentNotice offer={offer} back={url.pathname + url.search} />) : "")
      + ((ga !== undefined || clarity !== undefined) ? String(measureScript(c.req.path, ga, clarity, !asked)) : "");
  }
  if (!markup) return;
  c.res = new HTMLRewriter().on("body", {
    element(el) { el.append(markup, { html: true }); },
  }).transform(c.res);
};
