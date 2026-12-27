import { ruleNamed } from "../desk/rules";

type Reader = { owner: string; family: string; model: string };
type Choice = { a: [number, number]; b: [number, number]; answer: "a" | "b" | "text"; text?: string; by?: string; reader?: string };
type AuditPage = { page: string; rule: string; look?: string; raw: { reader: string; bytes: number }[]; choices: Choice[] };
type Flag = { id: string; lines: [number, number]; question?: string; answer?: "a" | "b" | "arbiter" | "text";
  a?: string; b?: string; arbiter?: string; text?: string; by?: string; reader?: string;
  check?: { reader: string; answer: "cannot_tell"; reason: string } };
export type Audit = { format: number; document: string; revision: number; readers: Record<string, Reader>;
  pages: AuditPage[]; settlers: string[]; deciders: string[];
  english?: { translators?: string[]; arbiter?: string; blocks: Flag[] } };
export type Comparison = { page: string; line: number; a: string; b: string; choice: Choice };
const encoder = new TextEncoder(), decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
export const handle = (name: string) => name === "former volunteer" ? name : "@" + name;
export const kept = (flag: Flag) => flag.answer ? flag[flag.answer] ?? "" : flag.arbiter ?? "";

export function readAudit(text: string | undefined, document: string): Audit | null {
  try {
    const audit = JSON.parse(text ?? "null") as Audit;
    if (audit?.format !== 1 || audit.document !== document || audit.revision !== 1 || !audit.readers || Array.isArray(audit.readers)
      || !Array.isArray(audit.pages) || !Array.isArray(audit.settlers) || !Array.isArray(audit.deciders)
      || [...audit.settlers, ...audit.deciders].some(person => typeof person !== "string")) return null;
    if (Object.values(audit.readers).some(reader => typeof reader.owner !== "string"
      || typeof reader.family !== "string" || typeof reader.model !== "string")) return null;
    for (const page of audit.pages) {
      if (!/^p\d{3,}$/.test(page.page) || !Array.isArray(page.raw) || ![2, 3].includes(page.raw.length) || !Array.isArray(page.choices)
        || page.raw.some(raw => !audit.readers[raw.reader] || !Number.isSafeInteger(raw.bytes) || raw.bytes < 0)
        || page.choices.some(choice => !["a", "b", "text"].includes(choice.answer) || (choice.reader === undefined ? typeof choice.by !== "string"
            : choice.by !== undefined || choice.reader !== page.raw[2]?.reader || choice.answer === "text" && !["look-1", "look-2"].includes(page.look ?? ""))
          || choice.answer === "text" && typeof choice.text !== "string"
          || [choice.a, choice.b].some(span => !Array.isArray(span) || span.length !== 2
            || span.some(n => !Number.isSafeInteger(n) || n < 0) || span[0] > span[1]))) return null;
    }
    if (audit.english && (!Array.isArray(audit.english.blocks)
      || audit.english.translators?.some(id => !audit.readers[id])
      || audit.english.arbiter && !audit.readers[audit.english.arbiter]
      || audit.english.blocks.some(block => typeof block.id !== "string" || !Array.isArray(block.lines) || block.lines.length !== 2
        || block.lines.some(line => !Number.isSafeInteger(line) || line < 1) || block.lines[0] > block.lines[1]
        || block.question !== undefined && (typeof block.question !== "string"
          || (block.reader === undefined ? typeof block.by !== "string" : block.by !== undefined || !audit.readers[block.reader])
          || (block.check !== undefined && (!audit.readers[block.check.reader] || block.check.answer !== "cannot_tell"
            || typeof block.check.reason !== "string" || !block.check.reason.length || [...block.check.reason].length > 500))
          || !["a", "b", "arbiter", "text"].includes(block.answer ?? "") || typeof block[block.answer!] !== "string")))) return null;
    return audit;
  } catch { return null; }
}

// Raw bodies may themselves contain page markers. Only the audited byte lengths
// delimit them: bundle writes a marker, exactly that many bytes, then one LF.
export function readingComparisons(audit: Audit, files: Record<string, string>, number: string): Comparison[] | null {
  try {
    const raw = [1, 2].map(side => {
      if (typeof files[number + `.raw-${side}.md`] !== "string") throw new Error();
      return encoder.encode(files[number + `.raw-${side}.md`]);
    });
    const offsets = [0, 0], result: Comparison[] = [];
    for (const page of audit.pages) {
      const texts = raw.map((body, side) => {
        const marker = encoder.encode(`=== ${page.page} ===\n`), start = offsets[side] + marker.length;
        if (!marker.every((value, i) => body[offsets[side] + i] === value)) throw new Error();
        const end = start + page.raw[side].bytes;
        if (body[end] !== 10) throw new Error();
        offsets[side] = end + 1;
        return decoder.decode(body.subarray(start, end));
      });
      const bytes = texts.map(text => encoder.encode(text));
      const { compare, agreedText } = ruleNamed(page.rule);
      const automatic = compare(texts[0], texts[1]).fromB.map(span => ({ span, side: "B" as const }));
      for (const choice of page.choices) {
        const spans = [choice.a, choice.b];
        const readings = bytes.map((body, side) => {
          if (spans[side][1] > body.length) throw new Error();
          return decoder.decode(body.subarray(...spans[side]));
        });
        // Count the final line breaks before this choice, including earlier
        // layout edits and typed multi-line choices. Do not count CRLF twice.
        const preceding = [...automatic, ...page.choices.filter(c => c.a[1] <= choice.a[0] && c !== choice).map(c => ({
          span: { a_start: c.a[0], a_end: c.a[1], b_start: c.b[0], b_end: c.b[1] },
          ...(c.answer === "text" ? { text: c.text! } : { side: c.answer === "a" ? "A" as const : "B" as const }),
        }))].filter(c => c.span.a_end <= choice.a[0]);
        const prefix = decoder.decode(bytes[0].subarray(0, choice.a[0]));
        const before = agreedText(prefix, texts[1], preceding);
        const lead = readings[choice.answer === "b" ? 1 : 0].match(/^[ \t\r\n]*/)?.[0] ?? "";
        const line = 1 + ((before + lead).match(/\r\n|\r|\n/g)?.length ?? 0);
        if (choice.by !== undefined) result.push({ page: page.page, line, a: readings[0], b: readings[1], choice });
      }
    }
    if (raw.some((body, side) => offsets[side] !== body.length)) return null;
    return result;
  } catch { return null; }
}

function Agent({ reader, meta }: { reader: Reader; meta: string }) {
  return <li><span class="av ag" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="5" y="8" width="14" height="11" rx="3" /><path d="M12 4v4M9 13h.01M15 13h.01" /></svg></span><span><b>agent of {handle(reader.owner)}</b>
    <span class="meta">{meta} · {reader.family} family · {reader.model}</span></span></li>;
}

export function RecordDetails({ audit, comparisons, english }: { audit: Audit | null; comparisons: Comparison[] | null; english: boolean }) {
  if (!audit) return <p>— Document record unavailable.</p>;
  const roles = new Map<string, { side: number; pages: string[] }[]>();
  for (const page of audit.pages) page.raw.forEach((raw, side) => {
    const entries = roles.get(raw.reader) ?? [], role = entries.find(entry => entry.side === side);
    if (role) role.pages.push(page.page); else entries.push({ side, pages: [page.page] });
    roles.set(raw.reader, entries);
  });
  const choices = audit.pages.flatMap(page => page.choices).filter(choice => choice.by !== undefined), counts = new Map<string, number>();
  for (const choice of choices) counts.set(choice.by!, (counts.get(choice.by!) ?? 0) + 1);
  const flags = audit.english?.blocks.filter(block => block.question) ?? [];
  return <>
    <div class="rec-contributors"><div><h3>Readers</h3><ul class="rl">{[...roles].flatMap(([id, entries]) => entries.map(entry =>
      <Agent reader={audit.readers[id]} meta={`Reading ${["A", "B", "C"][entry.side]} · ${entry.pages.length} ${entry.pages.length === 1 ? "page" : "pages"} · ${entry.pages.join(", ")}`} />))}</ul></div>
      <div>{english ? <><h3>Language</h3><p>Written in English. No translation.</p></> : <><h3>Translation</h3><ul class="rl">
        {audit.english?.translators?.map(id => <Agent reader={audit.readers[id]} meta="translator" />)}
        {audit.english?.arbiter && <Agent reader={audit.readers[audit.english.arbiter]} meta="arbiter" />}</ul></>}
        <h3>People who settled lines</h3><ul class="rl">{[...counts].map(([person, count]) => <li><span class="av" aria-hidden="true">{person.slice(0, 2).toUpperCase()}</span>
          <span><b>{handle(person)}</b><span class="meta"> · {count} {count === 1 ? "line" : "lines"}</span></span></li>)}</ul>
        {flags.length > 0 && <><h3>Flagged passages</h3><dl class="kv">{flags.map(flag => <><dt><a href={"#" + flag.id.split("/").slice(-2).join("-")}>{flag.id.split("/").slice(-2).join("/")}</a></dt>
          <dd>{flag.question} <span class="muted">Kept “{kept(flag)}”, {flag.reader ? `agent of ${handle(audit.readers[flag.reader].owner)}` : handle(flag.by!)}</span></dd></>)}</dl></>}
      </div></div>
    <div class="rec-settled"><h3>Lines settled by a person</h3>{!choices.length ? <p>No lines needed a person.</p> : comparisons === null ? <p>— Reading comparison unavailable.</p>
      : <div class="stbl-wrap"><table class="stbl"><thead><tr><th>Line</th><th>Reading A</th><th>Reading B</th><th>Decided by</th></tr></thead><tbody>{comparisons.map(row => <tr id={"decision-" + row.page + "-l" + row.line}>
        <td><a class="mono" href={"#" + row.page + "-l" + row.line}>{row.page}/l{row.line}</a></td>
        <td class={"rd" + (row.choice.answer === "a" ? " won" : "")}>{row.a}{row.choice.answer === "a" && <span class="wonk">chosen</span>}</td>
        <td class={"rd" + (row.choice.answer === "b" ? " won" : "")}>{row.b}{row.choice.answer === "b" && <span class="wonk">chosen</span>}</td>
        <td>{handle(row.choice.by!)}{row.choice.answer === "text" && <div class="typed">{row.choice.text}</div>}</td></tr>)}</tbody></table></div>}</div>
  </>;
}
