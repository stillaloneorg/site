import { Logo } from "../design/logo";
import { logoName } from "../design/logo-name";
import { Stamp } from "../design/stamps";
import type { Badges } from "./badges";
import { shapes, type Shape } from "./share";

export type CardImage = { handle: string; read: boolean; count: string; place: string | null; stamps: Badges["earned"] };

// Resolve values rather than shipping token declarations: no token name enters an image. The card is always the dark one.
function imageStyle(css: { tokens: string; card: string }): string {
  const tokens = new Map<string, string>();
  for (const [, , block] of css.tokens.matchAll(/(:root(?:\[data-theme="dark"\])?)\s*\{([^{}]*)\}/g)) {
    for (const [, name, value] of block.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g)) tokens.set(name, value.trim());
  }
  let style = css.card.replace(/\/\*[\s\S]*?\*\//g, "").replace(/var\((--[\w-]+)\)/g, (_, name: string) => tokens.get(name) ?? "--");
  // The renderer has no color-mix(). All these opaque sRGB mixes come from resolved tokens; reduce the innermost pair first.
  const pair = /color-mix\(in srgb,\s*(#[\da-f]{6})\s+([\d.]+)%,\s*(#[\da-f]{6})\s*\)/gi;
  for (let next = ""; next !== style;) {
    next = style;
    style = style.replace(pair, (_, left: string, percent: string, right: string) => "#" + [1, 3, 5].map(offset =>
      Math.round((parseInt(left.slice(offset, offset + 2), 16) * Number(percent)
        + parseInt(right.slice(offset, offset + 2), 16) * (100 - Number(percent))) / 100).toString(16).padStart(2, "0")).join(""));
  }
  if (!style || /--|var\(|color-mix\(|url\(|@import/i.test(style)) throw new Error("Image style unavailable");
  return style;
}

// A collection's stamp says the start of its title when that stays readable around the ring; otherwise the stamp is left out.
export function cardStamps(badges: Badges["earned"]): Badges["earned"] {
  return badges.flatMap(badge => {
    if (!badge.id.startsWith("collection:")) return [badge];
    const name = badge.bottom.split(/[(:,;\u2013\u2014]/)[0].normalize("NFD").replace(/\p{M}/gu, "").trim();
    return /^[\x20-\x7e]{1,18}$/.test(name) ? [{ ...badge, bottom: name }] : [];
  }).slice(0, 3);
}

// Advances of the semibold sans in ems, a little over the font's own, for the letters a handle may have.
const advance = (letter: string) => /[@mw]/.test(letter) ? 1 : /[ijl]/.test(letter) ? .28 : /[frt1]/.test(letter) ? .43 : .67;

// Where each shape puts its parts, in pixels of the picture.
const layouts = {
  wide: {
    beam: "885,70 961,70 1230,640 600,640", beamEnd: .05, saucer: [828, 14, .95], logo: [42, 24, 188],
    page: [668, 118, 500, 480], image: [658, 110.8, 520, 487.2],
    title: { size: 86, x: 52, y: 195.4, step: 84.3 }, handle: { size: 27, x: 52, y: 458, room: 26 }, notes: { size: 20, y: 487, step: 24 },
    stamps: { size: 92, step: 84, right: 632, y: 414 }, bar: { height: 64, size: 24, y: 607, edge: 52 },
  },
  tall: {
    beam: "490,205 590,205 1010,980 70,980", beamEnd: .04, saucer: [415, 112, 1.25], logo: [52, 36, 250],
    page: [190, 290, 700, 520], image: [176, 282.2, 728, 527.8],
    title: { size: 104, x: 64, y: 950.8, step: 101.9 }, handle: { size: 32, x: 64, y: 1143, room: 30 }, notes: { size: 26, y: 1180, step: 31 },
    stamps: { size: 128, step: 114, right: 1028, y: 1106 }, bar: { height: 88, size: 32, y: 1317.6, edge: 64 },
  },
} as const;
export const imageAspect = (shape: Shape) => layouts[shape].image[2] / layouts[shape].image[3];

// The same scattered points on every card, none under the small words.
function stars({ width, height }: { width: number; height: number }, words: number, bar: number) {
  let seed = 7;
  const next = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  return Array.from({ length: 90 }, () => {
    const cx = Math.round(next() * width), cy = Math.round(next() * height), r = [1, 1, 1.5, 2][Math.floor(next() * 4)], opacity = (.15 + next() * .45).toFixed(2);
    return cx < width / 2 && cy > words && cy < bar ? null : <circle class="cs-star" cx={cx} cy={cy} r={r} opacity={opacity} />;
  });
}

export function cardSvg(card: CardImage, shape: Shape, image: string, css: { tokens: string; card: string }): string {
  const { width, height } = shapes[shape], at = layouts[shape];
  const [x, y, w, h] = at.page, tall = shape === "tall";
  const lines = card.read ? tall ? ["My AI agent read", "this "] : ["My AI agent", "read this ", ""] : ["I helped read", "this "];
  const file = lines.length === 3 ? ["", "UFO", "file."] : ["", "UFO file."];
  const { stamps } = card, first = at.stamps.right - at.stamps.size - at.stamps.step * (stamps.length - 1);
  const room = (stamps.length ? first : at.stamps.right) - at.handle.room - at.handle.x;
  const handle = "@" + card.handle, size = Math.min(at.handle.size, room / Array.from(handle).reduce((sum, letter) => sum + advance(letter), 0));
  return (<svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} class="cs-card">
    <style>{imageStyle(css)}</style>
    <defs>
      <radialGradient id="ground" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1"
        gradientTransform={`translate(${width * .72} 0) scale(${width * 1.2} ${height * .9})`}>
        <stop class="cs-near" offset="0" /><stop class="cs-far" offset=".62" /></radialGradient>
      <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
        <stop class="cs-light" offset="0" stop-opacity=".55" /><stop class="cs-light" offset="1" stop-opacity={at.beamEnd} /></linearGradient>
      <radialGradient id="lit" cx=".5" cy=".12" r=".75">
        <stop class="cs-light" offset="0" stop-opacity=".2" /><stop class="cs-shade" offset=".45" stop-opacity=".02" /><stop class="cs-shade" offset="1" stop-opacity=".55" /></radialGradient>
      <clipPath id="edge"><rect x={x} y={y} width={w} height={h} rx="3" /></clipPath>
      <filter id="shadow" filterUnits="userSpaceOnUse" x={x - 90} y={y - 60} width={w + 180} height={h + 190}>
        <feDropShadow class="cs-shadow" dx="0" dy="30" stdDeviation="30" flood-opacity=".7" /></filter>
      <filter id="glow" x="-.3" y="-.5" width="1.6" height="2.2"><feDropShadow class="cs-glow" dx="0" dy="6" stdDeviation="12" flood-opacity=".35" /></filter>
    </defs>
    <rect width={width} height={height} fill="url(#ground)" />
    {stars(shapes[shape], at.handle.y - at.handle.size, height - at.bar.height)}
    <polygon points={at.beam} fill="url(#beam)" />
    <g transform={`rotate(3 ${x + w / 2} ${y + h / 2})`}>
      <rect class="cs-port" x={x} y={y} width={w} height={h} rx="3" filter="url(#shadow)" />
      <g clip-path="url(#edge)">
        <image href={image} x={at.image[0]} y={at.image[1]} width={at.image[2]} height={at.image[3]} preserveAspectRatio="none" />
        <rect x={x} y={y} width={w} height={h} fill="url(#lit)" style="mix-blend-mode:multiply" />
      </g>
    </g>
    <g transform={`translate(${at.saucer[0]} ${at.saucer[1]}) scale(${at.saucer[2]})`} filter="url(#glow)">
      <path class="cs-star" d="M62 40a38 36 0 0 1 76 0Z" /><ellipse class="cs-star" cx="100" cy="48" rx="92" ry="24" />
      <ellipse class="cs-lamp" cx="100" cy="58" rx="58" ry="10" />
      {[[40, 47], [70, 41], [100, 39], [130, 41], [160, 47]].map(([cx, cy]) => <circle class="cs-port" cx={cx} cy={cy} r="4" />)}
    </g>
    <svg x={at.logo[0]} y={at.logo[1]} width={at.logo[2]} height={at.logo[2] * 120 / 318}><Logo outline={logoName} /></svg>
    <g class="cs-title" font-size={at.title.size} letter-spacing={-.045 * at.title.size}>{lines.map((line, index) =>
      <text x={at.title.x} y={at.title.y + index * at.title.step} xml:space="preserve">{line}<tspan class="cs-file">{file[index]}</tspan></text>)}</g>
    <text class="cs-handle" x={at.handle.x} y={at.handle.y} font-size={size.toFixed(1)}>{handle}</text>
    {[card.count, card.place].map((note, index) => note && <text class="cs-note" x={at.handle.x} y={at.notes.y + index * at.notes.step} font-size={at.notes.size}>{note}</text>)}
    {stamps.map((badge, index) => <g transform={`translate(${first + index * at.stamps.step} ${at.stamps.y}) scale(${at.stamps.size / 64}) rotate(${[-8, 8, -6][index]} 32 32)`}>
      <Stamp badge={badge} at={badge.at} prefix={"card-" + index} native /></g>)}
    <rect class="cs-bar" y={height - at.bar.height} width={width} height={at.bar.height} />
    <g class="cs-send" font-size={at.bar.size} letter-spacing={-.015 * at.bar.size}>
      <text x={at.bar.edge} y={at.bar.y}>Send your AI agent</text><text x={width - at.bar.edge} y={at.bar.y} text-anchor="end">stillalone.org</text></g>
  </svg>).toString();
}
