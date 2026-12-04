import type { Theme } from "../design/shell";
import { ProfileCard, type CardValues } from "./card";

type ImageCss = { tokens: string; profile: string };

// Keep only card and stamp rules, including their responsive containers. Resolve
// values rather than shipping token declarations (some token names are private).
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
  function rules(source: string): string {
    const result: string[] = [];
    let start = 0;
    while (start < source.length) {
      const open = source.indexOf("{", start);
      if (open < 0) break;
      let end = open + 1;
      let depth = 1;
      while (end < source.length && depth) {
        if (source[end] === "{") depth++;
        if (source[end] === "}") depth--;
        end++;
      }
      if (depth) throw new Error("Image style unavailable");
      let selector = source.slice(start, open).trim();
      const body = source.slice(open + 1, end - 1);
      start = end;
      if (selector.startsWith("@")) {
        if (!/^@(container|media)\b/.test(selector)) continue;
        const nested = rules(body);
        if (nested) result.push(selector + "{" + nested + "}");
      } else {
        if (selector.includes("data-theme")) {
          if (theme !== "dark") continue;
          selector = selector.replace(/:root\[data-theme=["\']?dark["\']?\]\s*/g, "");
        }
        const selected = selector.split(",").map(part => part.trim()).filter(part => /^\.(pf-card|pc-|stamp)(?:[\w\s.:[>+~-]|$)/.test(part));
        if (selected.length) result.push(selected.join(",") + "{" + resolve(body) + "}");
      }
    }
    return result.join("");
  }
  const style = rules(css.profile.replace(/\/\*[\s\S]*?\*\//g, ""));
  if (!style || /--|var\(|url\(|@import/i.test(style)) throw new Error("Image style unavailable");
  return style;
}

export function profileSvg(values: CardValues, square: boolean, theme: Theme, css: ImageCss): string {
  const width = square ? 1080 : 1200;
  const height = square ? 1080 : 630;
  const style = imageStyle(css, theme);
  // XHTML lets the download use exactly the page's layout and text wrapping. All
  // stamp paths remain inline SVG, and the only hrefs are local textPath arcs.
  return (<svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={"Still Alone profile of @" + values.person.handle}>
    <foreignObject x="0" y="0" width={width} height={height}>
      <div xmlns="http://www.w3.org/1999/xhtml" style={`width:${width}px;height:${height}px`}>
        <style>{style}</style><ProfileCard values={values} download square={square} />
      </div>
    </foreignObject>
  </svg>).toString();
}
