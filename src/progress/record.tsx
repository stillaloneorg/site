import { n } from "../home/shared";
import { accessOpener, pagesOf, primaryOf, rankedCatalogue, sizeWords } from "../archive/browse";
import { catalogue, shortYears } from "../archive/catalogue";
import mappings from "../archive/projects.json";
import { Art, collectionArt } from "../home/art";
import { ArtLibrary, CataloguePicture } from "../home/take-part";
import type { readCollectionTotals } from "../home/counts";

export type Collection = { id: string; title: string; state: string };
type Figures = NonNullable<Awaited<ReturnType<typeof readCollectionTotals>>>[number];
const gap = "Not available right now";
const labels = ["Not started", "Read once", "Read twice", "Settled", "Published"];

// A page occupies just one cell. The river includes the pages downstream of each stage too.
function stages(row: Figures | undefined, at: number) {
  if (!row?.data || at - row.as_of > 900) return null;
  const d = row.data;
  const cumulative = [d.pages_known, d.pages_read_once, d.pages_read_twice, d.pages_settled, d.pages_finished];
  if (cumulative.some(value => !Number.isSafeInteger(value))) return null;
  const counts = cumulative.map((value, i) => value! - (cumulative[i + 1] ?? 0));
  if (counts.some(value => value < 0)) return null;
  return { counts, cumulative: cumulative as number[], total: d.pages_known, waiting: d.lines_waiting };
}

type Row = Collection & { country: string; short: string; figures: ReturnType<typeof stages> };

function description(row: Row) {
  const f = row.figures;
  return row.title + " · " + (!f ? gap : n(f.total) + " measured, " + n(f.cumulative[2]) + " read at least twice. " +
    f.counts.map((count, i) => n(count) + " " + (i === 2 ? "read twice, not settled" : labels[i].toLowerCase())).reverse().join(", "));
}

// Fill a run in reading order with at most three rectangles, even for a six-figure count.
function run(start: number, end: number, width: number) {
  const box = (x: number, y: number, w: number, h: number) => w && h ? `M${x} ${y}h${w}v${h}h-${w}Z` : "";
  const first = Math.floor(start / width), last = Math.floor(end / width);
  if (first === last) return box(start % width, first, end - start, 1);
  return box(start % width, first, width - start % width, 1) +
    box(0, first + 1, width, last - first - 1) + box(0, last, end % width, 1);
}

function Wall({ rows }: { rows: Row[] }) {
  const available = rows.flatMap(row => row.figures ? [row.figures] : []);
  const total = available.reduce((sum, f) => sum + f.total, 0);
  const sums = labels.map((_, i) => available.reduce((sum, f) => sum + f.counts[i], 0));
  // Rows arrive largest first. Keep each country together in the order of its largest collection.
  const groups = new Map<string, Row[]>();
  for (const row of rows) groups.set(row.country, [...groups.get(row.country) ?? [], row]);
  const sorted = [...groups.values()].flat();
  const measured = sorted.filter(row => row.figures?.total);
  const small = rows.slice(1).filter(row => row.figures?.total).slice(-3);
  const detail = measured.filter(row => small.includes(row));
  // Option A's main cells are twice as tall as they are wide. Size the wall from the
  // originals alone. The inset has room for a sample, never more than 40% of the width.
  const height = Math.max(8, Math.ceil(Math.sqrt(total / 3.5)));
  let left = 0;
  const blocks = measured.map((row, i) => {
    if (i) left += measured[i - 1].country === row.country ? 3 : 10;
    const x = left, width = Math.ceil(row.figures!.total / height);
    left += width;
    return { row, x, width };
  });
  // At least one column per detail plus the gaps, even for tiny collections.
  const main = Math.max(left, 24 * detail.length, 3 * height);
  const width = detail.length ? Math.ceil(main / .58) : main;
  const zoom = Math.floor(width * .39 / 8);
  const inset = width - zoom * 8;
  const enlarged = detail.map((row, i) => {
    // Divide the available columns evenly, with a one-cell gutter between samples.
    const x = Math.floor((zoom + 1) * i / detail.length);
    const columns = Math.floor((zoom + 1) * (i + 1) / detail.length) - x - 1;
    return { row, x, columns, count: Math.min(row.figures!.total, columns * Math.floor(height / 8)) };
  });
  // The phone uses 358 columns, with a label above each run and a 44 × 22 detail.
  // Both layouts share one accessible SVG and its five patterns.
  let top = 0;
  const phone = measured.map(row => {
    const y = top + 14;
    top = y + Math.ceil(row.figures!.total / 358);
    return { row, y };
  });
  const sample = Math.min(968, measured[0]?.figures?.total ?? 0);
  const sampleY = top + 28;
  const phoneHeight = sampleY + 8 * Math.ceil(sample / 44);
  const text = sorted.map(description).join(". ");
  function cells(row: Row, columns: number, limit = row.figures!.total) {
    let start = 0;
    return row.figures!.counts.map((count, i) => {
      const from = start;
      start = Math.min(limit, start + count);
      return start > from ? <path fill={`url(#stage-${i})`} d={run(from, start, columns)} /> : null;
    });
  }
  const span = (x: number, size: number) => `left:${(100 * x / width).toFixed(2)}%;width:${(100 * size / width).toFixed(2)}%`;
  const above = (y: number) => `bottom:${(100 * (1 - y / phoneHeight)).toFixed(3)}%`;
  const label = (row: Row) => row.id === "us-bluebook" ? "Project Blue Book" :
    row.id === "us-pursue" ? "PURSUE 01–08" : row.id === "es-defensa" ? "Spain · Expedientes" : row.short;
  return <figure class="wall">
    {sorted.filter(row => !row.figures).map(row => <p class="pn-s">{description(row)}</p>)}
    <div class="w-plot" hidden={!total} style={`--phone:358/${2 * phoneHeight}`}>
      <div class="w-desk w-top">
        <div class="w-countries" style={span(0, main)}>{[...groups].map(([country, list]) =>
          <span><b>{country}</b>{list.length} collection{list.length === 1 ? "" : "s"}
            {list.every(r => r.figures) && (pages => <> · {n(pages)} {pages === 1 ? "page" : "pages"}</>)(list.reduce((sum, r) => sum + r.figures!.total, 0))}</span>)}</div>
        {enlarged.map(({ row, x, columns }) => <span class="w-lab" style={span(inset + x * 8, columns * 8)} title={row.short}>
          <b>{row.short}</b>{n(row.figures!.total)}</span>)}
      </div>
      <svg role="img" aria-labelledby="wall-title" viewBox={`0 0 ${width} ${height * 2}`} preserveAspectRatio="xMinYMin meet">
        <title id="wall-title">{text}</title>
        <defs>{labels.map((_, i) => <pattern id={`stage-${i}`} patternUnits="userSpaceOnUse" width="1" height="1">
          <rect width=".9" height=".9" fill={`var(--s${i})`} />
        </pattern>)}</defs>
        <g class="w-desk" transform="scale(1 2)">
          {blocks.map(({ row, x, width }) => <g transform={`translate(${x} 0)`}>
            {cells(row, width)}
            {detail.includes(row) && <rect class="locator" width={width} height={Math.ceil(row.figures!.total / width)} />}
          </g>)}
          {detail.length > 0 && <g class="w-detail" transform={`translate(${inset} 0) scale(8)`}>
            {enlarged.map(({ row, x, columns, count }) => <g transform={`translate(${x} 0)`}>
              <title>{row.title}</title>{cells(row, columns, count)}</g>)}
          </g>}
        </g>
        <g class="w-phone" transform={`scale(${width / 358} ${2 * width / 358})`}>
          {phone.map(({ row, y }) => <g transform={`translate(0 ${y})`}>{cells(row, 358)}</g>)}
          {!!sample && <g transform={`translate(0 ${sampleY}) scale(8)`}>{cells(measured[0], 44, sample)}</g>}
        </g>
      </svg>
      <div class="w-desk w-bottom">
        {blocks.map(({ row, x, width }) => <span class="w-lab" style={span(x, width)}>
          {/* Name only a run wide enough to hold it; the country list above names every collection. */}
          {!detail.includes(row) && width >= .06 * main && <><b>{label(row)}</b>{n(row.figures!.total)}
            {row.id === "us-bluebook" && " pages · US National Archives"}</>}</span>)}
        {detail.length > 0 && <>
          <span class="w-link" style={span(0, main)}>{detail.map(row => row.id === "us-fbi-vault" ? "FBI" : row.short).join(" · ")}, enlarged →</span>
          <span class="w-cap" style={span(inset, width - inset)}>Enlarged 8× · {n(enlarged.reduce((sum, item) => sum + item.count, 0))} cells <span>same colours</span></span>
        </>}
      </div>
      <div class="w-phone">
        {phone.map(({ row, y }) => <span style={above(y)}><b>{label(row)}</b>{n(row.figures!.total)}</span>)}
        {!!sample && <span style={above(sampleY)}><b>Enlarged 8×</b> · first {n(sample)} {sample === 1 ? "page" : "pages"} of {measured[0].short}</span>}
      </div>
    </div>
    <figcaption>
      {available.length > 0 && <div class="legend">{labels.map((label, i) => (i === 0 || sums[0] < total) && <span class="lg"><i class={`sw${i}`} />{label} <b>{n(sums[i])}</b></span>)}</div>}
      {total > 0 && sums[0] === total && available.length === rows.length &&
        <p class="pn-s">No page has been read yet. Each page moves from a first reading to a second, then to settlement and publication.</p>}
      <p class="pn-s">Cells are coloured by count. Their positions do not identify individual pages.</p>
    </figcaption>
  </figure>;
}

function River({ values, max, outline = false }: { values: number[]; max: number; outline?: boolean }) {
  const half = values.map(value => 30 * Math.sqrt(value / max));
  const text = values.map((v, i) => `${n(v)} ${i ? labels[i].toLowerCase() : "measured"}`).join(", ");
  return <svg class="rv-svg" viewBox="0 0 640 64" preserveAspectRatio="none" role="img" aria-label={text}>
    <title>{text}</title>
    {outline ? <rect class="o" x="0" y={32 - half[0]} width="612" height={half[0] * 2} rx="2" /> :
      half.map((h, i) => {
        const next = half[i + 1] ?? 0;
        return h > 0 && <g transform={`translate(${128 * i} 32)`} fill={`var(--s${i})`}>
          <rect x="0" y={-h} width="100" height={2 * h} rx="1" />
          {i < 4 && <path class="c" d={`M100 ${-h}C114 ${-h} 114 ${-next} 128 ${-next}V${next}C114 ${next} 114 ${h} 100 ${h}Z`} />}
        </g>;
      })}
  </svg>;
}

export function RecordSection({ collections, totals, at }: {
  collections: Collection[] | null; totals: Figures[] | null; at: number;
}) {
  const byId = new Map(totals?.map(row => [row.collection, row]));
  const rows = (collections ?? []).map(item => {
    const art = collectionArt(item.id);
    return { ...item, country: art?.country ?? catalogue.countries[item.id.split("-")[0].toUpperCase()]?.name ?? "Other",
      short: art?.short ?? item.title, figures: stages(byId.get(item.id), at) };
  }).sort((a, b) => (b.figures?.total ?? -1) - (a.figures?.total ?? -1));
  const ids: Record<string, string | string[]> = mappings;
  const matched = new Set(rows.flatMap(row => ids[row.id] ?? []));
  const upcoming = rankedCatalogue(matched).filter(item => pagesOf(item)).slice(0, 4);
  const max = Math.max(1, ...rows.map(row => row.figures?.total ?? 0), ...upcoming.map(item => pagesOf(item)!.value));
  const countries = upcoming.map(item => item.country === "GB" ? "uk" : item.country.toLowerCase());
  return <section class="wrap rec" id="record">
    <ArtLibrary countries={[...new Set(countries)]} />
    <div class="wall-h"><h2 class="fig-t">Every page, once</h2>
      <p class="pn-s wall-sub">One cell per measured page, grouped by country and collection.</p></div>
    {rows.length ? <Wall rows={rows} /> : <p class="pn-s">{collections ? "No collections are open." : gap}</p>}
    <div class="sec"><div class="sec-h"><div><h2>Collection by collection</h2>
      <p>One river per collection, from measured scans to published text. Channel height follows the square root of the page count.</p></div></div>
      <div class="pn rv">
        <div class="rv-head"><span /><span>Collection</span><div class="rv-st">{["Measured", ...labels.slice(1)].map(label => <span>{label}</span>)}</div></div>
        {!collections && <p class="rv-div">{gap}</p>}
        {rows.map(({ id, title, country, state, figures: f }) => {
          const primary = primaryOf(id);
          return <div class="rv-row">
            <span class="cov"><Art id={id} placement="card" external /></span>
            <div class="rv-n"><b>{title}</b><span>{[country, primary?.holder, shortYears(primary?.years), state === "paused" && "paused"].filter(Boolean).join(" · ")}</span></div>
            {f ? <><River values={f.cumulative} max={max} /><div class="rv-f">
              <b>{n(f.total)}</b><span>pages measured</span>
              {f.total > 0 && f.cumulative[1] > 0 && <span>{Math.round(f.cumulative[4] / f.total * 100)}% published · {Math.round(f.cumulative[2] / f.total * 100)}% read twice</span>}
              {!!f.waiting && <span class="w">{n(f.waiting)} {f.waiting === 1 ? "line" : "lines"} waiting</span>}
            </div></> : <p class="pn-s">{gap}</p>}
          </div>;
        })}
        {upcoming.length > 0 && <div class="rv-div">Catalogued collections · outlined channels</div>}
        {upcoming.map((item, i) => <div class="rv-row rv-cat">
          <span class="cov"><CataloguePicture code={item.country} nth={countries.slice(0, i).filter(key => key === countries[i]).length} /></span>
          <div class="rv-n"><b>{item.english}</b><span>{item.holder} · {catalogue.countries[item.country]?.name}</span>
            <span class="stamp">Catalogued</span><span class="op">{accessOpener(item.access)}</span></div>
          <River values={[pagesOf(item)!.value]} max={max} outline /><p class="rv-f">{sizeWords(item)}</p>
        </div>)}
      </div>
    </div>
  </section>;
}
