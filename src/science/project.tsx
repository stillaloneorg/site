import type { Context } from "hono";
import { html } from "hono/html";
import type { AccountEnv } from "../accounts/session";
import { now, shellUser } from "../accounts/session";
import { cookieTheme, Shell } from "../design/shell";
import { archiveFor } from "../desk/publication";
import { deskPaused } from "../desk/safeguards";
import { readPublication, STALE_AFTER_SECONDS, utc } from "../pages/status";
import type { ProjectFile } from "../registry/validate";
import type { ScienceBatch, ScienceFrame, ScienceImage } from "./batch";
import { KnownObjectsIcon, markedRemark, MarkedCandidateIcon } from "./review";

type Method = Pick<ScienceBatch, "revision" | "question" | "results" | "tests" | "source">;
type Packet = Pick<ScienceBatch, "question" | "results" | "tests" | "source"> & {
  id?: string; ref: string; date: string; limitations?: string; text?: string; context?: string; image?: ScienceImage; frames?: ScienceFrame[]; known_objects?: string[];
};
type Check = { class?: string; reason?: string; evidence?: { quotes?: string[]; tests?: Record<string, string> } };
type Item = { id: string; state: string; packet: string; final: string | null; lead: number; audit: number;
  a: string | null; b: string | null; c: string | null; d: string | null; decision: string | null };
type Parent = { batch: string; parent: string; ref: string; status: string; usable: number | null; total: number | null;
  unit: string; domain: string; method: string; published_at: number | null; head: string | null; pr: number | null; items: string; older: number };
type Latest = { batch: string; path: "text" | "signal"; method: string; packet: string | null; published_at: number | null };
const format = (value: number) => value.toLocaleString("en-US");
const resultName = (value: string) => value === "none_fits" ? "None fits" : value === "more_evidence" ? "More evidence needed" : value === "cannot_tell" ? "Could not tell" : value.replace(/_/g, " ").replace(/^./, c => c.toUpperCase());
const statusClasses: Record<string, string> = { a: "s-todo", b: "s-ind", c: "s-ind", d: "s-ind", person: "s-person", closed: "s-pub" };
const statuses: Record<string, string> = { a: "To be checked", b: "Waiting for an independent check", c: "Waiting for a top-tier check", d: "Waiting for a top-tier check", person: "Waiting for a person", closed: "Waiting for publication" };
const images = (packet: Packet): ScienceImage[] => packet.frames ?? (packet.image ? [packet.image] : []);
function permitted(source: Method["source"]) {
  try {
    const url = new URL(source.url);
    return source.copy === true && url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}
function coverage(parent: Parent) {
  return parent.usable !== null && parent.total !== null
    ? `Coverage: ${format(parent.usable)} of ${format(parent.total)} ${parent.unit}` : "Coverage not available.";
}
function frameUrl(project: string, id: string, n: number) {
  return "/work/" + encodeURIComponent(project) + "/frame?" + new URLSearchParams({ item: id, n: String(n) });
}
function Evidence({ project, id, packet, published, quotes }: { project: string; id: string; packet: Packet; published: boolean; quotes: string[] }) {
  const frame = (image: ScienceImage, n: number) => <img src={frameUrl(project, id, n)} alt={image.caption} width="640" height="480" loading="lazy" />;
  const showImages = published && permitted(packet.source);
  return <figure class="evfig">
    {showImages && packet.image && <div class="evbox">{frame(packet.image, 0)}</div>}
    {showImages && packet.frames && <>
      <div class="marked-frames">{packet.frames.map((image, n) => image.role === "marked" && <div class="evbox">{frame(image, n)}</div>)}</div>
      <div class="comparison-frames">{packet.frames.map((image, n) => image.role === "comparison" && <figure>{frame(image, n)}<figcaption>{image.caption}</figcaption></figure>)}</div>
      <p class="evkey"><span><MarkedCandidateIcon />Marked candidate</span><span><KnownObjectsIcon />Known objects</span></p>
      {packet.known_objects?.length ? <p class="known-objects">{packet.known_objects.join(", ")}</p> : null}
    </>}
    {packet.text !== undefined && <><blockquote class="remark">{markedRemark(packet.text, quotes)}</blockquote><p class="ctxl">{packet.date} · {packet.context}</p></>}
  </figure>;
}
function Records({ project, parent, source, root }: { project: string; parent: Parent; source: Method["source"]; root: string }) {
  return <div class="lev">
    {permitted(source) ? <a href={source.url}>Source at the holder</a> : <span>Source image unavailable</span>}
    {parent.head && <a href={`${root}/blob/${parent.head}/science/${project}/${encodeURIComponent(parent.batch)}/results.yaml`}>Raw judgements</a>}
    {parent.pr !== null && <a href={`${root}/pull/${parent.pr}`}>Decision and audit</a>}
    {parent.head && <a href={`${root}/tree/${parent.head}/science/${project}/${encodeURIComponent(parent.batch)}`}>View in repository</a>}
  </div>;
}
function ItemRow({ project, parent, item, root }: { project: string; parent: Parent; item: Item; root: string }) {
  const packet: Packet = JSON.parse(item.packet), published = parent.published_at !== null;
  // Even a closed working item has no public answer until its whole batch has landed.
  const sub = packet.text !== undefined && packet.context ? <span>{packet.context}</span> : null;
  if (!published) return <li class="lr" id={item.id}><div class="lr-g">
    <div class="lc lsrc"><b>{packet.ref}</b>{sub}</div>
    <div class="lc"><span class="cl">Status</span><span class={"lst " + statusClasses[item.state]}><i aria-hidden="true" />{statuses[item.state]}</span></div>
  </div></li>;
  const checks: Check[] = [item.a, item.b, item.c, item.d].filter((detail): detail is string => detail !== null).map(detail => JSON.parse(detail));
  const decision: Check | null = item.decision ? JSON.parse(item.decision) : null;
  const selected = [...checks].reverse().find(check => check.class === item.final);
  const namedClasses = [...new Set(checks.map(check => check.class ?? ""))].map(resultName);
  const made = item.lead ? packet.results.map(resultName) : namedClasses;
  const checksMade = made.join(", ");
  const count = item.lead ? made.length : checks.length;
  const leadTitle = "Unexplained so far after checks: " + packet.results.map(resultName).join(", ");
  return <li class={"lr" + (item.lead ? " is-open" : "")} id={item.id}><div class="lr-g">
    <div class="lc lsrc"><span class="cl">Source</span><b>{packet.ref}</b>{sub}</div>
    <div class="lc"><span class="cl">Status</span><span class="lst s-done"><i aria-hidden="true" />Checked</span></div>
    <div class="lc lres"><span class="cl">Result</span>{item.lead ? <a class="lead-btn" href={"#lead-" + item.id} id={"lead-" + item.id + "-label"}>{leadTitle}</a> : <><b>{item.final && resultName(item.final)}</b>
      {packet.text !== undefined ? selected?.evidence?.quotes?.map(quote => <span class="why q">“{quote}”</span>)
        : (decision?.reason ?? selected?.reason) && <span class="why">{decision?.reason ?? selected?.reason}</span>}</>}
    </div>
    <div class="lc lchk"><span class="cl">Checks made</span><b>{count} {count === 1 ? "check" : "checks"}</b>{!item.lead && <span>{checksMade}</span>}
      {item.audit === 1 && item.c !== null && item.state === "closed" && checks[0]?.class === checks[1]?.class && <span>audited</span>}
    </div>
    <div class="lc"><span class="cl">Evidence</span><Records project={project} parent={parent} source={packet.source} root={root} /></div>
  </div>
    {item.lead ? <details class="lead-details" id={"lead-" + item.id} open>
      <summary class="lead-toggle" aria-labelledby={"lead-" + item.id + "-label"}><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.5l6 6 6-6" /></svg></summary>
      <article class="lead" aria-labelledby={"lead-" + item.id + "-h"}>
      <p class="lead-h"><span class="lst s-done"><i aria-hidden="true" />Checked</span></p><h3 id={"lead-" + item.id + "-h"}>{leadTitle}</h3><div class="lead-grid">
        <Evidence project={project} id={item.id} packet={packet} published={published} quotes={checks.flatMap(check => check.evidence?.quotes ?? [])} />
        <div><dl class="kv"><dt>Source</dt><dd>{packet.ref}</dd><dt>Date</dt><dd>{packet.date}</dd>
          <dt>Limitations</dt><dd>{packet.limitations}{packet.limitations && " · "}{coverage(parent)}</dd>
          <dt>Checks made</dt><dd>{count} checks: {checksMade}</dd></dl>
          <Records project={project} parent={parent} source={packet.source} root={root} /><p class="soon">Discussions coming soon!</p>
        </div></div></article></details> : null}
  </li>;
}
function Coverage({ project, path, totals }: { project: ProjectFile; path: string; totals: Awaited<ReturnType<typeof readPublication>> }) {
  const { as_of, values } = totals, stale = as_of !== null && now() - as_of > STALE_AFTER_SECONDS;
  const figures = [["searched", "Searched"], ...(path === "signal" ? [["raised", "Raised"], ["checked", "Checked"]] : [["checked", "Entries judged"]]), ["people", "Waiting for a person"], ["unexplained", "Unexplained so far"]];
  const searched = values["science_searched:" + project.id], total = project.unit_total;
  const units = project.unit === "entry" ? "entries" : project.unit + "s";
  const missing = figures.some(([key]) => values["science_" + key + ":" + project.id] === null);
  return <section class="cov compact" aria-labelledby="coverage-heading"><div class="cv-top">
    <h2 class="cv-h" id="coverage-heading">Search coverage</h2><p class="cv-asof mono">{missing ? <span>Not available right now</span> : as_of !== null && (stale
      ? <><span>Last published {utc(as_of)}</span><span class="old">These totals are more than five minutes old.</span></>
      : <span>as of {utc(as_of).slice(11)}</span>)}</p></div>
    <div class="cv-figs" style={"--n:" + (figures.length - 1)}>{figures.map(([key, label]) => {
      const value = values["science_" + key + ":" + project.id];
      return <div class="cv-c"><span class="cv-l">{label}</span><span class="cv-v">{value === null
        ? <span class="gap" aria-label="Not available">—</span> : format(value)}</span>
        {value !== null && key === "searched" && <span class="cv-u">{total != null ? "of " + format(total) + " " + units : value === 1 ? project.unit : units} searched</span>}
      </div>;
    })}</div>
    {total != null && searched !== null && <span class="hair cv-bar" aria-hidden="true"><i style={"width:" + (total > 0 ? Math.min(100, searched / total * 100) : 0) + "%"} /></span>}
  </section>;
}
function MethodSection({ project, latest }: { project: ProjectFile; latest: Latest | null }) {
  const method: Method | null = latest ? JSON.parse(latest.method) : null;
  const packet: Packet | null = latest?.packet ? JSON.parse(latest.packet) : null;
  // 400.2a: captions and key always; frames from the batch's acceptance (every science_batches row is accepted), when the rights allow copying.
  const showFigure = packet !== null && images(packet).length > 0, showFrames = showFigure && permitted(packet!.source);
  return <section class="meth" aria-labelledby="method-heading"><div class="meth-grid"><div>
    <h2 id="method-heading">How this project works</h2>{method && <div class="how-b"><p class="how-q">{method.question}</p><div class="how-cols">
      {showFigure && <figure class="evfig">{showFrames && <div class="evbox method-strip">{images(packet!).map((image, n) => <img src={frameUrl(project.id, packet!.id!, n)} alt={image.caption} width="640" height="480" loading="lazy" />)}</div>}
        <figcaption class="evcap">{images(packet!).map(image => <b>{image.caption}</b>)}
          {latest?.path === "signal" && <p class="evkey"><span><MarkedCandidateIcon />Marked candidate</span><span><KnownObjectsIcon />Known objects</span></p>}
        </figcaption>
      </figure>}
      <ol class="msteps">{latest?.path === "signal" ? <>
        <li>For a signal, check the ordinary explanations listed for the project. If none fits, say so. A top-tier third agent checks it.</li>
        <li>Give the evidence for the answer.</li><li>A completed search that found nothing is published.</li>
      </> : <><li>For text, two independent agents judge the entry.</li><li>Give the evidence for the answer.</li>
        <li>A top-tier third agent decides disagreements and checks one agreed entry in ten. A person decides only what the agents cannot settle.</li>
        <li>Text entries have no hidden known answers.</li><li>A completed search that found nothing is published.</li></>}</ol></div>
      <div class="cases"><span>{latest?.path === "signal" ? "Tests to apply" : "Result"}</span>{(latest?.path === "signal" ? method.tests : method.results.map(resultName)).map(test => <span class="case">{test}</span>)}</div>
      <dl class="kv"><dt>Source</dt><dd>{method.source.credit}</dd><dt>Revision</dt><dd class="mono">{method.revision}</dd></dl>
    </div>}</div>
    <div class="crit"><h2>Opening criteria</h2><ul>{project.gate.criteria.map(criterion => <li>{criterion}</li>)}</ul></div>
  </div></section>;
}

// Order the small batch index, then seek individual parents by their composite primary key.
// The recursion visits only the 25 displayed parents and one look-ahead parent, including across batches.
const parentWindow = `WITH RECURSIVE ordered AS MATERIALIZED (
  SELECT b.project, b.batch, row_number() OVER (ORDER BY accepted_at DESC, batch DESC) AS position
  FROM science_batches b WHERE b.project = ?1
    AND EXISTS (SELECT 1 FROM science_parents p WHERE p.project = b.project AND p.batch = b.batch)
), walk(position, parent, n) AS (
  SELECT position, CASE WHEN batch = ?2 THEN ?3 ELSE '' END, 0 FROM ordered
    WHERE position = CASE WHEN ?2 = '' THEN 1 ELSE (SELECT position FROM ordered WHERE batch = ?2) END
  UNION ALL
  SELECT CASE WHEN EXISTS (SELECT 1 FROM science_parents p WHERE p.project = ?1 AND p.batch = b.batch AND p.parent > w.parent)
      THEN w.position ELSE w.position + 1 END,
    coalesce((SELECT min(parent) FROM science_parents p WHERE p.project = ?1 AND p.batch = b.batch AND p.parent > w.parent),
      (SELECT min(parent) FROM science_parents p WHERE p.project = ?1 AND p.batch = next.batch)), w.n + 1
  FROM walk w JOIN ordered b ON b.position = w.position LEFT JOIN ordered next ON next.position = w.position + 1
  WHERE w.n < 26 AND w.parent IS NOT NULL
)
SELECT p.*, b.method, b.published_at, b.head, b.pr,
  EXISTS (SELECT 1 FROM walk WHERE n = 26 AND parent IS NOT NULL) AS older,
  (SELECT json_group_array(json_object('id', i.id, 'state', i.state, 'packet', i.packet,
    'final', CASE WHEN b.published_at IS NOT NULL THEN i.final END,
    'lead', CASE WHEN b.published_at IS NOT NULL THEN i.lead ELSE 0 END,
    'audit', i.audit,
    'a', a.detail, 'b', second.detail, 'c', third.detail, 'd', fourth.detail, 'decision', decision.detail))
    FROM science_items i INDEXED BY science_items_parent
    LEFT JOIN events a ON b.published_at IS NOT NULL AND a.id = i.a_event
    LEFT JOIN events second ON b.published_at IS NOT NULL AND second.id = i.b_event
    LEFT JOIN events third ON b.published_at IS NOT NULL AND third.id = i.c_event
    LEFT JOIN events fourth ON b.published_at IS NOT NULL AND fourth.id = i.d_event
    LEFT JOIN events decision ON b.published_at IS NOT NULL AND decision.id = i.closed_event
    WHERE i.project = p.project AND i.parent = p.parent AND i.batch = p.batch) AS items
FROM walk w JOIN ordered ordered_batch ON ordered_batch.position = w.position
JOIN science_batches b ON b.project = ordered_batch.project AND b.batch = ordered_batch.batch
JOIN science_parents p ON p.project = b.project AND p.batch = b.batch AND p.parent = w.parent
WHERE w.n BETWEEN 1 AND 25 ORDER BY w.n`;

export async function scienceProject(c: Context<AccountEnv>): Promise<Response> {
  const id = c.req.param("id") ?? "";
  const row = await c.env.DB.prepare("SELECT state, data FROM projects WHERE id = ? AND kind = 'checking'").bind(id).first<{ state: ProjectFile["state"]; data: string }>();
  if (row === null) return c.notFound();
  const project: ProjectFile = { ...JSON.parse(row.data), state: row.state };
  const latest = await c.env.DB.prepare(`SELECT b.batch, b.path, b.method, b.published_at,
    (SELECT json_set(i.packet, '$.id', i.id) FROM science_parents p
      JOIN science_items i INDEXED BY science_items_parent ON i.project = p.project AND i.parent = p.parent AND i.batch = p.batch
      WHERE p.project = b.project AND p.batch = b.batch ORDER BY i.rowid LIMIT 1) AS packet
    FROM (SELECT * FROM science_batches WHERE project = ?
      ORDER BY accepted_at DESC, batch DESC LIMIT 1) b`).bind(id).first<Latest>();
  const hasLog = project.state === "open" || project.state === "paused";
  const totals = await readPublication(c.env.DB, ["searched", "raised", "checked", "people", "unexplained"].map(key => "science_" + key + ":" + id));
  const parents = hasLog ? (await c.env.DB.prepare(parentWindow).bind(id, c.req.query("batch") ?? "", c.req.query("parent") ?? "").all<Parent>()).results : [];
  const last = parents.at(-1), root = "https://github.com/" + archiveFor(c.env.ENVIRONMENT);
  const stateWords = { draft: "Not open yet", approved: "Approved", open: "Open", paused: "Paused" };
  return c.html(html`<!DOCTYPE html>${<Shell title={project.title} theme={cookieTheme(c)} user={shellUser(c)}>
    <link rel="stylesheet" href="/assets/science/v1/science.css" />
    <div class="science-project"><section class="wrap dhead" aria-labelledby="project-title"><nav class="crumbs" aria-label="Breadcrumb"><ol>
      <li><a href="/take-part">Take part</a></li><li><span aria-current="page">{project.title}</span></li></ol></nav>
      <div class="pj-head"><div class="pj-id"><p class="science-label">Science</p><h1 id="project-title">{project.title}</h1><p class="pj-holder">{project.holder}</p></div>
        <div class="facts"><span class={"stt st-" + project.state}><i aria-hidden="true" />{stateWords[project.state]}</span>
          {project.state === "draft" && <span>Waiting for approval</span>}{project.state === "approved" && <span>Waiting to open</span>}
          {hasLog && totals.values["science_checked:" + id] === 0 && <span>Nothing checked yet</span>}<span class="mono">Unit · {project.unit}</span></div>
        {project.state === "open" && <div class="pj-go">{deskPaused(c.env) ? <span class="btn btn-quiet">Desk paused</span> : <a class="btn btn-primary" href="/docs#science-checks">Help check this project</a>}
          <a class="btn btn-quiet" href="/review/science">Review decisions</a></div>}</div>
      {project.state === "paused" && <div class="banner" role="note"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg><div><b>This project is paused.</b></div></div>}
    </section><div class="wrap pj-end">{hasLog && <><Coverage project={project} path={latest?.path ?? "text"} totals={totals} />
      <section class="log" aria-labelledby="log-heading"><div class="log-h"><h2 id="log-heading">{latest?.path === "signal" ? "Candidate log" : "Entry log"}</h2></div><div class="board">
        {parents.length === 0 ? <p class="empty"><b>No entries in the log yet.</b></p> : <>
          <div class="lr-g lg-h" aria-hidden="true"><span>Source</span><span>Status</span><span>Result</span><span>Checks made</span><span>Evidence</span></div>
          {parents.map(parent => { const method: Method = JSON.parse(parent.method), items: Item[] = JSON.parse(parent.items);
            return <section><h3 class="bdiv">{parent.ref}</h3><div class="lr"><div class="lr-g">
              <div class="lc lsrc"><b>{method.source.credit}</b><span>{parent.domain}</span><span>Revision · {method.revision}</span></div>
              <div class="lc">{parent.status === "incomplete" ? <><span class="cl">Status</span><span class="lst s-inc"><i aria-hidden="true" />Search incomplete</span></>
                : parent.published_at !== null && items.length === 0 ? <><span class="cl">Status</span><span class="lst s-none"><i aria-hidden="true" />Searched, nothing found</span></> : null}</div>
              <div class="lc lres"><span class="cl">Result</span>{coverage(parent)}</div>
              <div class="lc" /><div class="lc">{parent.published_at !== null && <Records project={id} parent={parent} source={method.source} root={root} />}</div>
            </div></div><ul class="rows">{items.map(item => <ItemRow project={id} parent={parent} item={item} root={root} />)}</ul></section>;
          })}
          {last?.older === 1 && <div class="bmore"><a href={"/work/" + encodeURIComponent(id) + "?" + new URLSearchParams({ batch: last.batch, parent: last.parent })}>Older results</a></div>}
        </>}
      </div></section></>}
      <MethodSection project={project} latest={latest} /><p class="soon page-soon">Discussions coming soon!</p>
    </div></div>
  </Shell>}`, 200, { "Cache-Control": "no-cache" });
}

export async function scienceProjectFrame(c: Context<AccountEnv>): Promise<Response> {
  const n = c.req.query("n") ?? "";
  if (!/^\d+$/.test(n) || !Number.isSafeInteger(Number(n))) return c.notFound();
  // A published item's frames on an open or paused project; from its acceptance, in any state, the method item of the latest batch,
  // the one "How this project works" draws on every project page (400.2a).
  const item = await c.env.DB.prepare(`SELECT i.packet FROM science_items i
    JOIN projects pj ON pj.id = i.project AND pj.kind = 'checking'
    JOIN science_batches sb ON sb.project = i.project AND sb.batch = i.batch
    WHERE i.project = ?1 AND i.id = ?2 AND (sb.published_at IS NOT NULL AND pj.state IN ('open', 'paused')
      OR i.id = (SELECT mi.id
        FROM (SELECT project, batch FROM science_batches WHERE project = ?1 ORDER BY accepted_at DESC, batch DESC LIMIT 1) lb
        JOIN science_parents mp ON mp.project = lb.project AND mp.batch = lb.batch
        JOIN science_items mi INDEXED BY science_items_parent ON mi.project = mp.project AND mi.parent = mp.parent AND mi.batch = mp.batch
        ORDER BY mi.rowid LIMIT 1))`)
    .bind(c.req.param("id"), c.req.query("item") ?? "").first<{ packet: string }>();
  if (!item) return c.notFound();
  const packet: Packet = JSON.parse(item.packet);
  if (!permitted(packet.source)) return c.notFound();
  const image = images(packet)[Number(n)];
  if (!image) return c.notFound();
  const object = await c.env.SCANS.get("science/" + c.req.param("id") + "/" + image.sha256);
  if (!object || object.customMetadata?.sha256 !== image.sha256) { await object?.body.cancel(); return c.notFound(); }
  return c.body(object.body, 200, { "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
    "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" });
}
