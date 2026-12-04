import type { Context } from "hono";
import type { AccountEnv } from "../accounts/session";
import { GreenFireball, Notice, Readout } from "../design/components";
import { staticPage } from "../pages/page";
import { readPublication, utc } from "../pages/status";

type Project = { id: string; kind: string; state: string; data: string };

const kinds = [
  ["collection", "Collections"],
  ["checking", "Checking projects"],
  ["contest", "Detector contests"],
] as const;

function fmt(n: number) {
  return n.toLocaleString("en-US");
}

function title(project: Project) {
  try {
    const value = JSON.parse(project.data).title;
    if (typeof value === "string" && value !== "") return value;
  } catch {
    // Malformed project data keeps the registry id.
  }
  return project.id;
}

function figure(label: string, value: number | null, unit: string) {
  return <Readout label={label} value={value === null ? "" : fmt(value)} detail={value === null ? "Not published" : unit} />;
}

function unread(known: number | null, once: number | null) {
  if (known === null || once === null) return "Unread pages: not published.";
  if (known === 0) return "No pages measured yet.";
  return `${fmt(known - once)} of ${fmt(known)} measured pages are not yet read.`;
}

export async function analytics(c: Context<AccountEnv>) {
  const work = c.req.query("view") === "work";
  const { as_of, values, run, fataMorgana } = await readPublication(c.env.DB, [
    "pages_known", "pages_read_once", "pages_read_twice", "lines_waiting", "documents_finished",
  ]);
  let projects: Project[] | null = null;
  if (!work) {
    try {
      const listed = await c.env.DB.prepare(
        "SELECT id, kind, state, data FROM projects WHERE state IN ('open', 'paused') ORDER BY kind, id",
      ).all<Project>();
      projects = listed.results;
    } catch {
      projects = null;
    }
  }
  const known = values.pages_known;
  const once = values.pages_read_once;

  return staticPage(c, { title: "Analytics", current: "Analytics" }, (
    <>
      <link rel="stylesheet" href="/assets/analytics/v1/analytics.css" />
      <div class="wrap analytics">
        <h1>Mission control</h1>
        <nav class="seg" aria-label="Analytics views">
          {work ? <a href="/analytics">The archive and the sky</a> : <span aria-current="true">The archive and the sky</span>}
          {work ? <span aria-current="true">The work</span> : <a href="/analytics?view=work">The work</a>}
        </nav>
        {as_of === null ? <p>No totals available</p> : (
          <>
            <p>{!fataMorgana && <GreenFireball />} Totals last published: {utc(as_of)}</p>
            {fataMorgana && <Notice kind="tinted">These totals are more than five minutes old.</Notice>}
          </>
        )}
        {run === null && <p>Last run: not available</p>}
        {run?.outcome === "failed" && <Notice kind="error">The last totals run failed at {utc(run.last_attempt)}.</Notice>}
        {work ? (
          <section>
            <h2>From scans to checked text</h2>
            {as_of !== null && (
              <>
                <div class="readouts">
                  {figure("Measured pages", known, "pages")}
                  {figure("Read once", once, "pages")}
                  {figure("Read twice", values.pages_read_twice, "pages")}
                </div>
                <div class="readouts">
                  {figure("Lines waiting for a person", values.lines_waiting, "lines")}
                  {figure("Finished documents", values.documents_finished, "documents")}
                </div>
              </>
            )}
            <p>Read once and read twice count pages whose readings passed their automatic checks. Pages read twice are also counted as read once.</p>
            {as_of !== null && <p>{unread(known, once)}</p>}
          </section>
        ) : (
          <>
            <section>
              <h2>What exists</h2>
              {projects === null ? <p>Project list not available.</p>
                : projects.length === 0 ? <p>No project is open yet.</p>
                : kinds.map(([kind, heading]) => {
                    const rows = projects.filter(project => project.kind === kind);
                    if (rows.length === 0) return null;
                    return (
                      <>
                        <h3>{heading}</h3>
                        <ul>
                          {rows.map(project => (
                            <li>{title(project)} <span class="state">{project.state === "open" ? "Open" : "Paused"}</span></li>
                          ))}
                        </ul>
                      </>
                    );
                  })}
            </section>
            <section>
              <h2>Every page, once</h2>
              {as_of !== null && <div class="readouts">{figure("Measured pages", known, "pages")}</div>}
            </section>
          </>
        )}
        <p>More sections open as the work they measure starts.</p>
      </div>
    </>
  ));
}
