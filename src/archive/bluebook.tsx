import { usStates } from "../discovery/places";
import places from "./bluebook-places.json";

const states: Record<string, number> = places.states;
const years: Record<string, number> = places.years;
const stateName = (code: string) => usStates[code.toLowerCase()];
const number = (n: number) => n.toLocaleString("en-US");
const sum = (counts: Record<string, number>) => number(Object.values(counts).reduce((a, b) => a + b));
const withState = sum(states), withYear = sum(years);
const most = Math.max(...Object.values(states)), peak = Math.max(...Object.values(years));
const grid = [
  "AK .. .. .. .. .. .. .. .. .. .. ME",
  ".. .. .. .. .. .. .. .. .. .. VT NH",
  ".. WA ID MT ND MN IL WI MI NY RI MA",
  ".. OR NV WY SD IA IN OH PA NJ CT ..",
  ".. CA UT CO NE MO KY WV VA MD DE ..",
  ".. .. AZ NM KS AR TN NC SC DC .. ..",
  ".. .. .. .. OK LA MS AL GA .. .. ..",
  "HI .. .. .. TX .. .. .. .. FL .. ..",
];

export type FileFilter = { key: "state" | "year" | "find"; value: string; label: string; total?: number };

export function fileFilter(params: URLSearchParams): FileFilter | undefined {
  const single = (key: string) => params.getAll(key).length === 1 ? params.get(key)! : "";
  const code = single("state");
  const state = /^[a-zA-Z]{2}$/.test(code) ? code.toUpperCase() : "", year = single("year"), find = single("find").trim();
  if (Object.hasOwn(states, state)) return { key: "state", value: state, label: "from " + stateName(state), total: states[state] };
  if (Object.hasOwn(years, year)) return { key: "year", value: year, label: "from " + year, total: years[year] };
  if (/^[^\p{Cc}]{2,60}$/u.test(find)) return { key: "find", value: find, label: `matching “${find}”` };
}

export function BlueBookFinder({ filter }: { filter?: FileFilter }) {
  return <section class="file-finder" aria-labelledby="finderH">
    <h2 id="finderH">Did anyone see something in your town?</h2>
    <p>The Air Force kept a file on each of these reports. All 50 states are here.</p>
    <form method="get" action="/archive/us-bluebook#flH" role="search">
      <input type="search" name="find" aria-label="Search Blue Book file titles" minlength={2} maxlength={60}
        placeholder="A town, a state or an air base: Roswell, Ohio, Edwards AFB" value={filter?.key === "find" ? filter.value : ""} />
      <button class="btn btn-primary" type="submit">Find files</button>
    </form>
    <h3 id="statesH">Files by state <span>{withState} files name a US state</span></h3>
    <ul role="list" class="file-map" aria-labelledby="statesH">{grid.map((row, i) => row.split(" ").map((code, j) => {
      if (code === "..") return null;
      const n = states[code], name = stateName(code);
      return <li style={{ gridArea: `${i + 1}/${j + 1}`, "--mix": Math.round(8 + 92 * (n / most) ** .6) + "%" }}>
        <a href={`?state=${code}#flH`} aria-label={`${name}, ${number(n)} files`} title={name}
          aria-current={filter?.value === code && filter.key === "state" ? "true" : undefined}>{code}<span>{n}</span></a>
      </li>;
    }))}</ul>
    <h3 id="yearsH">Files by year, 1947 to 1969 <span>{withYear} files name a year</span></h3>
    <ul role="list" class="file-years" aria-labelledby="yearsH">{Object.entries(years).map(([year, n]) => {
      const label = `${year}, ${number(n)} files`;
      return <li class={["1952", "1957", "1966"].includes(year) ? "peak" : undefined}><a href={`?year=${year}#flH`} aria-label={label} title={label}
        aria-current={filter?.value === year && filter.key === "year" ? "true" : undefined}>
        {n > 400 && <span>{n}</span>}<i style={{ height: Math.round(84 * n / peak) + "px" }} />{year.slice(2)}
      </a></li>;
    })}</ul>
  </section>;
}
