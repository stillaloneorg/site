import { parse } from "yaml";
import type { Result } from "../registry/validate";

export type ScienceImage = { sha256: string; caption: string };
export type ScienceFrame = ScienceImage & { role: "marked" | "comparison" };
type Item = { id: string; parent: string; ref: string; date: string; limitations?: string };
export type ScienceItem = Item & (
  { text: string; context: string; image?: ScienceImage } |
  { frames: ScienceFrame[]; known_objects: string[] }
);
export type ScienceParent = {
  ref: string; status: "searched" | "incomplete"; units: number;
  usable?: number | null; total?: number | null; unit: string; domain: string;
};
export type ScienceBatch = {
  batch: string; path: "text" | "signal"; revision: string; settings: Record<string, unknown>;
  question: string; results: string[]; tests: string[];
  source: { credit: string; url: string; rights: string; copy: boolean };
  parents: ScienceParent[]; items: ScienceItem[];
};

function mapping(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

function fields(value: unknown, path: string, allowed: string[]) {
  if (!mapping(value)) throw new Error(`${path || "top level"} must be a mapping`);
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) throw new Error("unknown field " + (path ? path + "." : "") + key);
  }
}

function nonempty(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${field} must be a non-empty string`);
}

function strings(value: unknown, field: string) {
  if (!Array.isArray(value)) throw new Error(`${field} must be an array of strings`);
  for (const entry of value) nonempty(entry, field);
  if (new Set(value).size !== value.length) throw new Error(`${field} must not repeat entries`);
}

function image(value: ScienceImage, field: string, frame: boolean) {
  fields(value, field, frame ? ["sha256", "caption", "role"] : ["sha256", "caption"]);
  if (typeof value.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(value.sha256)) {
    throw new Error(`${field}.sha256 must be 64 lowercase hex characters`);
  }
  nonempty(value.caption, `${field}.caption`);
  if (frame && !["marked", "comparison"].includes((value as ScienceFrame).role)) {
    throw new Error(`${field}.role must be marked or comparison`);
  }
}

export function validateBatch(path: string, text: string | null, projectAccepted: boolean): Result<ScienceBatch> {
  try {
    if (text === null) throw new Error("deleting a science batch is not allowed");
    const match = /^projects\/([a-z0-9-]+)\/([^/]+)\.yaml$/.exec(path);
    if (!match) throw new Error("batch path must be projects/<id>/<batch>.yaml");
    if (!projectAccepted) throw new Error(`project ${match[1]} has not been accepted`);
    const value: ScienceBatch = parse(text);
    fields(value, "", ["batch", "path", "revision", "settings", "question", "results", "tests", "source", "parents", "items"]);
    if (value.batch !== match[2]) throw new Error("batch must match the file name");
    // The name becomes the branch science/<project>/<batch>: a name Git refuses would stop publication (F17).
    if (!/^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/.test(value.batch) || value.batch.length > 100 || value.batch.endsWith(".lock")) {
      throw new Error("batch must be 1 to 100 letters, digits, underscores, hyphens and single inner dots, not ending in .lock");
    }
    if (value.path !== "text" && value.path !== "signal") throw new Error("path must be text or signal");
    nonempty(value.revision, "revision");
    if (!mapping(value.settings)) throw new Error("settings must be a mapping");
    if (value.path === "text" && Object.keys(value.settings).length) throw new Error("text settings must be empty");
    // Reject cycles, non-finite YAML numbers and other values that cannot be preserved as JSON.
    JSON.stringify(value.settings, (_key, entry) => {
      if (typeof entry === "number" && !Number.isFinite(entry)) throw new Error("settings must contain finite JSON values");
      return entry;
    });
    nonempty(value.question, "question");
    strings(value.results, "results");
    if (!value.results.length || value.results.some(result => result === "none_fits" || result === "cannot_tell" || result === "more_evidence")) {
      throw new Error("results must contain classes and must not include none_fits, cannot_tell or more_evidence");
    }
    strings(value.tests, "tests");
    if (value.path === "signal" && !value.tests.length) throw new Error("a signal batch needs at least one test");
    fields(value.source, "source", ["credit", "url", "rights", "copy"]);
    nonempty(value.source.credit, "source.credit");
    nonempty(value.source.rights, "source.rights");
    nonempty(value.source.url, "source.url");
    const url = new URL(value.source.url);
    if (url.protocol !== "https:" || url.username || url.password) throw new Error("source.url must be credential-free HTTPS");
    if (typeof value.source.copy !== "boolean") throw new Error("source.copy must be a boolean");
    if (value.path === "signal" && value.source.copy !== true) throw new Error("a signal batch needs source.copy: true");
    if (!Array.isArray(value.parents)) throw new Error("parents must be an array");
    const parents = new Set<string>();
    for (const parent of value.parents) {
      fields(parent, "parents", ["ref", "status", "units", "usable", "total", "unit", "domain"]);
      nonempty(parent.ref, "parent.ref");
      if (parents.has(parent.ref)) throw new Error("duplicate parent ref");
      parents.add(parent.ref);
      if (parent.status !== "searched" && parent.status !== "incomplete") throw new Error("parent.status must be searched or incomplete");
      if (!Number.isSafeInteger(parent.units) || parent.units < 0) throw new Error("parent.units must be a nonnegative integer");
      for (const field of ["usable", "total"] as const) {
        const count = parent[field];
        if (count !== undefined && count !== null && (!Number.isSafeInteger(count) || count < 0)) {
          throw new Error(`parent.${field} must be a nonnegative integer or null`);
        }
      }
      if (parent.usable != null && parent.total != null && parent.usable > parent.total) throw new Error("parent.usable exceeds total");
      nonempty(parent.unit, "parent.unit");
      nonempty(parent.domain, "parent.domain");
    }
    if (!Array.isArray(value.items) || value.items.length > 1000) throw new Error("items must be an array of at most 1,000 items");
    if (value.path === "signal" && value.items.length > 40) throw new Error("a signal batch holds at most 40 items");
    const ids = new Set<string>();
    const frameHashes = new Set<string>();
    for (const item of value.items) {
      const common = ["id", "parent", "ref", "date", "limitations"];
      fields(item, "items", [...common, ...(value.path === "text" ? ["text", "context", "image"] : ["frames", "known_objects"])]);
      if (typeof item.id !== "string" || !/^[A-Za-z0-9._-]{1,100}$/.test(item.id)) {
        throw new Error("item.id must contain 1 to 100 letters, digits, dots, underscores or hyphens");
      }
      if (ids.has(item.id)) throw new Error("duplicate item id");
      ids.add(item.id);
      if (!parents.has(item.parent)) throw new Error("item.parent must name a parent in this batch");
      nonempty(item.ref, "item.ref");
      nonempty(item.date, "item.date");
      if (item.limitations !== undefined && typeof item.limitations !== "string") throw new Error("item.limitations must be a string");
      if (value.path === "text") {
        const entry = item as Item & { text: string; context: string; image?: ScienceImage };
        nonempty(entry.text, "item.text");
        if (typeof entry.context !== "string") throw new Error("item.context must be a string");
        if (entry.image !== undefined) image(entry.image, "item.image", false);
      } else {
        const entry = item as Item & { frames: ScienceFrame[]; known_objects: string[] };
        if (!Array.isArray(entry.frames) || !entry.frames.length) throw new Error("item.frames must be a nonempty array");
        for (const frame of entry.frames) {
          image(frame, "item.frames", true);
          frameHashes.add(frame.sha256);
        }
        strings(entry.known_objects, "item.known_objects");
      }
    }
    if (frameHashes.size > 298) throw new Error("a signal batch holds at most 298 distinct frames");
    return { ok: true, value };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
