export type OriginalPage = { page: string; lines: { n: number; text: string }[] };
export type EnglishPage = { page: string; blocks: { first: number; last: number; text: string }[] };

export function parseOriginal(md: string): OriginalPage[] {
  const pages: OriginalPage[] = [];
  let page: OriginalPage | undefined;
  // Drop the file's terminating newline, not a numbered blank line before it.
  const lines = (md.endsWith("\n") ? md.slice(0, -1) : md).split("\n");
  for (const line of lines) {
    const marker = /^=== (p[0-9]+) ===$/.exec(line);
    if (marker) { page = { page: marker[1], lines: [] }; pages.push(page); continue; }
    if (!page) continue;
    const numbered = /^(.*)  <!-- l([0-9]+) -->$/.exec(line);
    const n = numbered ? Number(numbered[2]) : (page.lines.at(-1)?.n ?? 0) + 1;
    page.lines.push({ n, text: numbered ? numbered[1] : line });
  }
  return pages;
}

export function parseEnglish(md: string): EnglishPage[] {
  const pages: EnglishPage[] = [];
  let page: EnglishPage | undefined;
  let block: EnglishPage["blocks"][number] | undefined;
  const text: string[] = [];
  function finish() {
    if (block) {
      while (text.at(-1) === "") text.pop();
      block.text = text.join("\n");
    }
    text.length = 0;
  }
  for (const line of md.split("\n")) {
    const marker = /^=== (p[0-9]+) ===$/.exec(line);
    const range = /^<!-- l([0-9]+)(?:-l([0-9]+))? -->$/.exec(line);
    if (marker) {
      finish(); block = undefined;
      page = { page: marker[1], blocks: [] }; pages.push(page);
    } else if (range && page) {
      finish(); block = { first: Number(range[1]), last: Number(range[2] ?? range[1]), text: "" };
      page.blocks.push(block);
    } else if (block) text.push(line);
  }
  finish();
  return pages;
}
