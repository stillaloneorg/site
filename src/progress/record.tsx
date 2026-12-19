import { pagesOf, primaryOf, rankedCatalogue, sizeWords } from "../archive/browse";
import { catalogue } from "../archive/catalogue";
import mappings from "../archive/projects.json";
import { Art, ArtDefs, ArtSymbols, collectionArt } from "../home/art";
import { accessOpener, ArtLibrary, CataloguePicture } from "../home/take-part";
import type { readCollectionTotals } from "../home/counts";

export type Collection = { id: string; title: string; state: string };
type Figures = NonNullable<Awaited<ReturnType<typeof readCollectionTotals>>>[number];
const n = (value: number) => value.toLocaleString("en-US");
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
  return row.title + " · " + (!f ? gap : n(f.total) + " measured, " + n(f.cumulative[2]) + " read twice. " +
    f.counts.map((count, i) => n(count) + " " + labels[i].toLowerCase()).reverse().join(", "));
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
  const sorted = rows.slice().sort((a, b) => a.country.localeCompare(b.country) || (b.figures?.total ?? 0) - (a.figures?.total ?? 0));
  const detail = sorted.filter(row => row.figures?.total).sort((a, b) => a.figures!.total - b.figures!.total).slice(0, 3).reverse();
  const height = Math.max(24, Math.ceil(Math.sqrt(total / 1.84)));
  const groups = new Map<string, Row[]>();
  for (const row of sorted) groups.set(row.country, [...groups.get(row.country) ?? [], row]);
  let left = 0;
  const blocks = sorted.map((row, index) => {
    if (index) left += sorted[index - 1].country === row.country ? 2 : 6;
    const x = left, width = Math.max(1, Math.ceil((row.figures?.total ?? 0) / height));
    left += width;
    return { row, x, width };
  });
  const width = Math.max(left, 44), zoomWidth = Math.floor(width / 12);
  const sampleWidth = Math.max(1, Math.floor((zoomWidth - detail.length + 1) / detail.length));
  const sampleSize = sampleWidth * Math.floor(height / 8);
  const text = sorted.map(description).join(". ");
  function cells(row: Row, columns: number, limit: number) {
    let start = 0;
    return row.figures?.counts.map((count, i) => {
      const from = start;
      start += count;
      return count && from < limit ? <path fill={`url(#stage-${i})`} d={run(from, Math.min(start, limit), columns)} /> : null;
    });
  }
  return <figure class="wall">
    <div class="w-labels">
      <div class="w-countries">{[...groups].map(([country, list]) => <span><b>{country}</b> {list.length} collection{list.length === 1 ? "" : "s"}
        {list.every(r => r.figures) && <> · {n(list.reduce((sum, r) => sum + r.figures!.total, 0))} pages</>}</span>)}</div>
      {detail.length > 0 && <div class="w-names">{detail.map(row => <span><b>{row.short}</b> {n(row.figures!.total)}</span>)}</div>}
    </div>
    {sorted.filter(row => !row.figures).map(row => <p class="pn-s">{description(row)}</p>)}
    <div class="w-plot">
      <svg role="img" aria-label={text} viewBox={`0 0 ${detail.length ? width + 12 + 8 * zoomWidth : width} ${height}`}>
        <title>{text}</title>
        <defs>{labels.map((_, i) => <pattern id={`stage-${i}`} patternUnits="userSpaceOnUse" width="1" height="1">
          <rect width=".9" height=".9" fill={`var(--s${i})`} />
        </pattern>)}</defs>
        {blocks.map(({ row, x, width }) => row.figures && <g transform={`translate(${x} 0)`}>
          <title>{description(row)}</title>{cells(row, width, row.figures.total)}
          {detail.includes(row) && <rect class="locator" width={width} height={Math.min(height, Math.ceil(Math.min(sampleSize, row.figures.total) / width))} />}
        </g>)}
        {detail.length > 0 && <g transform={`translate(${width + 12} 0) scale(8)`}>{detail.map((row, i) =>
          <g transform={`translate(${i * (sampleWidth + 1)} 0)`}><title>{row.title}</title>{cells(row, sampleWidth, sampleSize)}</g>)}</g>}
      </svg>
    </div>
    <figcaption>{detail.length > 0 && <p class="w-cap">Enlarged 8× · first {n(sampleSize)} cells or fewer per collection</p>}
      {available.length > 0 && <div class="legend">{labels.map((label, i) => <span class="lg"><i class={`sw${i}`} />{label} <b>{n(sums[i])}</b></span>)}</div>}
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
  const upcoming = rankedCatalogue(new Set(Object.values(mappings).flat())).filter(item => pagesOf(item)).slice(0, 4);
  const max = Math.max(1, ...rows.map(row => row.figures?.total ?? 0), ...upcoming.map(item => pagesOf(item)!.value));
  const countries = upcoming.map(item => item.country === "GB" ? "uk" : item.country.toLowerCase());
  return <section class="wrap rec" id="record">
    <ArtDefs /><ArtSymbols ids={rows.map(row => row.id)} placements={["card"]} />
    <ArtLibrary countries={[...new Set(countries)]} />
    <div class="wall-h"><h2 class="fig-t">Every page, once</h2>
      <p class="pn-s wall-sub">One cell per measured page, grouped by country and collection. Up to three small collections are enlarged 8×.</p></div>
    {rows.length ? <Wall rows={rows} /> : <p class="pn-s">{collections ? "No collections are open." : gap}</p>}
    <div class="sec"><div class="sec-h"><div><h2>Collection by collection</h2>
      <p>One river per collection, from measured scans to published text. Channel height follows the square root of the page count.</p></div></div>
      <div class="pn rv">
        <div class="rv-head"><span /><span>Collection</span><div class="rv-st">{["Measured", ...labels.slice(1)].map(label => <span>{label}</span>)}</div></div>
        {!collections && <p class="rv-div">{gap}</p>}
        {rows.map(({ id, title, country, state, figures: f }) => {
          const primary = primaryOf(id);
          return <div class="rv-row">
            <span class="cov"><Art id={id} placement="card" /></span>
            <div class="rv-n"><b>{title}</b><span>{[country, primary?.holder, primary?.years, state === "paused" && "paused"].filter(Boolean).join(" · ")}</span></div>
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
