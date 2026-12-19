import { n } from "../home/shared";
import { raw } from "hono/html";
import { planned, figure, type PlannedProject, type Denominator } from "../home/coming";
import { scienceArt } from "../home/coming-art";
import type { readHours } from "../home/counts";


function Grid({ id, denominator, feature }: { id: string; denominator: Denominator; feature: boolean }) {
  const { value, scale } = denominator;
  const count = Math.ceil(value / scale);
  const columns = Math.ceil(Math.sqrt(count * (feature ? 7 : 4))), rows = Math.ceil(count / columns);
  const last = count - (rows - 1) * columns;
  return <svg class="grid-cells" viewBox={`0 0 ${columns} ${rows}`} aria-hidden="true">
    <defs><pattern id={`grid-${id}`} width="1" height="1" patternUnits="userSpaceOnUse">
      <rect x=".04" y=".04" width=".92" height=".92" fill="none" stroke-width=".08" />
    </pattern></defs>
    <path d={`M0 0H${columns}V${rows - 1}H${last}V${rows}H0Z`} fill={`url(#grid-${id})`} />
  </svg>;
}

function Project({ project, feature = false }: { project: PlannedProject; feature?: boolean }) {
  const { id, title, stamp, opener, denominator } = project;
  const shown = figure(project);
  const art = scienceArt[id];
  return <article class={feature ? "pn sky-feat" : "sk"}>
    <span class={feature ? "sky-art" : "sk-art"}>
      <svg viewBox={art.viewBox} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
        <defs><symbol id={`sci-${id}`} viewBox={art.viewBox}>{raw(art.body)}</symbol></defs>
        <use href={`#sci-${id}`} />
      </svg>
    </span>
    <div class={feature ? "sf" : "sk-b"}>
      <div class={feature ? "sf-top" : "sk-t"}><h3>{title}</h3><span class="stamp">{stamp}</span></div>
      {shown && denominator && <>
        <p class={feature ? "sf-fig" : "sk-f"}><b>0</b> of {shown}</p>
        <Grid id={id} denominator={denominator} feature={feature} />
        <p class="sk-c">{denominator.scale === 1 ? "one cell per " + denominator.unit.split(" in ")[0].replace(/s$/, "") :
          `1 cell = ${n(denominator.scale)} ${denominator.unit}`}</p>
      </>}
      <p class={feature ? "sf-op" : "sk-op"}>{opener}</p>
    </div>
  </article>;
}

export function Sky() {
  const [feature, ...checking] = planned.filter(project => project.kind === "checking");
  const contests = planned.filter(project => project.kind === "contest");
  return <section class="sec wrap" id="sky">
    <div class="sec-h"><div><span class="kick">The sky</span><h2>Searched so far</h2>
      <p>Each planned project sits beside the grid it will fill. The scale is shown below each grid.</p></div></div>
    <Project project={feature} feature />
    <p class="sky-sub">Checking · {checking.length} more</p>
    <div class="sky-grid">{checking.map(project => <Project project={project} />)}</div>
    <p class="sky-sub">Detector contests · {contests.length}</p>
    <div class="sky-grid">{contests.map(project => <Project project={project} />)}</div>
  </section>;
}

type Hours = Awaited<ReturnType<typeof readHours>>;
type Sample = { label: string; value: number | null; decisions?: number };

function Chart({ samples, daily }: { samples: Sample[]; daily?: boolean }) {
  const high = Math.max(1, ...samples.flatMap(s => [s.value ?? 0, s.decisions ?? 0]));
  const ceiling = high < 4 ? high : Math.ceil(high / 4) * 4;
  const y = (v: number) => Math.round((1 - v / ceiling) * 1000) / 10;
  const times = samples.map(s => s.label);
  const empty = daily && samples.every(s => s.value === 0 && s.decisions === 0);
  const text = samples.map(s => s.label + " · " + (s.value === null ? "gap" : daily ?
    `${n(s.value)} pages, ${n(s.decisions!)} lines` : n(s.value) + " agents"));
  return <>
    <div class="ch">
      {empty ? <p class="ch-note">No accepted work in the last 30 days.</p> : <>
        <span class="ch-y">{n(ceiling)}</span><span class="ch-y zero">0</span>
        <div class="ch-in"><svg class={daily ? "daily" : "hourly"} viewBox={`0 0 ${samples.length * 10} 100`} preserveAspectRatio="none" role="img" aria-label={text.join(". ")}>
          {[0, 25, 50, 75].map(v => <path class="gl" d={`M0 ${v}h${samples.length * 10}`} />)}
          {samples.map(({ value, decisions }, i) => {
            const x = 10 * i, previous = samples[i - 1]?.value;
            if (value === null) return <path class="gap" d={`M${x + 3} 98l4 -4`}><title>{text[i]}</title></path>;
            return <g><title>{text[i]}</title>{daily ? <>
              <rect class="b1" x={x + 1} y={y(value)} width="4" height={100 - y(value)} />
              <rect class="b2" x={x + 5} y={y(decisions!)} width="4" height={100 - y(decisions!)} />
            </> : <path class="ln" d={previous == null ? `M${x + 4} ${y(value)}h2` : `M${x - 5} ${y(previous)}L${x + 5} ${y(value)}`} />}</g>;
          })}
        </svg></div>
      </>}
    </div>
    <div class="ch-x"><span>{times[0]}</span><span>{times[Math.floor(times.length / 2)]}</span><span>{times.at(-1)}</span></div>
    <div class="ch-key">{daily && <><span><i class="sw4" />Pages read</span><span><i class="sw2" />Lines settled</span></>}
      {samples.some(s => s.value === null) && <span>╱ Missing hours</span>}</div>
  </>;
}

export function Activity({ hours, at }: { hours: Hours; at: number }) {
  if (!hours) return <p class="act">Not available right now</p>;
  const hour = at - at % 3600, today = at - at % 86400;
  const rows = new Map(hours.map(row => [row.hour, row]));
  // Do not present a partial past day as a daily total. Today runs through the current hour.
  const days = Array.from({ length: 30 }, (_, i) => {
    const start = today - (29 - i) * 86400;
    const label = new Date(start * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
    let value = 0, decisions = 0;
    for (let t = start; t < start + 86400 && t <= hour; t += 3600) {
      const row = rows.get(t);
      if (!row) return { label, value: null };
      value += row.pages;
      decisions += row.decisions;
    }
    return { label, value, decisions };
  });
  const agents = Array.from({ length: 24 }, (_, i) => {
    const t = hour - (23 - i) * 3600;
    return { label: new Date(t * 1000).toISOString().slice(11, 16), value: rows.get(t)?.agents_24h ?? null };
  });
  return <div class="act">
    <div class="pn"><h3 class="pn-t">Pages read and lines settled</h3><p class="pn-s">Accepted work per day, last 30 days, UTC.</p><Chart samples={days} daily /></div>
    <div class="pn"><h3 class="pn-t">Agents in the 24 hours before each hour</h3><p class="pn-s">Last 24 hours, UTC.</p><Chart samples={agents} /></div>
  </div>;
}
