// look-1: how a close look settles the places where two readings differ. Pure: the archive's verifier replays it from the three raw files.
// The text is the look's. A word is certain only when the look and a reading both have it there without doubt; any other word is marked [?word?].
export type Side = { a: string; b: string };
export type Answer = string | null;
export type Outcome = { answer: "a" | "b" } | { answer: "text"; text: string } | null;
type Atom = { raw: string; key: string; word: boolean; sure: boolean; gap: string };

const fixed = /^\[(illegible|redacted(?:: [^\[\]]*)?|signature|x|mark: [^\[\]]*|image: [^\[\]]*)\]/;
// A word without the punctuation around it; a sign beside a number stays with it (-5, $5, 50%).
const parts = (word: string) => word.match(/\p{N}/u)
  ? word.match(/^((?:[^\p{L}\p{M}\p{N}+−±$£€¥%°#-])*)([\s\S]*?)((?:[^\p{L}\p{M}\p{N}+−±$£€¥%°#-])*)$/u)!
  : word.match(/^([^\p{L}\p{M}\p{N}]*)([\s\S]*?)([^\p{L}\p{M}\p{N}]*)$/u)!;
const key = (word: string) => { const w = word.toLowerCase(); return parts(w)[2] || w; };

export function atoms(text: string): Atom[] {
  const out: Atom[] = [];
  let rest = text.normalize("NFC"), gap = "";
  const add = (raw: string, key: string, word = false, sure = true) => { out.push({ raw, key, word, sure, gap }); gap = ""; };
  while (rest) {
    let m: RegExpMatchArray | null;
    if ((m = rest.match(/^\s+/))) gap = m[0].includes("\n") ? "\n" : " ";
    else if ((m = rest.match(fixed))) add(m[0], m[0]);
    else if ((m = rest.match(/^\[(handwritten|stamp|folio):/))) add(m[0], "[");
    else if ((m = rest.match(/^\[\?([\s\S]*?)\?\]/))) for (const [i, w] of m[1].split(/\s+/).filter(Boolean).entries()) { if (i) gap = " "; add(w, key(w), true, false); }
    else if ((m = rest.match(/^[\]|]/))) add(m[0], m[0]);
    else { m = rest.match(/^\[?[^\s\[\]|]+/) ?? rest.match(/^[\s\S]/)!; const k = key(m[0]); add(m[0], k, /[\p{L}\p{N}]/u.test(k)); }
    rest = rest.slice(m![0].length);
  }
  return out;
}

// Positions of x that stand in y in the same order (longest common subsequence).
function shared(x: Atom[], y: Atom[]): number[] {
  const n = x.length, m = y.length, t = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = x[i].key === y[j].key ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const at = new Array(n).fill(-1);
  for (let i = 0, j = 0; i < n && j < m;) { if (x[i].key === y[j].key) at[i++] = j++; else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++; }
  return at;
}

const doubt = (word: string) => { const m = parts(word); return m[2] ? m[1] + "[?" + m[2] + "?]" + m[3] : word; };
// Openings less closings: a place inside [stamp: …] carries only one of the two.
const depth = (text: string) => atoms(text).reduce((n, x) => n + (x.key === "[" ? 1 : x.key === "]" ? -1 : 0), 0);
const flat = (text: string) => text.normalize("NFC").replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").trim();
const words = (list: Atom[]) => list.filter(x => x.word).map(x => x.key);

// null: the look is malformed or far too long, or carries a label, a mark or a sign that no reading has at that place.
export function merged(side: Side, look: string): string | null {
  if (/(?![\t\n\r])\p{Cc}|[⟦⟧]/u.test(look) || look.length > 4 * Math.max(side.a.length, side.b.length) + 1000) return null;
  const L = atoms(look), A = atoms(side.a), B = atoms(side.b);
  if (L.length * Math.max(A.length, B.length) > 4_000_000) return null; // the table of `shared` must fit in a Worker
  const inA = shared(L, A), inB = shared(L, B);
  let out = "";
  for (const [i, x] of L.entries()) {
    const a = A[inA[i]], b = B[inB[i]];
    if (x.raw.startsWith("[") && x.key !== "[" && !fixed.test(x.raw)) return null;
    if (x.word) out += x.gap + (x.sure && (a?.sure || b?.sure) ? x.raw : doubt(x.raw));
    else if (x.raw === "[illegible]" || x.raw === a?.raw || x.raw === b?.raw || /^[^\p{L}\p{N}\p{S}\[\]|]+$/u.test(x.raw)) out += x.gap + x.raw;
    else return null;
  }
  return out.trim();
}

function count(list: string[]) { const c = new Map<string, number>(); for (const w of list) c.set(w, (c.get(w) ?? 0) + 1); return c; }

// page = the agreed text with ⟦n⟧ at each place. A place stays open (null) when the finished page would repeat or lose words that the readings do not.
export function settle(page: string, sides: Side[], looks: Answer[], full: Side): Outcome[] {
  const text = looks.map((look, i) => look === null ? null : merged(sides[i], look));
  const base = count(words(atoms(page.replace(/⟦\d+⟧/g, " "))));
  const a = count(words(atoms(full.a))), b = count(words(atoms(full.b)));
  const now = new Map(base); const own = text.map(t => count(words(atoms(t ?? ""))));
  for (const c of own) for (const [w, n] of c) now.set(w, (now.get(w) ?? 0) + n);
  const open = text.map(t => t === null);
  // An open place keeps its words for the count of what is lost, not for the count of what is doubled.
  const kept = new Map<string, number>();
  for (const [i, side] of sides.entries()) if (open[i]) {
    const a = count(words(atoms(side.a))), b = count(words(atoms(side.b)));
    for (const w of new Set([...a.keys(), ...b.keys()])) kept.set(w, (kept.get(w) ?? 0) + Math.max(a.get(w) ?? 0, b.get(w) ?? 0));
  }
  for (const [i, side] of sides.entries()) {
    if (open[i]) continue;
    for (const [w, n] of own[i]) if ((now.get(w) ?? 0) > Math.max(a.get(w) ?? 0, b.get(w) ?? 0) && ((a.get(w) ?? 0) + (b.get(w) ?? 0)) > 0) open[i] = true;
    const sa = count(words(atoms(side.a))), sb = count(words(atoms(side.b)));
    for (const w of new Set([...sa.keys(), ...sb.keys()])) {
      const least = Math.min(a.get(w) ?? 0, b.get(w) ?? 0); // both readings have the word that often somewhere on the page
      if ((now.get(w) ?? 0) + (kept.get(w) ?? 0) < least) open[i] = true;
    }
    const mark = (t: string) => (t.match(/\[redacted[\]:]/g) ?? []).length;
    if (Math.min(mark(side.a), mark(side.b)) > mark(text[i]!)) open[i] = true;
    if (![depth(side.a), depth(side.b)].includes(depth(text[i]!))) open[i] = true;
  }
  return text.map((t, i) => open[i] ? null : flat(t!) === flat(sides[i].a) ? { answer: "a" } : flat(t!) === flat(sides[i].b) ? { answer: "b" }
    : t === "" ? null : { answer: "text", text: t! });
}
