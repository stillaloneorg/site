import type { Context } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import type { AccountEnv } from "../accounts/session";

export const eligible = new Set(["/roadmap", "/docs", "/about", "/status", "/benchmark", "/agent-setup"]);

const tools = [
  { name: "analytics", env: "GA4_MEASUREMENT_ID", cookie: "sa_analytics", label: "Counting page views" },
  { name: "recordings", env: "CLARITY_PROJECT_ID", cookie: "sa_recordings", label: "Recording visits" },
] as const;

type Tool = (typeof tools)[number];
const names = new Set<string>(tools.map(tool => tool.name));
const choiceCookie = { prefix: "host", secure: true, sameSite: "Lax", path: "/", maxAge: 15552000 } as const;
const clearCookie = { secure: true, path: "/", maxAge: 0 } as const;

function configuredId(c: Context<AccountEnv>, tool: Tool) {
  const id = c.env[tool.env];
  return typeof id === "string" && id !== "" ? id : "";
}

function savedChoice(c: Context, tool: Tool) {
  const value = getCookie(c, tool.cookie, "host");
  return value === "granted" || value === "denied" ? value : undefined;
}

function strings(value: unknown) {
  if (typeof value === "string") return [value];
  if (Array.isArray(value) && value.every(item => typeof item === "string")) return value;
  return undefined;
}

function destination(back: unknown) {
  if (typeof back !== "string") return "/terms#cookie-choices";
  const end = back.search(/[?#]/);
  const path = end === -1 ? back : back.slice(0, end);
  return eligible.has(path) ? path : "/terms#cookie-choices";
}

function expireAnalytics(c: Context) {
  for (const name of Object.keys(getCookie(c))) {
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
  const body = await c.req.parseBody({ all: true });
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
  return c.redirect(destination(body.back), 303);
}

export function CookieChoices({ c }: { c: Context<AccountEnv> }) {
  const shown = tools.filter(tool => configuredId(c, tool) !== "");
  return (
    <>
      <h3 id="cookie-choices">Your choice</h3>
      {shown.length === 0 ? <p>This site measures no visits now.</p> : shown.map(tool => {
        const choice = savedChoice(c, tool);
        const state = choice === "granted" ? "allowed" : choice === "denied" ? "declined" : "you have not chosen";
        return (
          <>
            <p>{tool.label}: {state}.</p>
            <form method="post" action="/terms">
              <input type="hidden" name="offer" value={tool.name} />
              <button class="btn btn-outline btn-sm" name={tool.name} value="granted">Allow</button>
              <button class="btn btn-outline btn-sm" name="decline" value="all">Decline</button>
            </form>
          </>
        );
      })}
    </>
  );
}
