import { Logo } from "../design/logo";
import { Stamp } from "../design/stamps";
import type { Theme } from "../design/shell";
import { boards } from "../rankings/board";
import { ordinal } from "../rankings/page";
import { number, profileLinks, profileName, type CardValues } from "./card";
import { bestPlace, placeWords } from "./reads";

type ImageCss = { tokens: string; card: string };

// Resolve values rather than shipping token declarations: no token name enters an image.
function imageStyle(css: ImageCss, theme: Theme): string {
  const tokens = new Map<string, string>();
  for (const [, selector, block] of css.tokens.matchAll(/(:root(?:\[data-theme="dark"\])?)\s*\{([^{}]*)\}/g)) {
    if (selector.includes("dark") && theme !== "dark") continue;
    for (const [, name, value] of block.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g)) tokens.set(name, value.trim());
  }
  function resolve(value: string, trail: string[] = []): string {
    return value.replace(/var\((--[\w-]+)\)/g, (_, name: string) => {
      const token = tokens.get(name);
      if (token === undefined || trail.includes(name)) throw new Error("Image style unavailable");
      return resolve(token, [...trail, name]);
    });
  }
  // Older SVG renderers do not support color-mix(). All these opaque sRGB
  // mixes come from resolved tokens; reduce the innermost pair first.
  function mixes(value: string): string {
    const pair = /color-mix\(in srgb,\s*(#[\da-f]{6})\s+([\d.]+)%,\s*(#[\da-f]{6})\s*\)/gi;
    while (value.includes("color-mix(")) {
      const next = value.replace(pair, (_, left: string, percent: string, right: string) => {
        const weight = Number(percent) / 100;
        return "#" + [1, 3, 5].map(offset => Math.round(parseInt(left.slice(offset, offset + 2), 16) * weight
          + parseInt(right.slice(offset, offset + 2), 16) * (1 - weight)).toString(16).padStart(2, "0")).join("");
      });
      if (next === value) throw new Error("Image style unavailable");
      value = next;
    }
    return value;
  }
  const rules: string[] = [];
  const source = css.card.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const [, rawSelector, body] of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    let selector = rawSelector.trim();
    if (selector.includes("data-theme")) {
      if (theme !== "dark") continue;
      selector = selector.replace(/:root\[data-theme="dark"\]\s*/g, "");
    }
    if (!selector.split(",").every(part => /^\.(cd-|stamp)/.test(part.trim()))) throw new Error("Image style unavailable");
    rules.push(selector + "{" + mixes(resolve(body)) + "}");
  }
  const style = rules.join("");
  if (!style || /--|var\(|url\(|@import/i.test(style)) throw new Error("Image style unavailable");
  return style;
}

// Estimated advance of the semibold sans (or its local fallback) in ems, per character.
function advance(char: string) {
  if (/[ijlI.,:;'|!\s]/.test(char)) return .3;
  if (/[frt\-()]/.test(char)) return .42;
  if (/[mwMW@]/.test(char)) return .95;
  if (/[A-Z]/.test(char)) return .72;
  return (char.codePointAt(0) ?? 0) >= 0x2e80 ? 1 : .6;
}
const measure = (chars: string[]) => chars.reduce((sum, char) => sum + advance(char), 0);
function cut(chars: string[], width: number, size: number) {
  if (measure(chars) * size <= width) return chars.join("");
  const kept = [...chars];
  while (kept.length > 1 && (measure(kept) + .6) * size > width) kept.pop();
  return kept.join("").trimEnd() + "…";
}
// Step down first; at the smallest size wrap once at a space, then truncate with an ellipsis.
function fitted(text: string, width: number, sizes: readonly number[]) {
  const chars = Array.from(text);
  const fit = sizes.find(size => measure(chars) * size <= width);
  if (fit !== undefined) return { size: fit, lines: [text] };
  const size = sizes[sizes.length - 1];
  const breaks = chars.flatMap((char, index) => char === " " && measure(chars.slice(0, index)) * size <= width ? [index] : []);
  const at = breaks.at(-1);
  if (at === undefined) return { size, lines: [cut(chars, width, size)] };
  return { size, lines: [chars.slice(0, at).join(""), cut(chars.slice(at + 1), width, size)] };
}

export function profileSvg(values: CardValues, square: boolean, theme: Theme, css: ImageCss): string {
  const width = square ? 1080 : 1200;
  const height = square ? 1080 : 630;
  const split = square ? 610 : 504;
  const contentWidth = square ? 984 : 408;
  const { person, month, team, badges } = values;
  const name = fitted(profileName(person), contentWidth, [56, 48, 40, 32]);
  const best = bestPlace(month, boards);
  const place = best ? ordinal(best.place) : "";
  const label = placeWords(best, month.season)?.slice(place.length + 1).split(", ");
  const hosts = profileLinks(person.links);
  return (<svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`}
    class="cd-card" role="img" aria-label={"Still Alone profile of @" + person.handle}>
    <style>{imageStyle(css, theme)}</style>
    <rect class="cd-frame" width={width} height={height} />
    <rect class="cd-picture" x={square ? 0 : split} y={square ? split : 0}
      width={square ? width : width - split} height={square ? height - split - 52 : height - 52} />
    <line class="cd-rule" x1={square ? 0 : split} y1={square ? split : 0}
      x2={square ? width : split} y2={square ? split : height - 52} />
    <svg class="cd-logo" x="48" y="30" width="140" height="53"><Logo /></svg>
    <text class="cd-name" x="48" y="165" font-size={name.size}>{name.lines.length === 1 ? name.lines[0]
      : name.lines.map((line, index) => <tspan x="48" y={129 + index * 36}>{line}</tspan>)}</text>
    <text class="cd-handle" x="48" y="207">@{person.handle}</text>
    {team && <text class="cd-team" x="48" y="238" textLength={Array.from("Team " + team.name).length * 20 > contentWidth ? contentWidth : undefined}
      lengthAdjust="spacingAndGlyphs"><tspan class="cd-team-label">Team</tspan><tspan class="cd-team-name" dx="6">{team.name}</tspan></text>}
    {team === null && <text class="cd-note" x="48" y="238">Not available right now</text>}
    {hosts.map((link, index) => <text class="cd-host" x="48" y={267 + index * 18}
      textLength={link.host.length * 13 > contentWidth ? contentWidth : undefined} lengthAdjust="spacingAndGlyphs">{link.host}</text>)}
    <text class="cd-note" x="48" y={hosts.length ? 281 + hosts.length * 18 : 267}>Volunteer since {new Date(person.joined_at * 1000).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</text>
    {best && <>
      <text class="cd-place" x="48" y="407">{place}<tspan class="cd-place-label" dx="12">{label?.slice(0, -1).join(", ")}</tspan></text>
      <text class="cd-season" x="48" y="433">{label?.at(-1)}</text>
      <text class="cd-asof" x="48" y="457">as of {new Date(month.asOf! * 1000).toISOString().slice(11, 16)} UTC · See on Rankings</text>
    </>}
    <text class="cd-points" x="48" y="489">{number(month.boards.overall?.points ?? 0)}<tspan class="cd-note" dx="10">points this month</tspan></text>
    {badges?.earned.slice(0, 6).map((badge, index) => <g transform={`translate(${48 + index * 66} 504)`}>
      <Stamp badge={badge} at={badge.at} prefix={"card-" + index} native />
    </g>)}
    {(badges?.earned.length ?? 0) > 6 && <text class="cd-more" x="446" y="543">+{badges!.earned.length - 6}</text>}
    <text class="cd-empty" x={square ? width / 2 : split + (width - split) / 2}
      y={square ? split + (height - split - 52) / 2 : (height - 52) / 2} text-anchor="middle">No finished work to show yet.</text>
    <rect class="cd-footer" x="0" y={height - 52} width={width} height="52" />
    <line class="cd-rule" x1="0" y1={height - 52} x2={width} y2={height - 52} />
    <text class="cd-address" x="48" y={height - 20}>stillalone.org/@{person.handle}</text>
    <text class="cd-footer-note" x={width - 48} y={height - 20} text-anchor="end">points for accepted work</text>
  </svg>).toString();
}
