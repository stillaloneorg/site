/// <reference types="vite/client" />

import { expect, it, vi } from "vitest";
import { buildData, refresh } from "../scripts/import-benchmark";
import { Shell } from "../src/design/shell";

const encoder = new TextEncoder();
const styles = import.meta.glob<string>("../public/assets/*/tokens.css", {
  query: "?raw", import: "default", eager: true,
});
const media = /@media\s*\(\s*max-width\s*:[^)]+\)\s*\{\s*:root\s*\{[^{}]*\}\s*\}/g;

function themes(raw: string) {
  const css = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(media, "");
  function declarations(selector: RegExp): Record<string, string> {
    const block = css.match(selector)?.[1];
    if (!block) throw new Error(`Missing theme block for ${selector}`);
    return Object.fromEntries(Array.from(block.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g),
      ([, name, value]) => [name, value.trim()]));
  }
  return {
    light: declarations(/:root\s*\{([^{}]*)\}/),
    dark: declarations(/:root\[data-theme\s*=\s*["']?dark["']?\]\s*\{([^{}]*)\}/),
  };
}

function luminance(hex: string) {
  const rgb = hex.length === 4 ? hex.slice(1).replace(/./g, "$&$&") : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map(i => {
    const channel = parseInt(rgb.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

it("Benchmark colours come from the v2 tokens", async () => {
  const v1 = styles["../public/assets/v1/tokens.css"];
  const v2 = styles["../public/assets/v2/tokens.css"];
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(v1));
  expect(Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join(""))
    .toBe("fa301296685af73d53b662951f0f52629feb4ac814d409327187fce5b68c4edd");
  const gutters = v1.match(media);
  expect(gutters).toHaveLength(2);
  for (const block of gutters!) expect(v2).toContain(block);

  const old = themes(v1);
  const current = themes(v2);
  const marks = ["anthropic", "openai", "google", "xai", "meta"].map(name => `--provider-${name}`);
  const labels = marks.map(mark => `${mark}-text`);
  const other = ["--red-mark", "--heat-lo", "--heat-hi", "--heat-ink", "--heat-ink-2", "--chart-rule"];
  for (const theme of ["light", "dark"] as const) {
    const block = current[theme];
    for (const [name, value] of Object.entries(old[theme])) {
      expect(block[name]?.replace(/\s+/g, ""), `${theme} ${name}`).toBe(value.replace(/\s+/g, ""));
    }
    for (const name of [...marks, ...labels, ...other]) {
      expect(block[name], `${theme} ${name}`).toMatch(/^#(?:[\da-f]{3}|[\da-f]{6})$/i);
    }
    const tokens = { ...current.light, ...block };
    for (const label of labels) {
      for (const background of ["--page", "--surface", "--band"]) {
        const a = luminance(tokens[label]);
        const b = luminance(tokens[background]);
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        expect(ratio, `${theme} ${label} on ${background}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  }
  const html = await Shell({ title: "Benchmark", theme: "light", current: "Benchmark" }).toString();
  expect(html).toContain('href="/assets/v2/tokens.css"');
  expect(html).not.toContain('href="/assets/v1/tokens.css"');
});

const bench = "UAP-Bench v1";
function run(run: number, missing_parts: string[] = []) {
  return { run, combined: 67.9, missing_parts };
}
function row(group: string, model: string, effort: string, per_run: ReturnType<typeof run>[]) {
  return { bench, row: `${group}/${model}/${effort}`, model, effort, runs: per_run.length, per_run };
}
const highA = row("project", "m-a", "high", [run(1), run(2), run(3)]);
const highB = row("project", "m-b", "high", [run(1, ["translation"]), run(2), run(3)]);
const lowA = row("project", "m-a", "low", [run(1)]);
const smoke = row("smoke", "m-a", "high", [run(1)]);
const rows = {
  bench, weights: { reading_real: 41.25, reading_generated: 13.75, faithfulness: 45 },
  zero_cer: 0.12, zero_fail: 0.4, rows: [highB, smoke, lowA, highA],
};
const pairs = {
  bench, basis: "real pages with truth, loose words; run 1 vs run 1",
  pairs: [{ a: highA.row, b: highB.row }, { a: highA.row, b: lowA.row }, { a: smoke.row, b: highB.row }],
};
const status = `# Benchmark run status

Written 2026-12-02 by the benchmark session.

| Model | Effort | Run | Transcribed | Translated | Still empty |
|---|---|---|---|---|---|
| m-a | high | 1 | 42 of 42 | 28 of 28 | 0 |
| m-a | high | 2 | 41 of 42 | 28 of 28 | 0 |
| m-b | high | 1 | 42 of 42 | 28 of 28 | 0 |
| m-b | high | 2 | 42 of 42 | 28 of 28 | 0 |
| m-b | high | 3 | 42 of 42 | 28 of 28 | 0 |
| m-a | low | 1 | 42 of 42 | 28 of 28 | 0 |
`;

function sources() {
  return [
    { name: "rows.json", bytes: encoder.encode(JSON.stringify(rows)) },
    { name: "pairs.json", bytes: encoder.encode(JSON.stringify(pairs)) },
    { name: "status.md", bytes: encoder.encode(status) },
  ];
}

it("Imports reproduce both hashes and failed refreshes preserve the copy", async () => {
  const inputs = sources();
  const data = await buildData(inputs);
  expect(await buildData(inputs)).toBe(data);
  expect(JSON.parse(data).sources).toEqual([
    { name: "rows.json", sha256: "5b93540bcd177163b4a4d3d0a884e582400d8e60899283adcfd21cec8b6b9f17" },
    { name: "pairs.json", sha256: "52d51e362a85bec420b8c01b5acac6e0e7a511011959a3b70d7ae75db335282f" },
    { name: "status.md", sha256: "47af77e2a87ab7dcba8c3ea23069d3e3e07ed26585ee671b8f38554c2eb9dd42" },
  ]);

  const paths = { scoreboard: "/in", status: "/in/status.md", out: "/out/data.json" };
  const files = new Map<string, Uint8Array | string>([[paths.out, "previous copy\n"]]);
  const io = {
    async read(path: string) {
      const value = files.get(path);
      if (value === undefined) throw new Error(`Missing file ${path}`);
      return typeof value === "string" ? encoder.encode(value) : value;
    },
    write: vi.fn(async (path: string, text: string) => { files.set(path, text); }),
    rename: vi.fn(async (from: string, to: string) => {
      const value = files.get(from);
      if (value === undefined) throw new Error(`Missing file ${from}`);
      files.set(to, value);
      files.delete(from);
    }),
  };
  for (const { name, bytes } of inputs) files.set(`/in/${name}`, bytes);
  await refresh(io, paths);
  expect(io.write.mock.calls).toEqual([[`${paths.out}.tmp`, data]]);
  expect(io.rename.mock.calls).toEqual([[`${paths.out}.tmp`, paths.out]]);
  expect(files.get(paths.out)).toBe(data);

  const dangling = { ...pairs, pairs: [...pairs.pairs, { a: smoke.row, b: "project/absent/high" }] };
  const mixed = { ...rows, rows: [highB, { ...smoke, bench: "another bench" }, lowA, highA] };
  const duplicate = { ...rows, rows: [highB, smoke, lowA, { ...highA, per_run: [run(1), run(1), run(3)] }] };
  io.write.mockClear();
  io.rename.mockClear();
  for (const [name, invalid] of [["pairs.json", dangling], ["rows.json", mixed], ["rows.json", duplicate]] as const) {
    for (const input of inputs) files.set(`/in/${input.name}`, input.bytes);
    files.set(`/in/${name}`, encoder.encode(JSON.stringify(invalid)));
    await expect(refresh(io, paths)).rejects.toThrow();
    expect(files.get(paths.out)).toBe(data);
    expect(io.write).not.toHaveBeenCalled();
    expect(io.rename).not.toHaveBeenCalled();
  }
});

it("Smoke rows contribute to no figure", async () => {
  const data = JSON.parse(await buildData(sources()));
  expect(data.rows).toMatchObject([
    { row: highA.row, per_run: [{ run: 1, complete: true }, { run: 2, complete: false }, { run: 3, complete: false }] },
    { row: lowA.row, per_run: [{ run: 1, complete: true }] },
    { row: highB.row, per_run: [{ run: 1, complete: false }, { run: 2, complete: true }, { run: 3, complete: true }] },
  ]);
  expect(data.pairs).toMatchObject([{ a: highA.row, b: highB.row }]);
});
