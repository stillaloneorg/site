// Each caller supplies a document-local prefix; no stored identifier enters an arc id.
type StampBadge = { id: string; name: string; top: string; bottom: string };
const rotations: Record<string, number> = {
  reader_10000: -2.2, settler_1000: 1.8, founding_volunteer: -1.4, three_seasons: 2.4,
  reader_1000: -2.8, settler_100: 1.2, collection: -1.8, first_contribution: 2.8,
};
const codes: Record<string, string> = {
  reader_10000: "R·10K", settler_1000: "S·1K", founding_volunteer: "F·V", three_seasons: "3 S",
  reader_1000: "R·1K", settler_100: "S·100", collection: "COLL", first_contribution: "1ST",
};
const rust = new Set(["reader_10000", "settler_1000", "founding_volunteer", "three_seasons"]);
// The motif names are easter eggs (D-5): internal names only, never in a class, a page or a download.
const motifTeletype = "M0 2h7v5H0zM1 2V0h5v2M2 4h3M2 5.5h3";
const motifRadar = "M3.5 7a3.5 3.5 0 1 1 3.5-3.5H3.5V0M3.5 3.5L6 1";
const motifBalloon = "M3.5 0C-.5 0 0 5 3.5 5S7.5 0 3.5 0ZM3.5 5v1M2.5 6h2v1h-2z";

// Native downloads position each letter on the same arcs. This also works in
// offline SVG renderers that omit textPath; the page keeps its original paths.
function curvedText(value: string, radius: number, size: number, spacing: number, lower = false) {
  const letters = Array.from(value);
  return letters.map((letter, index) => {
    const angle = (index - (letters.length - 1) / 2) * (size * .6 + spacing) / radius;
    const x = (50 + radius * Math.sin(angle)).toFixed(3);
    const y = (50 + (lower ? 1 : -1) * radius * Math.cos(angle)).toFixed(3);
    return <text class="stamp-text" x={x} y={y} font-size={size.toFixed(2)} text-anchor="middle"
      transform={`rotate(${(angle * 180 / Math.PI * (lower ? -1 : 1)).toFixed(2)} ${x} ${y})`}>{letter}</text>;
  });
}

export function Stamp({ badge, at, prefix, native = false }: { badge: StampBadge; at?: number; prefix: string; native?: boolean }) {
  const kind = badge.id.startsWith("collection:") ? "collection" : badge.id;
  const top = (badge.bottom && (badge.top + " " + badge.bottom).length <= 18
    ? badge.top + " " + badge.bottom : badge.bottom || badge.top).toUpperCase();
  const date = at === undefined ? null : new Date(at * 1000);
  const code = codes[kind];
  const motif = kind.startsWith("reader") ? motifTeletype : kind.startsWith("settler") ? motifRadar : motifBalloon;
  const arc = "stamp-" + prefix;
  const className = "stamp " + (rust.has(kind) ? "stamp-rust" : "stamp-blue") + (date ? "" : " faint");
  const label = date ? badge.name + ". Earned " + date.toISOString().slice(0, 10) : undefined;
  const drawing = <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="64" height="64"
    class={native ? className : undefined} role={native && date ? "img" : undefined}
    aria-label={native ? label : undefined} aria-hidden={native && date ? undefined : "true"}>
      <g transform={`rotate(${rotations[kind] ?? rotations.collection} 50 50)`}>
        {!native && <defs>
          <path id={arc + "-top"} d="M18,50 A32,32 0 0 1 82,50" />
          <path id={arc + "-bottom"} d="M11.5,50 A38.5,38.5 0 0 0 88.5,50" />
        </defs>}
        <circle class="stamp-ring" cx="50" cy="50" r="47.6" stroke-width="2.1" />
        <circle class="stamp-ring" cx="50" cy="50" r="43.3" stroke-width="1" />
        <circle class="stamp-ring" cx="50" cy="50" r="27" stroke-width=".8" stroke-dasharray="1.2 1.6" />
        {native ? <>{curvedText(top, 32, Math.min(8.4, (86 / top.length - .7) / .6), .7)}
          {curvedText("STILL ALONE", 38.5, 8.9, .9, true)}</> : <>
          <text class="stamp-text" font-size={Math.min(8.4, (86 / top.length - .7) / .6).toFixed(2)} letter-spacing=".7">
            <textPath href={"#" + arc + "-top"} startOffset="50%" text-anchor="middle">{top}</textPath>
          </text>
          <text class="stamp-text" font-size="8.9" letter-spacing=".9">
            <textPath href={"#" + arc + "-bottom"} startOffset="50%" text-anchor="middle">STILL ALONE</textPath>
          </text>
        </>}
        <path class="stamp-motif" transform="translate(13 46.5)" d={motif} />
        {date ? <>
          <text class="stamp-text" x="50" y="40.2" font-size="8.4" text-anchor="middle" letter-spacing="1.4">{date.toLocaleString("en-US", { month: "short", timeZone: "UTC" }).toUpperCase()}</text>
          <text class="stamp-text" x="50" y="58.4" font-size="23" text-anchor="middle" letter-spacing="-.5">{String(date.getUTCDate()).padStart(2, "0")}</text>
          <text class="stamp-text" x="50" y="69.6" font-size="8.4" text-anchor="middle" letter-spacing="1.4">{date.getUTCFullYear()}</text>
        </> : <text class="stamp-text" x="50" y="56" font-size={code.length > 3 ? 15 : 19} text-anchor="middle" letter-spacing="-.5">{code}</text>}
      </g>
    </svg>;
  return native ? drawing : <span class={className} role={date ? "img" : undefined}
    aria-label={label} aria-hidden={date ? undefined : "true"}>{drawing}</span>;
}
