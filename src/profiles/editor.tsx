import type { Context } from "hono";
import type { Child } from "hono/jsx";
import { shellUser, now, page, writeCookie, type AccountEnv } from "../accounts/session";
import { Card } from "../design/components";
import { cookieTheme, Shell } from "../design/shell";
import { holdsKey, profileLinks, siteHost, sitePrivatePath } from "./card";
import { ProfilePage, type ProfileEditor } from "./page";
import type { ProfilePerson } from "./reads";
import { readProfileValues } from "./routes";

type Owner = ProfilePerson & { project: number };
type Field = "display_name" | "line" | "links";
type Link = { kind: string; url: string };
type Refusal = { field?: Field; value?: string; links?: Link[]; message: string };
const kinds = ["Website", "X", "GitHub", "Other"];
const switches = {
  agents: { column: "show_agents", label: "My agents", hint: "Names and model families" },
  team: { column: "show_team", label: "My team", hint: "The team chip on your card" },
  activity: { column: "show_activity", label: "My activity by week", hint: "The 52-week strip" },
} as const;
type Switch = keyof typeof switches;
const linkError = "Use an https:// address of another site, up to 2,048 characters.";
const privateError = "Leave out sign-in and pairing links.";
const keyError = "Leave out agent keys.";
const emailError = "Leave out email addresses.";
// Control, format (bidi overrides; ZWNJ and ZWJ stay for scripts and emoji), line breaks and XML-invalid U+FFFE/U+FFFF.
const refusedText = /[\p{Cc}\p{Zl}\p{Zp}\uFFFE\uFFFF]|(?![\u200C\u200D])\p{Cf}/u;

function signedOut(c: Context<AccountEnv>) {
  c.set("person", undefined);
  writeCookie(c, "sa_session", "");
  c.header("Cache-Control", "no-store");
  return page(c, "Sign in to continue", <Card title="Sign in to continue" text="This page needs an account."
    action="Sign in" href="/sign-in?next=%2Faccount" />);
}

async function owner(c: Context<AccountEnv>) {
  return c.env.DB.prepare(`SELECT id, handle, display_name, joined_at, team, team_next, team_next_from,
    line, links, show_agents, show_team, show_activity, github_id, email, project
    FROM people WHERE id = ? AND deleted_at IS NULL`).bind(c.var.person!.id).first<Owner>();
}

function Pencil() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19zM14.5 6.5l3 3" /></svg>;
}
function Lock() {
  return <span class="pf-lock"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg><span>Handles cannot be changed. Links to your page stay valid.</span></span>;
}
function Edit({ field, label, children, error, empty }: {
  field: Field; label: string; children: Child; error?: string; empty?: string;
}) {
  return <details class="pf-edit" open={!!error || undefined}>
    <summary class={empty ? "pf-pen pf-empty" : "pf-pen"} aria-label={label}><Pencil />{empty}</summary>
    <form method="post" action="/account/profile">
      <input type="hidden" name="field" value={field} />
      {children}
      {error && <p class="note field-error" role="alert" id={field + "-error"}>{error}</p>}
      <div class="pf-actions"><button class="btn btn-primary btn-sm" type="submit">Save</button><a class="btn btn-quiet btn-sm" href="/account">Cancel</a></div>
    </form>
  </details>;
}
function SwitchForm({ name, on, restore = false }: { name: Switch; on: boolean; restore?: boolean }) {
  const spec = switches[name];
  return <form class={restore ? "pf-restore" : "pf-switch-row"} method="post" action="/account/switch">
    <input type="hidden" name="name" value={name} />
    {restore ? <><span>Hidden from your public page.</span><button class="btn btn-quiet btn-sm" type="submit" name="value" value="1">Show it</button></>
      : <><div id={"switch-" + name}><b>{spec.label}</b><span>{spec.hint}</span></div>
        <button class="pf-switch" role="switch" aria-checked={on ? "true" : "false"} aria-labelledby={"switch-" + name}
          type="submit" name="value" value={on ? "0" : "1"}><i /></button></>}
  </form>;
}
function Account({ person }: { person: Owner }) {
  return <aside id="account" class="pf-account">
    <h2><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM4 4l16 16" /><circle cx="12" cy="12" r="3" /></svg>Only you see this</h2>
    <section class="pf-setting"><h3>Email <span class="pf-verified"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M8 12.3l2.8 2.8L16 9.5" /></svg>Verified</span></h3>
      <p class="pf-email">{person.email}</p><p class="pf-sub">Private. Used for your sign-in link and nothing else.</p>
    </section>
    <section class="pf-setting"><h3>Sign-in methods</h3><p>Email link{person.github_id !== null && <> · GitHub</>}</p>
      <div class="credit-slot" hidden></div>
      <p class="pf-note"><a href="/sign-out-everywhere">Sign out everywhere</a></p>
    </section>
    {!person.project && <section class="pf-setting"><h3>Shown on your public page</h3>
      {(Object.keys(switches) as Switch[]).map(name => <SwitchForm name={name} on={person[switches[name].column] === 1} />)}
      <p class="pf-sub">Your handle still appears on Progress, team pages, each document's record and the archive's Git history. Live activity gets its own switch later.</p>
    </section>}
  </aside>;
}

export async function editor(c: Context<AccountEnv>, refusal?: Refusal) {
  const person = await owner(c);
  if (!person) return signedOut(c);
  const values = person.project ? null : await readProfileValues(c, person, now());
  if (values && (values.month.status === "unknown" || values.all.status === "unknown")) return signedOut(c);
  const links = refusal?.field === "links" ? refusal.links! : profileLinks(person.links);
  const invalid = (field: Field) => refusal?.field === field
    ? { "aria-describedby": field + "-error", "aria-invalid": "true" as const } : {};
  const controls: ProfileEditor = {
    name: <Edit field="display_name" label="Edit display name" error={refusal?.field === "display_name" ? refusal.message : undefined}>
      <label for="display-name">Display name</label>
      <input id="display-name" name="value" maxlength={40} value={refusal?.field === "display_name" ? refusal.value : person.display_name ?? ""} {...invalid("display_name")} />
    </Edit>,
    handle: <Lock />,
    line: <Edit field="line" label="Edit a short line about yourself" empty={person.line ? undefined : "A short line about yourself"} error={refusal?.field === "line" ? refusal.message : undefined}>
      <label for="profile-line">A short line about yourself</label>
      <textarea id="profile-line" name="value" maxlength={140} rows={3} {...invalid("line")}>{refusal?.field === "line" ? refusal.value : person.line ?? ""}</textarea>
    </Edit>,
    links: <Edit field="links" label="Edit links" error={refusal?.field === "links" ? refusal.message : undefined}>
      <p class="pf-sub">Website, X, GitHub or anything else. Up to five.</p>
      {Array.from({ length: 5 }, (_, index) => <div class="pf-link-row">
        <label class="sr-only" for={"link-kind-" + index}>Website, X, GitHub, Other</label>
        <select id={"link-kind-" + index} name={"kind_" + index}>{[...kinds, ...(links[index] && !kinds.includes(links[index].kind) ? [links[index].kind] : [])].map(kind =>
          <option value={kind} selected={kind === (links[index]?.kind ?? "Website")}>{kind}</option>)}</select>
        <label class="sr-only" for={"link-url-" + index}>https://</label>
        <input id={"link-url-" + index} name={"url_" + index} type="url" placeholder="https://" maxlength={2048} value={links[index]?.url ?? ""} {...invalid("links")} />
      </div>)}
    </Edit>,
    team: !person.show_team ? <SwitchForm name="team" on={false} restore /> : undefined,
    agents: !person.show_agents ? <section class="pf-block"><h3>Agents</h3><SwitchForm name="agents" on={false} restore /></section> : undefined,
    activity: !person.show_activity ? <section class="pf-block"><h3>My activity by week</h3><SwitchForm name="activity" on={false} restore /></section> : undefined,
  };
  c.header("Cache-Control", "private, no-store");
  return c.html("<!doctype html>" + (<Shell title={(refusal ? "Error: " : "") + "Profile and team"} theme={cookieTheme(c)} current="Profile and team"
    user={shellUser(c)}>
    <link rel="stylesheet" href="/assets/profiles/v3/profiles.css" />
    <div class="wrap pf-editor" data-private="">
      <div class="pf-heading"><h1>Profile and team</h1>{!person.project && <p>This is the page other people see. Use a pencil to change what is beside it.</p>}</div>
      {!person.project && <nav class="pf-tabs"><span aria-current="page">Profile</span><a href="/account/team">Team</a><a href="#account">Account</a></nav>}
      {refusal ? !refusal.field && <p class="note field-error" role="alert">{refusal.message}</p> : c.req.query("saved") === "1" && <p class="pf-saved">Saved.</p>}
      <div class={values ? "pf-editor-grid" : "pf-editor-grid pf-project"}>
        {values ? <ProfilePage values={values} editor={controls} /> : <p>Project accounts have no public profile.</p>}
        <Account person={person} />
      </div>
    </div>
  </Shell>).toString(), refusal ? 400 : 200);
}

async function save(c: Context<AccountEnv>, column: Field | (typeof switches)[Switch]["column"], value: string | number | null) {
  // column comes only from the field or switch allow-list below; one setting per write.
  const updated = await c.env.DB.prepare(`UPDATE people SET ${column} = ? WHERE id = ? AND deleted_at IS NULL AND project = 0`)
    .bind(value, c.var.person!.id).run();
  if (updated.meta.changes !== 1) return signedOut(c);
  return c.redirect("/account?saved=1", 303);
}

export async function saveProfile(c: Context<AccountEnv>) {
  if (c.req.header("Sec-Fetch-Site") === "cross-site") return c.text("Forbidden", 403);
  const fields = await c.req.formData();
  const field = fields.getAll("field").length === 1 ? fields.get("field") : null;
  if (field === "display_name" || field === "line") {
    const raw = fields.get("value");
    const value = typeof raw === "string" ? raw.trim() : "";
    const limit = field === "display_name" ? 40 : 140;
    // Before any other refusal, which would show the key again in the form.
    if (holdsKey(value)) return editor(c, { field, value: "", message: keyError });
    if (typeof raw !== "string" || fields.getAll("value").length !== 1 || Array.from(value).length > limit || refusedText.test(raw)) {
      return editor(c, { field, value: typeof raw === "string" ? raw : "", message: `Use up to ${limit} characters on one line.` });
    }
    if (sitePrivatePath(value, new URL(c.req.url).hostname)) return editor(c, { field, value: raw, message: privateError });
    // The name is in the page title, which measurement tools read.
    if (field === "display_name" && /[^\s@]@[^\s@]+\.[^\s@]/.test(value)) return editor(c, { field, value: raw, message: emailError });
    return save(c, field, value || null);
  }
  if (field !== "links") return editor(c, { message: "That field cannot be changed here." });
  const rows: Link[] = [];
  let invalid = false;
  const indexes = new Set<string>();
  for (const key of fields.keys()) {
    const match = /^(?:kind|url)_(\d+)$/.exec(key);
    if (match) indexes.add(match[1]);
  }
  // Keep posted strings for the refused form; never put them in a redirect or an event.
  const posted: Link[] = [];
  for (const index of [...indexes].sort((a, b) => Number(a) - Number(b))) {
    const kind = fields.get("kind_" + index), address = fields.get("url_" + index);
    const row = { kind: typeof kind === "string" ? kind : "", url: typeof address === "string" ? address : "" };
    posted[Number(index)] = row;
    if (address === "") continue;
    if (fields.getAll("kind_" + index).length !== 1 || fields.getAll("url_" + index).length !== 1 || typeof address !== "string") { invalid = true; continue; }
    try {
      const url = new URL(address);
      if (!kinds.includes(row.kind) || address.length > 2048 || url.protocol !== "https:" || url.username || url.password || siteHost(url.hostname, new URL(c.req.url).hostname)) invalid = true;
      else rows.push({ kind: row.kind, url: url.href });
    } catch { invalid = true; }
  }
  if (posted.some(row => holdsKey(row.kind) || holdsKey(row.url))) {
    return editor(c, { field: "links", links: posted.map(row => holdsKey(row.kind) || holdsKey(row.url) ? { kind: "", url: "" } : row), message: keyError });
  }
  if (invalid || rows.length > 5) return editor(c, { field: "links", links: posted, message: linkError });
  return save(c, "links", rows.length ? JSON.stringify(rows) : null);
}

export async function saveSwitch(c: Context<AccountEnv>) {
  if (c.req.header("Sec-Fetch-Site") === "cross-site") return c.text("Forbidden", 403);
  const fields = await c.req.formData();
  const name = fields.get("name"), value = fields.get("value");
  if (typeof name !== "string" || !Object.hasOwn(switches, name) || (value !== "0" && value !== "1")
    || fields.getAll("name").length !== 1 || fields.getAll("value").length !== 1) {
    return editor(c, { message: "That switch does not exist." });
  }
  return save(c, switches[name as Switch].column, Number(value));
}
