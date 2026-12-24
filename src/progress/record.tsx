import { allPage, allSize, allSlice, n } from "../home/shared";
import { accessOpener, CountryArt, countryOf, onlyEntryOf, pagesOf, rankedCatalogue, sizeWords } from "../archive/browse";
import { catalogue, shortYears } from "../archive/catalogue";
import mappings from "../archive/projects.json";
import { Art, collectionArt, hasArt } from "../home/art";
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

// Id prefixes that are not a country code in the catalogue.
const otherPlaces: Record<string, string> = {
  eu: "International bodies", un: "International bodies", nato: "International bodies", official: "International bodies", su: "Soviet Union",
};

type Row = Collection & { country: string; short: string; figures: ReturnType<typeof stages> };

// Fill a run in reading order with one outline, even for a six-figure count.
function run(start: number, end: number, width: number) {
  const first = Math.floor(start / width), last = Math.floor(end / width), from = start % width, to = end % width;
  if (first === last) return `M${from} ${first}H${to}V${first + 1}H${from}Z`;
  return `M${from} ${first}H${width}V${last}` + (to ? `H${to}V${last + 1}` : "") + "H0" + (from ? `V${first + 1}H${from}` : "") + "Z";
}

// One dot is 100 pages. A stage with any page keeps at least one dot, and dots fill from the most advanced stage.
const PER_DOT = 100;
function dots(cumulative: number[]) {
  const reached = cumulative.map(() => 0);
  for (let i = cumulative.length - 1; i >= 0; i--) {
    const own = cumulative[i] - (cumulative[i + 1] ?? 0);
    reached[i] = Math.max(Math.round(cumulative[i] / PER_DOT), (reached[i + 1] ?? 0) + (own > 0 ? 1 : 0), i ? 0 : 1);
  }
  return { total: reached[0], counts: reached.map((value, i) => value - (reached[i + 1] ?? 0)) };
}

type Country = { name: string; rows: Row[]; pages: number; cumulative: number[] };

function Block({ country, first }: { country: Country; first: boolean }) {
  const { name, rows, pages, cumulative } = country;
  const head = <p class="w-l"><b>{name}</b>{n(pages)}</p>;
  if (pages < PER_DOT / 2) {
    const stage = cumulative.reduce((last, value, i) => value > 0 ? i : last, -1);
    return <div class="w-c">{head}<svg class="w-s" viewBox="0 0 7 7" width="7" height="7" aria-hidden="true">
      <circle cx="3.5" cy="3.5" r="2" class={stage > 0 ? `w-f${stage}` : "w-o"} /></svg></div>;
  }
  const { total, counts } = dots(cumulative);
  // The largest country runs wide and 26 rows deep, so the others fill the space beside it.
  const columns = Math.max(Math.ceil(Math.sqrt(total)), first ? Math.ceil(total / 26) : 0);
  let start = 0;
  const paths = [4, 3, 2, 1, 0].map(i => {
    const from = start;
    start += counts[i];
    return start > from ? <path fill={`url(#dot-${i})`} d={run(from, start, columns)} /> : null;
  });
  const height = Math.ceil(total / columns);
  return <div class={first ? "w-c w-big" : "w-c"} title={rows.length > 2 ? undefined : rows.map(row => row.short).join(" · ")}>{head}
    <svg viewBox={`0 0 ${columns} ${height}`} width={7 * columns} height={7 * height} aria-hidden="true">{paths}</svg></div>;
}

function Wall({ rows }: { rows: Row[] }) {
  const available = rows.flatMap(row => row.figures ? [row.figures] : []);
  const total = available.reduce((sum, f) => sum + f.total, 0);
  const sums = labels.map((_, i) => available.reduce((sum, f) => sum + f.counts[i], 0));
  const groups = new Map<string, Row[]>();
  for (const row of rows) if (row.figures?.total) groups.set(row.country, [...groups.get(row.country) ?? [], row]);
  const countries: Country[] = [...groups].map(([name, list]) => ({ name, rows: list,
    pages: list.reduce((sum, row) => sum + row.figures!.total, 0),
    cumulative: labels.map((_, i) => list.reduce((sum, row) => sum + row.figures!.cumulative[i], 0)) }))
    .sort((a, b) => b.pages - a.pages);
  // The drawing in words, by country as it is drawn; each collection's figures are in the list below it.
  const text = [sums.map((count, i) => n(count) + " " + (i === 2 ? "read twice, not settled" : labels[i].toLowerCase())).reverse().join(", "),
    ...countries.map(country => `${country.name} ${n(country.pages)} measured, ${n(country.cumulative[2])} read at least twice`)].join(". ");
  const missing = rows.filter(row => !row.figures);
  return <figure class="wall">
    {missing.length > 3 ? <p class="pn-s">{n(missing.length)} collections · {gap}</p> : missing.map(row => <p class="pn-s">{row.title} · {gap}</p>)}
    <svg width="0" height="0" class="art-defs" aria-hidden="true"><defs>{labels.map((_, i) => <pattern id={`dot-${i}`} patternUnits="userSpaceOnUse" width="1" height="1">
      <circle cx=".5" cy=".5" r=".37" fill={`var(--s${i})`} /></pattern>)}</defs></svg>
    {countries.length > 0 && <div class="w-plot" role="img" aria-label={text}>
      <Block country={countries[0]} first />
      {countries.length > 1 && <div class="w-rest">{countries.slice(1).map(country => <Block country={country} first={false} />)}</div>}
    </div>}
    <figcaption>
      {available.length > 0 && <div class="legend">{labels.map((label, i) => (i === 0 || sums[0] < total) && <span class="lg"><i class={`sw${i}`} />{label} <b>{n(sums[i])}</b></span>)}</div>}
      {total > 0 && sums[0] === total && available.length === rows.length &&
        <p class="pn-s">No page has been read yet. Each page moves from a first reading to a second, then to settlement and publication.</p>}
      <p class="pn-s">One dot is {PER_DOT} pages; a small dot is a country with fewer than {PER_DOT / 2}. Dots take the colour of the stage their pages reached, and none stands for particular pages.</p>
    </figcaption>
  </figure>;
}

const round = (value: number) => Math.round(value * 10) / 10;
function River({ values, max, outline }: { values: number[]; max: number; outline?: string }) {
  const half = values.map(value => round(30 * Math.sqrt(value / max)));
  const text = outline ?? values.map((v, i) => `${n(v)} ${i ? labels[i].toLowerCase() : "measured"}`).join(", ");
  return <svg class="rv-svg" viewBox="0 0 640 64" preserveAspectRatio="none" role="img">
    <title>{text}</title>
    {outline ? <rect class="o" x="0" y={round(32 - half[0])} width="612" height={round(half[0] * 2)} rx="2" /> :
      half.map((h, i) => {
        const next = half[i + 1] ?? 0;
        return h > 0 && <g transform={`translate(${128 * i} 32)`} fill={`var(--s${i})`}>
          <rect y={-h} width="100" height={round(2 * h)} rx="1" />
          {i < 4 && <path class="c" d={`M100 ${-h}C114 ${-h} 114 ${-next} 128 ${-next}V${next}C114 ${next} 114 ${h} 100 ${h}Z`} />}
        </g>;
      })}
  </svg>;
}

// The full list is a table of the same figures: a river for each of 70 collections would weigh more than the page may.
function FullList({ rows, link }: { rows: Row[]; link: (id: string) => string }) {
  return <div class="pn"><table class="ptab">
    <thead><tr><th scope="col">Collection</th><th scope="col">Measured</th><th scope="col">Read twice</th><th scope="col">Published</th></tr></thead>
    <tbody>{rows.map(({ id, title, state, figures: f }) => <tr>
      <th scope="row"><a href={link(id)}>{title}</a>{state === "paused" && " · paused"}</th>
      {f ? <><td>{n(f.total)}</td><td>{n(f.cumulative[2])}</td><td>{n(f.cumulative[4])}</td></> : <td colspan={3}>{gap}</td>}</tr>)}</tbody>
  </table></div>;
}

// The rivers of the largest collections; the rest wait behind a link to the full list.
const riversFront = 6;
export function RecordSection({ collections, totals, at, url, boardLink }: {
  collections: Collection[] | null; totals: Figures[] | null; at: number; url: string; boardLink: (id: string) => string;
}) {
  const byId = new Map(totals?.map(row => [row.collection, row]));
  const rows = (collections ?? []).map(item => {
    const art = collectionArt(item.id);
    const prefix = item.id.split("-")[0];
    return { ...item, country: art?.country ?? otherPlaces[prefix] ?? catalogue.countries[prefix.toUpperCase()]?.name ?? "Other",
      short: art?.short ?? item.title, figures: stages(byId.get(item.id), at) };
  }).sort((a, b) => (b.figures?.total ?? -1) - (a.figures?.total ?? -1));
  const ids: Record<string, string | string[]> = mappings;
  const matched = new Set(rows.flatMap(row => ids[row.id] ?? []));
  const upcoming = rankedCatalogue(matched).filter(item => pagesOf(item)).slice(0, 4);
  const all = rows.length > riversFront ? allPage(url, rows.length) : 0;
  const allLink = (page: number) => {
    const params = new URL(url).searchParams;
    params.set("all", String(page));
    return "/progress?" + params + "#collections";
  };
  const max = Math.max(1, ...rows.map(row => row.figures?.total ?? 0), ...upcoming.map(item => pagesOf(item)!.value));
  const countries = upcoming.map(item => item.country === "GB" ? "uk" : item.country.toLowerCase());
  return <section class="wrap rec" id="record">
    {!all && <ArtLibrary countries={[...new Set(countries)]} />}
    <div class="wall-h"><h2 class="fig-t">Every page, once</h2>
      <p class="pn-s wall-sub">Every measured page, grouped by country.</p></div>
    {rows.length ? <Wall rows={rows} /> : <p class="pn-s">{collections ? "No collections are open." : gap}</p>}
    <div class="sec" id="collections"><div class="sec-h"><div><h2>Collection by collection</h2>
      <p>{all ? "Every open or paused collection, the largest first, in pages. Open one to see its boards."
        : "One river per collection, from measured scans to published text. Channel height follows the square root of the page count."}</p></div></div>
      {all ? <><FullList rows={allSlice(rows, all)} link={boardLink} />
        {rows.length > allSize && <p class="pn-s">{all > 1 && <a href={allLink(all - 1)}>Previous page</a>} {all * allSize < rows.length && <a href={allLink(all + 1)}>Next page</a>}</p>}</>
      : <div class="pn rv">
        <div class="rv-head"><span /><span>Collection</span><div class="rv-st">{["Measured", ...labels.slice(1)].map(label => <span>{label}</span>)}</div></div>
        {!collections && <p class="rv-div">{gap}</p>}
        {rows.slice(0, riversFront).map(({ id, title, country, state, figures: f }) => {
          const primary = onlyEntryOf(id);
          return <div class="rv-row">
            <span class="cov">{hasArt(id, "card") ? <Art id={id} placement="card" external /> : <CountryArt code={countryOf(id)} />}</span>
            <div class="rv-n"><b>{title}</b><span>{[country, primary?.holder, shortYears(primary?.years), state === "paused" && "paused"].filter(Boolean).join(" · ")}</span></div>
            {f ? <><River values={f.cumulative} max={max} /><div class="rv-f">
              <b>{n(f.total)}</b><span>pages measured</span>
              {f.total > 0 && f.cumulative[1] > 0 && <span>{Math.round(f.cumulative[4] / f.total * 100)}% published · {Math.round(f.cumulative[2] / f.total * 100)}% read twice</span>}
              {!!f.waiting && <span class="w">{n(f.waiting)} {f.waiting === 1 ? "line" : "lines"} waiting</span>}
            </div></> : <p class="pn-s">{gap}</p>}
          </div>;
        })}
        {rows.length > riversFront && <div class="rv-div"><a href={allLink(1)}>Show all {n(rows.length)} collections</a></div>}
        {upcoming.length > 0 && <div class="rv-div">Catalogued collections · outlined channels</div>}
        {upcoming.map((item, i) => <div class="rv-row rv-cat">
          <span class="cov"><CataloguePicture code={item.country} nth={countries.slice(0, i).filter(key => key === countries[i]).length} /></span>
          <div class="rv-n"><b>{item.english}</b><span>{item.holder} · {catalogue.countries[item.country]?.name}</span>
            <span class="stamp">Catalogued</span><span class="op">{accessOpener(item.access)}</span></div>
          <River values={[pagesOf(item)!.value]} max={max} outline={sizeWords(item)!} /><p class="rv-f">{sizeWords(item)}</p>
        </div>)}
      </div>}
    </div>
  </section>;
}
