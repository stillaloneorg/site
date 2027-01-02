import { parse } from "yaml";

export type ProjectFile = {
  id: string;
  kind: "collection" | "checking" | "contest";
  title: string;
  holder: string;
  credit?: string;
  language: string;
  translation: boolean;
  unit: string;
  unit_total?: number | null;
  holder_units?: string;
  famous_cases?: string[];
  state: "draft" | "approved" | "open" | "paused";
  gate: { criteria: string[]; thresholds: Record<string, number | null> };
  test_set: { sha256: string | null; size: number };
  kit?: { sha256: string };
};

type Scan = "shown" | "holder_link" | "none";
type TextUse = "publish" | "held";
export type PageEntry = {
  page: number; sha256?: string; page_sha256?: string; small_sha256?: string; scan?: Scan; text?: TextUse;
  read_sha256?: string; holder_url?: string; holder_sha256?: string;
};
export type PageList = {
  file: string;
  holder_url: string;
  file_sha256: string | null;
  page_count: number;
  scan: Scan;
  text: TextUse;
  pages: PageEntry[];
};
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
export type Context = { repository: string };

function mapping(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

function fields(value: unknown, path: string, allowed: string[]) {
  if (!mapping(value)) throw new Error(`${path || "top level"} must be a mapping`);
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) throw new Error("unknown field " + (path ? path + "." : "") + key);
  }
}

function nonempty(value: unknown) {
  return typeof value === "string" && value.trim().length > 0;
}

function strings(value: unknown) {
  return Array.isArray(value) && value.every(item => typeof item === "string");
}

function fingerprint(value: unknown) {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

function failure(cause: unknown): { ok: false; error: string } {
  return { ok: false, error: cause instanceof Error ? cause.message : String(cause) };
}

const nextState: Record<ProjectFile["state"], ProjectFile["state"]> = {
  draft: "approved", approved: "open", open: "paused", paused: "open",
};

export function validateProject(path: string, text: string | null, previous: ProjectFile | null): Result<ProjectFile> {
  try {
    if (text === null) throw new Error("deleting a project file is not allowed");
    const match = /^projects\/([a-z0-9-]+)\.yaml$/.exec(path);
    if (!match) throw new Error("project path must be projects/<id>.yaml with id matching [a-z0-9-]+");
    const project: ProjectFile = parse(text);
    fields(project, "", ["id", "kind", "title", "holder", "credit", "language", "translation", "unit",
      "unit_total", "holder_units", "famous_cases", "state", "gate", "test_set", "kit"]);
    if (project.id !== match[1]) throw new Error(`id must match the file name: ${match[1]}`);
    if (!["collection", "checking", "contest"].includes(project.kind)) {
      throw new Error("kind must be collection, checking or contest");
    }
    for (const field of ["title", "holder", "language", "unit"] as const) {
      if (!nonempty(project[field])) throw new Error(`${field} must be a non-empty string`);
    }
    if (typeof project.translation !== "boolean") throw new Error("translation must be a boolean");
    if (project.unit_total !== undefined && project.unit_total !== null &&
        (!Number.isInteger(project.unit_total) || project.unit_total < 0)) {
      throw new Error("unit_total must be a nonnegative integer or null");
    }
    if (project.credit !== undefined && !nonempty(project.credit)) throw new Error("credit must be a non-empty string");
    if (project.holder_units !== undefined && typeof project.holder_units !== "string") {
      throw new Error("holder_units must be a string");
    }
    if (project.famous_cases !== undefined && !strings(project.famous_cases)) {
      throw new Error("famous_cases must be an array of strings");
    }
    fields(project.gate, "gate", ["criteria", "thresholds"]);
    if (!strings(project.gate.criteria)) throw new Error("gate.criteria must be an array of strings");
    if (!mapping(project.gate.thresholds)) throw new Error("gate.thresholds must be a mapping");
    for (const [key, value] of Object.entries(project.gate.thresholds)) {
      if (value !== null && !Number.isFinite(value)) throw new Error(`gate.thresholds.${key} must be a finite number or null`);
    }
    fields(project.test_set, "test_set", ["sha256", "size"]);
    const { size, sha256 } = project.test_set;
    if (!Number.isInteger(size) || size < 0) throw new Error("test_set.size must be a nonnegative integer");
    if (size === 0 && sha256 !== null) throw new Error("test_set.sha256 must be null when size is zero");
    if (size > 0 && !fingerprint(sha256)) throw new Error("test_set.sha256 must be 64 lowercase hex characters");
    if (project.kind === "contest") {
      fields(project.kit, "kit", ["sha256"]);
      if (!fingerprint(project.kit?.sha256)) throw new Error("kit.sha256 must be 64 lowercase hex characters");
    } else if (project.kit !== undefined) {
      throw new Error("kit is only allowed for a contest");
    }
    if (typeof project.state !== "string" || !Object.hasOwn(nextState, project.state)) {
      throw new Error("state must be draft, approved, open or paused");
    }
    const allowed = previous ? nextState[previous.state] : "draft";
    if (project.state !== previous?.state && project.state !== allowed) {
      throw new Error(`state transition ${previous?.state ?? "new"} -> ${project.state} is not allowed`);
    }
    return { ok: true, value: project };
  } catch (error) {
    return failure(error);
  }
}

export function effectivePage(list: PageList, entry: PageEntry): { scan: Scan; text: TextUse } {
  return { scan: entry.scan ?? list.scan, text: entry.text ?? list.text };
}

const scans = ["shown", "holder_link", "none"];
const textUses = ["publish", "held"];

export function validatePageList(path: string, text: string | null, previous: PageList | null,
  projectAccepted: boolean, context: Context): Result<PageList> {
  try {
    if (text === null) throw new Error("deleting a page list is not allowed");
    const match = /^projects\/([a-z0-9-]+)\/([^/]+)\.yaml$/.exec(path);
    if (!match) throw new Error("page list path must be projects/<id>/<file>.yaml with id matching [a-z0-9-]+");
    const [, id, file] = match;
    if (!projectAccepted) throw new Error(`project ${id} has not been accepted`);
    const list: PageList = parse(text);
    fields(list, "", ["file", "holder_url", "file_sha256", "page_count", "scan", "text", "pages"]);
    if (list.file !== file) throw new Error(`file must match the file name: ${file}`);
    if (!nonempty(list.holder_url)) throw new Error("holder_url must be a non-empty string");
    if (!/^https?:\/\//.test(list.holder_url)) throw new Error("holder_url must start with http:// or https://");
    if (list.file_sha256 !== null && !fingerprint(list.file_sha256)) {
      throw new Error("file_sha256 must be 64 lowercase hex characters or null");
    }
    if (!Number.isInteger(list.page_count) || list.page_count < 1) throw new Error("page_count must be a positive integer");
    if (!scans.includes(list.scan)) throw new Error("scan must be shown, holder_link or none");
    if (!textUses.includes(list.text)) throw new Error("text must be publish or held");
    const holderLinksOnly = context.repository === "stillaloneorg/index" && id === "br-an";
    if (holderLinksOnly && list.scan !== "holder_link") {
      throw new Error(`default scan ${list.scan} must be holder_link for production br-an`);
    }
    if (!Array.isArray(list.pages)) throw new Error("pages must be an array");
    const seen = new Set<number>();
    for (const [index, entry] of list.pages.entries()) {
      fields(entry, `pages[${index}]`, [
        "page", "sha256", "page_sha256", "small_sha256", "scan", "text", "read_sha256", "holder_url", "holder_sha256",
      ]);
      const { page } = entry;
      if (!Number.isInteger(page)) throw new Error(`pages[${index}].page must be an integer`);
      if (page < 1 || page > list.page_count) throw new Error(`page ${page} is outside 1..${list.page_count}`);
      if (seen.has(page)) throw new Error(`duplicate page ${page}`);
      seen.add(page);
      if (entry.scan !== undefined && !scans.includes(entry.scan)) {
        throw new Error(`page ${page} scan must be shown, holder_link or none`);
      }
      if (entry.text !== undefined && !textUses.includes(entry.text)) {
        throw new Error(`page ${page} text must be publish or held`);
      }
      const { scan } = effectivePage(list, entry);
      if (holderLinksOnly && scan !== "holder_link") {
        throw new Error(`page ${page} scan ${scan} must be holder_link for production br-an`);
      }
      if (scan === "shown") {
        if (!fingerprint(entry.sha256)) throw new Error(`page ${page} sha256 must be 64 lowercase hex characters`);
        if (list.file_sha256 === null) throw new Error(`file_sha256 is required when page ${page} is shown`);
      } else if (entry.sha256 !== undefined) {
        throw new Error(`page ${page} sha256 is only allowed when its scan is shown`);
      }
      for (const field of ["page_sha256", "small_sha256"] as const) {
        if (entry[field] === undefined) continue;
        if (scan !== "shown") throw new Error(`page ${page} ${field} is only allowed when its scan is shown`);
        if (!fingerprint(entry[field])) throw new Error(`page ${page} ${field} must be 64 lowercase hex characters`);
      }
      if ((entry.page_sha256 !== undefined) !== (entry.small_sha256 !== undefined)) {
        throw new Error(`page ${page} needs both page_sha256 and small_sha256`);
      }
      if (entry.read_sha256 !== undefined) {
        if (scan !== "shown") throw new Error(`page ${page} read_sha256 is only allowed when its scan is shown`);
        if (!fingerprint(entry.read_sha256)) throw new Error(`page ${page} read_sha256 must be 64 lowercase hex characters`);
      }
      if (entry.holder_url !== undefined) {
        if (typeof entry.holder_url !== "string" || !entry.holder_url.startsWith("https://")) {
          throw new Error(`page ${page} page holder address must start with https://`);
        }
        let address: URL;
        try {
          address = new URL(entry.holder_url);
        } catch {
          throw new Error(`page ${page} page holder address must be a valid URL`);
        }
        if (address.username || address.password) {
          throw new Error(`page ${page} page holder address must have no user name or password`);
        }
      }
      if (entry.holder_sha256 !== undefined) {
        if (entry.holder_url === undefined) throw new Error(`page ${page} holder_sha256 needs a page holder address`);
        if (!fingerprint(entry.holder_sha256)) throw new Error(`page ${page} holder_sha256 must be 64 lowercase hex characters`);
      }
    }
    for (const { page } of previous?.pages ?? []) {
      if (!seen.has(page)) throw new Error(`removing page ${page} is not allowed`);
    }
    for (let page = 1; page <= list.page_count; page++) {
      if (!seen.has(page)) throw new Error(`missing page ${page}`);
    }
    return { ok: true, value: list };
  } catch (error) {
    return failure(error);
  }
}
