import { raw } from "hono/html";
import type { Child } from "hono/jsx";

// One line of one page, followed through five stops. The markup shows every stop's end state;
// public/assets/static-pages/v1/roadmap.js draws the pencil line and holds back the stops it has not reached.
const lineId = "bb-0193-p012-l07";
const reading = "At approximately 14.30 hrs on 12 March 1952 the object was seen over the control tower by the pilot and the navigator.";

// Each dot is one event: a zero-length stroke with a round cap. The phone drawing has its own scale.
const lanes = [
  { name: "Brazil", key: "br",
    wide: "M170.5 70.5h0M202.6 78.2h0M200.2 72.1h0M202.5 82.3h0M373.4 76.7h0M370.5 68.5h0M375.8 82.5h0M374.7 74.8h0M372.2 78.4h0M370 74.1h0M374.3 81.4h0M372.3 75.4h0M376.5 79.4h0M455.3 68.9h0M456.3 69.6h0M454.3 68.7h0M201.3 78.3h0M299.3 80h0M440.3 71.1h0M494.8 79.9h0M440.3 79h0M367 71.7h0M469.7 77.4h0M398.2 75.3h0M390.8 79.2h0M499 74.1h0",
    narrow: "M47.9 102.2h0M68.2 110.4h0M66.6 103.8h0M68.1 114.8h0M176 108.7h0M174.2 100h0M177.5 115h0M176.8 106.7h0M175.2 110.5h0M173.9 106h0M176.6 113.8h0M175.3 107.3h0M177.9 111.6h0M227.7 100.4h0M228.3 101.2h0M227.1 100.2h0M67.3 110.5h0M129.2 112.2h0M218.2 102.8h0M252.7 112.1h0M218.2 111.2h0M172 103.4h0M236.8 109.5h0M191.7 107.3h0M186.9 111.3h0M255.3 106h0" },
  { name: "Spain", key: "es",
    wide: "M199.6 109.5h0M375.5 116.5h0M378 114h0M370.5 117.2h0M373.7 103.7h0M372.2 113.9h0M371.1 116.4h0M373.8 106.7h0M371.3 103.6h0M373 103.6h0M455.8 105h0M452.6 104.3h0M458.4 106h0M456.6 104.7h0M469.4 117.2h0M416.9 115.3h0M491.4 113.7h0M338.3 116h0M425.2 105.5h0M280.1 105.4h0M438.7 115.9h0M463.4 110.5h0M339.4 104.3h0M443.2 115.3h0M372.8 108.8h0M375.5 113.4h0",
    narrow: "M66.2 148.4h0M177.3 155.9h0M178.9 153.2h0M174.2 156.6h0M176.2 142.2h0M175.3 153.1h0M174.5 155.8h0M176.2 145.4h0M174.7 142.1h0M175.8 142.1h0M228 143.6h0M226 142.8h0M229.7 144.7h0M228.5 143.2h0M236.6 156.7h0M203.4 154.6h0M250.5 152.9h0M153.8 155.4h0M208.7 144.1h0M117 144.1h0M217.2 155.2h0M232.8 149.5h0M154.6 142.9h0M220.1 154.6h0M175.6 147.7h0M177.3 152.6h0" },
  { name: "United Kingdom", key: "uk",
    wide: "M171.9 149.5h0M198.5 141.7h0M207.2 149.7h0M206.4 139.8h0M195.9 146.8h0M203.7 152h0M207.1 140.7h0M379.4 150.1h0M378.8 152.4h0M378.3 150.7h0M378.8 146.9h0M381.5 150.8h0M455.5 141.8h0M459.3 139.6h0M461.7 145.1h0M460.6 148.7h0M463.1 150.4h0M459.2 152h0M460.5 145.4h0M453.8 148.5h0M277.8 148.6h0M468 139.4h0M445.8 149.7h0M373.3 151.8h0M463.1 145.2h0M442.3 151.8h0M502.4 146.6h0M237.9 146h0M558.2 145.8h0M387.3 143.9h0M269.4 141.7h0M589.1 148.8h0M529.4 140.5h0M376.8 143.6h0M400.3 141.5h0M404.9 144.9h0M240.8 150.8h0M341.8 141.1h0M289.2 140h0M538.4 144.8h0M382.2 141h0M564 151.3h0M482.6 147.7h0M499.6 147.4h0",
    narrow: "M48.8 195.8h0M65.5 187.4h0M71.1 195.9h0M70.6 185.3h0M64 192.9h0M68.8 198.3h0M71 186.3h0M179.8 196.3h0M179.4 198.8h0M179.1 197h0M179.4 193h0M181.1 197.2h0M227.8 187.5h0M230.2 185.2h0M231.7 191h0M231.1 194.9h0M232.6 196.7h0M230.2 198.4h0M231 191.4h0M226.8 194.6h0M115.6 194.8h0M235.7 185h0M221.7 196h0M175.9 198.2h0M232.6 191.2h0M219.5 198.2h0M257.4 192.7h0M90.4 192.1h0M292.7 191.8h0M184.8 189.7h0M110.3 187.4h0M312.2 194.9h0M274.5 186.2h0M178.2 189.4h0M193 187.2h0M195.9 190.9h0M92.3 197.1h0M156 186.8h0M122.8 185.6h0M280.1 190.7h0M181.6 186.7h0M296.4 197.7h0M244.9 193.9h0M255.7 193.4h0" },
  { name: "United States", key: "us",
    wide: "M173 175.9h0M168.3 174.8h0M168.3 173.8h0M164.7 184.9h0M168.1 183.8h0M167.1 174.5h0M169.7 185.5h0M172.4 185.4h0M169 180.8h0M169.8 179.9h0M169.7 180.1h0M167.3 179.4h0M168.3 186.9h0M171.3 175.7h0M169.7 184.6h0M164.7 178.3h0M173.1 180.5h0M206.3 179.8h0M200 176h0M208.8 179.8h0M201.7 179.8h0M201.6 174.4h0M208.5 187.2h0M201.7 184.2h0M207.9 187h0M198.8 174.9h0M200.3 175.5h0M208.3 185.1h0M207.5 183.9h0M206.2 175.6h0M209.7 182.1h0M201.6 179.7h0M197.6 177.8h0M204.7 181.3h0M200 187.2h0M207.3 177.7h0M199.3 180.2h0M201.9 180.5h0M373.3 185.3h0M380 185.1h0M375.5 185.9h0M455.4 184.6h0M464.5 177.9h0M175.2 183.4h0M236.2 183.6h0M236.7 180.5h0M208.6 188.3h0M220.4 179.7h0M240.9 184h0M288.5 175.2h0M191.3 180.4h0M186.7 185.7h0M263.5 174.1h0M189.5 180.7h0M269.3 182.9h0M169.8 180.5h0M208.6 175.1h0M176 186.2h0M311.6 176.4h0M195.6 178.8h0M174.6 181h0M307.9 187h0M264.3 179.6h0M213.3 178.1h0M177.5 185.1h0M276.4 177.5h0M284.6 181.1h0M220.8 176.2h0M260 188.5h0M701.9 187h0M654.5 174.3h0M680.8 186.3h0M696.3 181.1h0M656.1 187.6h0M691.4 182.4h0M689.9 174.1h0",
    narrow: "M49.4 228.6h0M46.5 227.4h0M46.5 226.3h0M44.2 238.1h0M46.4 237h0M45.7 227h0M47.4 238.8h0M49.1 238.7h0M46.9 233.8h0M47.4 232.8h0M47.4 233h0M45.9 232.3h0M46.5 240.3h0M48.4 228.4h0M47.4 237.8h0M44.2 231.1h0M49.5 233.5h0M70.5 232.7h0M66.5 228.7h0M72 232.7h0M67.6 232.7h0M67.5 227h0M71.9 240.6h0M67.6 237.4h0M71.5 240.4h0M65.8 227.5h0M66.7 228.2h0M71.7 238.4h0M71.3 237.1h0M70.4 228.2h0M72.6 235.2h0M67.5 232.6h0M65 230.6h0M69.5 234.3h0M66.5 240.6h0M71.1 230.4h0M66.1 233.1h0M67.7 233.4h0M176 238.6h0M180.1 238.4h0M177.3 239.2h0M227.8 237.9h0M233.5 230.7h0M50.8 236.6h0M89.4 236.7h0M89.7 233.5h0M71.9 241.8h0M79.4 232.6h0M92.3 237.2h0M122.4 227.8h0M61 233.3h0M58.1 239h0M106.6 226.7h0M59.9 233.7h0M110.3 236h0M47.5 233.5h0M71.9 227.7h0M51.4 239.6h0M137 229.1h0M63.8 231.6h0M50.4 234h0M134.7 240.4h0M107.1 232.5h0M74.9 230.9h0M52.3 238.4h0M114.7 230.3h0M119.9 234.1h0M79.7 228.9h0M104.4 242h0M383.4 240.4h0M353.5 226.9h0M370.1 239.7h0M379.9 234.1h0M354.5 241h0M376.8 235.5h0M375.9 226.7h0" },
  { name: "Denmark", key: "dk",
    wide: "M165.2 211.8h0M201.9 217h0M207.5 221.7h0M376.1 222.3h0M371.1 216.7h0M375.7 220h0M457.2 222.3h0M455.7 210.8h0M297.4 221.6h0M467 216.9h0M305.4 217.5h0M218.2 215h0M226.2 208.6h0M395.5 212.1h0",
    narrow: "M44.5 271.5h0M67.7 277.1h0M71.2 282h0M177.7 282.7h0M174.5 276.7h0M177.4 280.3h0M228.9 282.7h0M228 270.5h0M128 281.9h0M235.1 277h0M133.1 277.6h0M78 274.9h0M83.1 268.1h0M189.9 271.9h0" },
];

function Timeline({ wide }: { wide: boolean }) {
  const [left, right, top, step, axis] = wide ? [120, 706, 76, 35, 240] : [16, 386, 108, 42, 302];
  const [radius, dot] = wide ? [5.5, 5.2] : [6, 5.8];
  const x = (year: number) => +(left + (year - 1940) * (right - left) / 85).toFixed(2);
  const landed = wide ? 204.1 : 69.1;
  const us = top + 3 * step;
  return (
    <svg viewBox={wide ? "0 30 720 236" : "0 56 400 270"} role="img" class={wide ? "timeline-wide" : "timeline-narrow"}
      aria-label="Events as dots along five country lanes; the date from this line lands on 1952 in the United States lane.">
      {(wide ? [155.85, 190.32, 362.67, 445.4] : [38.64, 60.4, 169.22, 221.46]).map(band =>
        <rect class="tl-band" x={band} y={wide ? 60 : 92} width={wide ? 24.82 : 15.67} height={wide ? 180 : 210} rx="3" />)}
      {lanes.map(({ name, key }, i) => {
        const y = top + i * step;
        return <>
          <line class="tl-lane" x1={left} x2={right} y1={y} y2={y} />
          <circle class={"a-" + key} cx={wide ? 12 : 20} cy={wide ? y - .5 : y - 15} r="3.5" />
          <text class="tl-lab" x={wide ? 21 : 28} y={wide ? y + 3.8 : y - 11}>{name}</text>
        </>;
      })}
      {lanes.map(lane => <path class={"tl-dots s-" + lane.key} stroke-width={dot} d={wide ? lane.wide : lane.narrow} />)}
      <line class="tl-axis" x1={left} x2={right} y1={axis} y2={axis} />
      {Array.from({ length: 18 }, (_, i) => 1940 + i * 5).map(year =>
        <line class="tl-tick" x1={x(year)} x2={x(year)} y1={axis} y2={axis + (year % 10 ? 3 : 6)} />)}
      {Array.from({ length: wide ? 9 : 5 }, (_, i) => 1940 + i * (wide ? 10 : 20)).map(year =>
        <text class="tl-yr" x={x(year)} y={axis + (wide ? 19 : 18)} text-anchor="middle">{year}</text>)}
      <g class="tl-call">
        <line class="tl-guide" x1={landed} x2={landed} y1={wide ? 52 : 74} y2={axis} />
        <text class="tl-c1" x={landed + 9} y={wide ? 48 : 70}>12 March 1952</text>
        <text class="tl-c2" x={landed + (wide ? 108 : 112)} y={wide ? 48 : 70}>{wide ? lineId : "l07"}</text>
      </g>
      <circle class="tl-ripple" cx={landed} cy={us} r={radius} />
      <circle class="tl-hot tl-drop" cx={landed} cy={us} r={radius} />
    </svg>
  );
}

const paper = raw(`<svg width="0" height="0" class="art-defs" aria-hidden="true" focusable="false"><defs><filter id="sa-grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.05" numOctaves="2" seed="7" stitchTiles="stitch" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .7 -.25" result="grainAlpha"/><feFlood flood-color="var(--grain-ink)" result="grainColour"/><feComposite in="grainColour" in2="grainAlpha" operator="in"/></filter><filter id="sa-rough" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="2.4" numOctaves="1" seed="3" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="1.1" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="11" result="t2"/><feColorMatrix in="t2" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.4 1.95" result="m"/><feComposite in="d" in2="m" operator="in"/></filter><radialGradient id="sa-vig" cx="48%" cy="44%" r="72%"><stop offset="58%" stop-color="var(--paper-vignette)" stop-opacity="0"/><stop offset="100%" stop-color="var(--paper-vignette)" stop-opacity="0.24"/></radialGradient></defs></svg>`);

function Scan() {
  return (
    <svg class="scan" viewBox="0 0 720 250" role="img" aria-label={"Scanned page, line 7: " + reading}>
      <rect class="pp" width="720" height="250" />
      <rect width="720" height="250" filter="url(#sa-grain)" opacity="0.5" />
      <rect width="720" height="250" fill="url(#sa-vig)" />
      <line class="fold" x1="0" x2="720" y1="124" y2="123" stroke-width="1.2" />
      <line class="fold-light" x1="0" x2="720" y1="125.4" y2="124.4" />
      <g transform="rotate(-0.35 360 125)">
        <g class="file-mark" transform="rotate(-1.2 110 34)">
          <rect x="28" y="18" width="188" height="26" rx="2" stroke-width="1.6" />
          <text x="122" y="36" font-size="13" text-anchor="middle" letter-spacing="1.5">FILE 0193 · PAGE 12</text>
        </g>
        <rect class="hl-d" x="423" y="76" width="177.6" height="27" rx="2" />
        <g class="pk" filter="url(#sa-rough)" font-size="22">
          <text x="30" y="96">At approximately 14.30 hrs on 12 March 1952 the</text>
          <text x="30" y="154">object was seen over the control tower by the</text>
          <text x="30" y="212">pilot and the navigator.</text>
        </g>
        {[[360, 531.6, 162], [30, 96, 220], [214.8, 333.6, 220]].map(([from, to, y], i) =>
          <line class="ul-e" x1={from} x2={to} y1={y} y2={y} pathLength="1" style={"--i:" + i} />)}
        <path class="l-brk" d="M668 74h6v152h-6" />
        <rect class="l-tag" x="682" y="141" width="28" height="17" rx="3" />
        <text class="l-tagt" x="696" y="153.4" text-anchor="middle">l07</text>
      </g>
      <g class="lift">
        <rect class="l-tag" x="420" y="77" width="183.6" height="25" rx="5" />
        <text class="lift-t" x="511.8" y="94" text-anchor="middle">12 March 1952</text>
      </g>
    </svg>
  );
}

function Reading({ letter, by }: { letter: "A" | "B"; by: string }) {
  return (
    <div class={"rd rd-" + letter.toLowerCase()}>
      <p class="who"><span class="ab">{letter}</span>{by}</p>
      <p class="rt">{reading}</p>
    </div>
  );
}

// Links from this line first, then to the other archives, then inside them: the order they are drawn in.
const links = [
  ["us", "us", "M150 228Q160 170 194 132", lineId],
  ["us", "us", "M206 132Q240 170 250 228", lineId],
  ["us", "us", "M158 240Q200 258 242 240", lineId],
  ["x", "dk", "M74 113Q132 92 188 110", "dk-0412-p003-l15"],
  ["x", "es", "M212 110Q268 92 326 113", "es-0077-p002-l09"],
  ["f", "dk", "M62 228Q50 176 64 130", "dk-0412-p003-l12"],
  ["f", "es", "M338 228Q350 176 334 130", "es-0077-p002-l10"],
];

function Person({ x, kind, i }: { x: number; kind: "us" | "x"; i: number }) {
  return <g class={"nd nd-" + kind} style={"--i:" + i}><circle class="cx-node" cx={x} cy="236" r="6.5" /><circle class="cx-dot" cx={x} cy="236" r="1.6" /></g>;
}

function Connections() {
  return <>
    <svg class="map" viewBox="0 0 400 312" role="img" aria-label="Control tower, pilot and navigator from this line become nodes, linked to a control tower in a Danish file and one in a Spanish file. Each link is labelled with the line it was read from.">
      <text class="cx-arch a-dk" x="12" y="20">DK · FORSVARET</text>
      <text class="cx-arch a-uk" x="200" y="20" text-anchor="middle">US · BLUE BOOK</text>
      <text class="cx-arch a-es" x="388" y="20" text-anchor="end">ES · DEFENSA</text>
      <line class="cx-sep cx-col" x1="133" x2="133" y1="32" y2="282" />
      <line class="cx-sep cx-col" x1="267" x2="267" y1="32" y2="282" />
      {links.map(([group, archive, d, id], i) => (
        <g class={"lk lk-" + group} style={"--i:" + i}>
          <path id={"map-link-" + i} class={"cx-link s-" + archive} d={d} pathLength="1" />
          <text class="cx-lid" dy={i === 6 ? 11 : -4}><textPath href={"#map-link-" + i} startOffset="50%" text-anchor="middle">{id}</textPath></text>
        </g>
      ))}
      <circle class="cx-halo" cx="200" cy="117" r="25" />
      <g class="nd nd-us" style="--i:0"><path class="cx-hot" d="M200 131.5L191.6 117.1A9.75 9.75 0 1 1 208.4 117.1Z" /><circle class="cx-dot" cx="200" cy="112.6" r="3.15" /></g>
      <Person x={150} kind="us" i={1} />
      <Person x={250} kind="us" i={2} />
      <g class="nd nd-x" style="--i:0"><path class="cx-node" d="M66 127L60.4 117.4A6.5 6.5 0 1 1 71.6 117.4Z" /><circle class="cx-dot" cx="66" cy="114.4" r="2.1" /></g>
      <g class="nd nd-x" style="--i:1"><path class="cx-node" d="M334 127L328.4 117.4A6.5 6.5 0 1 1 339.6 117.4Z" /><circle class="cx-dot" cx="334" cy="114.4" r="2.1" /></g>
      <Person x={62} kind="x" i={2} />
      <Person x={338} kind="x" i={3} />
      <g class="nl-us" text-anchor="middle">
        <text class="cx-lab cx-big" x="200" y="80">control tower</text>
        <text class="cx-lab" x="150" y="262">pilot</text>
        <text class="cx-lab" x="250" y="262">navigator</text>
      </g>
      <g class="nl-x" text-anchor="middle">
        <text class="cx-lab" x="66" y="78">kontroltårnet</text><text class="cx-sub" x="66" y="92">Karup</text>
        <text class="cx-lab" x="334" y="78">torre de control</text><text class="cx-sub" x="334" y="92">Talavera</text>
        <text class="cx-lab" x="62" y="262">radar operator</text>
        <text class="cx-lab" x="338" y="262">piloto</text>
      </g>
      <text class="cx-cap nl-cap" x="200" y="300" text-anchor="middle">three archives, linked through the lines they were read from</text>
    </svg>
    <div class="map-key" aria-hidden="true">
      <span><svg viewBox="0 0 16 16"><circle class="cx-node" cx="8" cy="8" r="5.5" /><circle class="cx-dot" cx="8" cy="8" r="1.4" /></svg>person</span>
      <span><svg viewBox="0 0 16 16"><path class="cx-node" d="M8 15L3.3 7A5.4 5.4 0 1 1 12.7 7Z" /><circle class="cx-dot" cx="8" cy="5.2" r="1.7" /></svg>place</span>
      {["dk", "us", "es"].map(archive =>
        <span><svg viewBox="0 0 22 16"><path class={"cx-link s-" + archive} d="M2 8h18" /></svg>{archive.toUpperCase()} line</span>)}
    </div>
  </>;
}

function Glass() {
  return <svg class="mag" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M12.6 12.6l4.4 4.4" /></svg>;
}

function Hit({ i, lang, id, children }: { i: number; lang: string; id: string; children?: Child }) {
  return (
    <li class="hit" style={"--i:" + i}>
      <div class="hrow"><span class="lang">{lang}</span><span class="hid">{id}</span>{i === 0 && <span class="here">this page</span>}</div>
      {children}
    </li>
  );
}

function Search() {
  return (
    <div class="srch">
      <div class="sfield" role="img" aria-label="Search box: control tower">
        <Glass /><span class="q">control tower</span><span class="caret" /><span class="smeta">all languages</span>
      </div>
      <p class="sres">3 lines · original first, English under it</p>
      <ol>
        <Hit i={0} lang="EN" id={lineId}>
          <p class="o">At approximately 14.30 hrs on 12 March 1952 the object was seen over the <mark>control tower</mark> by the pilot and the navigator.</p>
          <p class="e">English · the original</p>
        </Hit>
        <Hit i={1} lang="DA" id="dk-0412-p003-l15">
          <p class="o" lang="da">…genstanden blev set over <mark>kontroltårnet</mark> på Flyvestation Karup…</p>
          <p class="e">…the object was seen over the <mark>control tower</mark> at Karup air base…</p>
        </Hit>
        <Hit i={2} lang="ES" id="es-0077-p002-l09">
          <p class="o" lang="es">…sobrevoló la <mark>torre de control</mark> de la base de Talavera…</p>
          <p class="e">…flew over the <mark>control tower</mark> of Talavera air base…</p>
        </Hit>
      </ol>
    </div>
  );
}

function Back({ i, text, children }: { i: number; text: string; children?: Child }) {
  return (
    <li style={"--i:" + i}>
      <svg viewBox="0 0 28 16" aria-hidden="true">{children}</svg><span>{text}</span>
      <svg class="back" viewBox="0 0 34 14" aria-hidden="true"><path d="M32 7H4M9 2L3 7l6 5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
      <code>l07</code>
    </li>
  );
}

function LineId() {
  const parts = [["bb", "Project Blue Book"], ["0193", "document"], ["p012", "page 12"], ["l07", "line 7"]];
  return (
    <div class="idbox">
      <p class="id-k">The line it was read from</p>
      <p class="id-big">{parts.map(([part], i) => <>{i > 0 && <i>-</i>}<span class="ip" style={"--i:" + i}>{part}</span></>)}</p>
      <ul class="id-parts">{parts.map(([part, meaning], i) => <li style={"--i:" + i}><b>{part}</b>{meaning}</li>)}</ul>
      <ul class="backs">
        <Back i={0} text="Timeline dot, 12 March 1952"><path class="tl-axis" d="M1 12h26" fill="none" /><circle class="tl-hot" cx="10" cy="7" r="3.4" /><circle class="i-dot" cx="18" cy="8" r="2" /><circle class="i-dot" cx="22" cy="6" r="2" /></Back>
        <Back i={1} text="Map links: tower, pilot, navigator"><path class="cx-link s-us" d="M5 11L14 5L23 11" /><circle class="cx-node" cx="5" cy="11" r="3" /><circle class="cx-hot" cx="14" cy="5" r="3" /><circle class="cx-node" cx="23" cy="11" r="3" /></Back>
        <Back i={2} text="Search hit for “control tower”"><rect class="sr-field" x="1" y="2" width="26" height="12" rx="4" /><circle class="sr-ico" cx="7" cy="8" r="2.6" /><path class="sr-ico" d="M9 10l1.8 1.8" /></Back>
      </ul>
    </div>
  );
}

function Stop({ n, id, title, label, text, children }: { n: number; id: string; title: string; label: string; text: string; children?: Child }) {
  return (
    <div class={"stop s" + n} id={id}>
      <span class="knot" aria-hidden="true" />
      <article class="tool-panel">
        <div class="sfig">{children}</div>
        <div class="tool-text">
          <p class="stop-n">{n} / 5</p>
          <h3>{title}</h3><span class="stage-label">{label}</span>
          <p>{text}</p>
        </div>
      </article>
    </div>
  );
}

// Roadmap's first stop and Home's labelled illustration share the same scan and readings.
export function ReadingExample() {
  return <>
    {paper}<Scan />
    <div class="readings">
      <Reading letter="A" by="First reading · one agent" />
      <Reading letter="B" by="Second reading · another agent, on its own" />
      <div class="verdict">
        <span class="agree"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>A and B agree, word for word</span>
        <span class="settled">Settled</span>
      </div>
    </div>
  </>;
}

export function Thread() {
  const later = "Later · needs funding";
  return (
    <section class="thread-sec" aria-labelledby="thread-title">
      <h2 id="thread-title">What every page builds toward</h2>
      <p class="lede">Follow one line from one page. It is read twice and settled; then its date goes on the Timeline, its names go on the Map, and every word goes into the search engine.</p>
      <div class="stops">
        <svg class="thread-svg" aria-hidden="true" focusable="false">
          <path class="th-main" />
          <circle class="th-start" r="3.5" /><circle class="th-tip" r="2.6" />
        </svg>
        <div class="rider" aria-hidden="true">
          <span class="rc"><span class="chip chip-date">12 March 1952</span></span>
          <span class="rc"><span class="chip">control tower</span><span class="chip">pilot</span><span class="chip">navigator</span></span>
          <span class="rc"><span class="chip chip-q"><Glass />control tower</span></span>
          <span class="rc"><span class="chip chip-id">{lineId}</span></span>
        </div>
        <Stop n={1} id="vp-reading" title="Second readings, settling and English" label="Now · English next"
          text="Agents read, a third agent and then people settle what two readings disagree on, and translation starts from the settled text.">
          <ReadingExample />
        </Stop>
        <Stop n={2} id="vp-timeline" title="The Timeline" label={later} text="Every dated event on one line, each linked to its page.">
          <Timeline wide={true} /><Timeline wide={false} />
        </Stop>
        <Stop n={3} id="vp-map" title="The Map of connections" label={later} text="People, places, organisations and cases, linked across archives.">
          <Connections />
        </Stop>
        <Stop n={4} id="vp-search" title="The full search engine" label={later} text="Every word of every file, in the original and in English.">
          <Search />
        </Stop>
        <Stop n={5} id="vp-line" title="End of the line" label={lineId} text="Every link points back to the line it was read from.">
          <LineId />
        </Stop>
      </div>
      <p class="note">These are illustrations of future tools.</p>
    </section>
  );
}
