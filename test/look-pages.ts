import type { Answer, Side } from "../src/desk/look-2";

export type LookPage = { page: string; sides: Side[]; looks: Answer[]; full: Side };
export const fill = (page: string, texts: string[]) => page.replace(/⟦(\d+)⟧/g, (_, n) => texts[n - 1]);

/** Invented pages of one to six places: lines moved between places, empty fields, marks, doubt, signs and table cells. */
export function* lookPages(count: number, seed = 1): Generator<LookPage> {
  const random = () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32; };
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];
  const tokens = ["amber", "Amber,", "teal", "lamp", "lamp.", "the", "the", "of", "5", "$5", "-5", "6%", "---", "- - -", "—", "-", "[mark: no answer]", "[redacted]",
    "[redacted: name]", "[illegible]", "[signature]", "[x]", "[?teal?]", "[?old lamp?]", "|", "[stamp: amber]", "[handwritten: the lamp]", "[stamp:", "]", "[", "+", "♦"];
  const words = () => Array.from({ length: Math.floor(random() * 5) }, () => random() < 0.6 ? pick(tokens.slice(0, 9)) : pick(tokens)).join(pick([" ", " ", "\n"]));
  const shuffled = <T>(list: T[]) => list.map(x => [random(), x] as const).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  for (let n = 0; n < count; n++) {
    const places = 1 + Math.floor(random() * 6), a = Array.from({ length: places }, words);
    const b = random() < 0.5 ? shuffled(a) : a.map(text => random() < 0.3 ? text : words());
    const looks = a.map((text, i): Answer => {
      const kind = random();
      if (kind < 0.08) return null;
      if (kind < 0.16) return "";
      if (kind < 0.36) return text;
      if (kind < 0.56) return b[i];
      if (kind < 0.7) return pick(a);
      if (kind < 0.85) return [text, b[i]].map(side => side.split(" ").slice(random() < 0.5 ? 1 : 0).join(" ")).join(" ");
      return words();
    });
    const page = a.map((_, i) => `${random() < 0.5 ? words() : ""}\n⟦${i + 1}⟧`).join("\n");
    yield { page, sides: a.map((text, i) => ({ a: text, b: b[i] })), looks, full: { a: fill(page, a), b: fill(page, b) } };
  }
}
