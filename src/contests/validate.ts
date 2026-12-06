// Public records have closed schemas at every depth. Failure text never quotes input.
type Check<T> = (value: unknown) => value is T;
type Value<C> = C extends Check<infer T> ? T : never;
const string: Check<string> = (v): v is string => typeof v === "string";
const bool: Check<boolean> = (v): v is boolean => typeof v === "boolean";
const number: Check<number> = (v): v is number => typeof v === "number" && Number.isFinite(v);
const count: Check<number> = (v): v is number => number(v) && Number.isSafeInteger(v) && v >= 0;
const positive: Check<number> = (v): v is number => count(v) && v > 0;
const nonnegative: Check<number> = (v): v is number => number(v) && v >= 0;
const match = (pattern: RegExp): Check<string> => (v): v is string => string(v) && pattern.test(v);
const hash = match(/^[a-f0-9]{64}$/), commit = match(/^[a-f0-9]{40}$/), id = match(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const image = match(/^sha256:[a-f0-9]{64}$/);
const metadata: Check<string> = (v): v is string => string(v) && /^[A-Za-z0-9][A-Za-z0-9 ._+()-]{0,119}$/.test(v) &&
  !/(?:^|[^a-z0-9])u\d+(?:$|[^a-z0-9])/i.test(v);
function choices<const T extends readonly string[]>(...values: T): Check<T[number]> {
  return (v): v is T[number] => string(v) && values.includes(v);
}
const nullable = <T>(check: Check<T>): Check<T | null> => (v): v is T | null => v === null || check(v);
const array = <T>(check: Check<T>): Check<T[]> => (v): v is T[] => Array.isArray(v) && v.every(check);
function object<S extends Record<string, Check<unknown>>>(shape: S): Check<{ [K in keyof S]: Value<S[K]> }> {
  return (v): v is { [K in keyof S]: Value<S[K]> } => v !== null && typeof v === "object" && !Array.isArray(v) &&
    Object.keys(v).length === Object.keys(shape).length && Object.entries(shape).every(([key, check]) =>
      Object.hasOwn(v, key) && check((v as Record<string, unknown>)[key]));
}
function dictionary<T>(check: Check<T>): Check<Record<string, T>> {
  return (v): v is Record<string, T> => v !== null && typeof v === "object" && !Array.isArray(v) && Object.values(v).every(check);
}
function requireValid(value: unknown): asserts value { if (!value) throw new Error("contest_invalid"); }
function read<T>(check: Check<T>, value: unknown): T { requireValid(check(value)); return value; }
const equal = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const left = Object.keys(a), right = Object.keys(b);
  return left.length === right.length && left.every(k => Object.hasOwn(b, k) &&
    equal((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
};
const reviewReasons = choices("embedded_data", "obfuscation", "network", "file_access", "processes", "resources", "interface");
const refusedReasons = choices("changed_after_review", "not_approved", "not_frozen", "limit_unavailable", "private_mounted");
// The scorer's codes (scorer/validate.py and sealed/run.py), as tools/public.py lists them.
const invalidReasons = choices("too_large", "not_utf8", "not_json", "duplicate_key", "non_finite", "not_object", "missing_field",
  "unknown_field", "wrong_day", "wrong_type", "empty_frames", "frame_order", "frame_range", "xy_length", "xy_range",
  "exit_code", "no_result", "not_regular");
const limitReasons = choices("memory", "tasks", "result_bytes", "log_bytes", "scratch_bytes", "cpus", "entry_bytes");
const runReason: Check<string> = (v): v is string => refusedReasons(v) || invalidReasons(v) || limitReasons(v) || v === "wall_time";
const limits = object({ cpus: nonnegative, wall_seconds: nonnegative, tasks: count, memory: count,
  scratch_bytes: count, result_bytes: count, log_bytes: count, entry_bytes: count });
const measured = object({ wall_s_max: nullable(nonnegative), cpu_s_max: nullable(nonnegative), memory_peak_max: nullable(count),
  tasks_peak_max: nullable(count), result_bytes_max: nullable(count), log_bytes_max: nullable(count) });
const interval: Check<number[]> = (v): v is number[] => array(number)(v) && v.length === 2 && v[0] <= v[1];
const ratio: Check<string> = (v): v is string => string(v) && /^(0|[1-9]\d*)\/(0|[1-9]\d*)$/.test(v) &&
  v.split("/").every(n => Number.isSafeInteger(Number(n))) && Number(v.split("/")[0]) <= Number(v.split("/")[1]);
const bin: Check<string | Record<string, string>> = (v): v is string | Record<string, string> => ratio(v) || dictionary(ratio)(v);
const officialSchema = object({ status: choices("scored", "refused", "invalid", "timeout", "limit"), reason: nullable(runReason),
  kit: nullable(id), kit_sha256: nullable(hash), scorer_commit: nullable(commit), entry_sha256: nullable(hash),
  review: nullable(object({ model: metadata, model_version: metadata })), image: object({ trusted: image, entry: nullable(image) }),
  set_sha256: nullable(hash), limits: nullable(limits), units: nullable(count), plants: nullable(count), recovered: nullable(count),
  candidates: nullable(count), set_aside: nullable(count), score: nullable(number), bins: nullable(dictionary(bin)),
  bootstrap: nullable(object({ conclusion: choices("replaces", "retains", "no_champion"), interval: nullable(interval) })),
  measured, replay: choices("agreed", "pending", "did_not_agree") });
export type Official = Value<typeof officialSchema>;
const champion = object({ kind: choices("champion"), pr: positive, revision: commit, entry_sha256: hash, round: positive });
const kitIdentity = object({ kind: choices("kit") });
const identity: Check<Value<typeof champion> | Value<typeof kitIdentity>> = (v): v is Value<typeof champion> | Value<typeof kitIdentity> => champion(v) || kitIdentity(v);
const received = object({ pr: positive, revision: commit, received_at: count, author_id: positive, project_entry: bool,
  outcome: choices("admitted", "withdrawn", "not_eligible", "refused", "changed_after_review", "not_reviewed", "no_signoff", "duplicate") });
const roundSchema = object({ schema: choices("round.v1"), project: id, round: positive, registry_commit: commit, kit: id,
  kit_sha256: hash, kit_commit: commit, scorer_commit: commit, close: nullable(match(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/)),
  practice_seed: count, incumbent: identity, phase: choices("announced", "open", "preparing", "empty", "scoring", "scored", "paused"),
  received: array(received), admitted_count: count, results: array(object({ pr: positive, revision: commit, official: officialSchema })),
  incumbent_result: nullable(officialSchema), kit_result: nullable(officialSchema),
  standings: nullable(object({ ranked: array(object({ pr: positive, revision: commit, place: positive, score: number })), champion: identity })),
  earlier: array(commit) });
export type Round = Value<typeof roundSchema>;
const entrySchema = object({ schema: choices("entry.v1"), pr: positive, project_entry: bool,
  revisions: array(object({ revision: commit, entry_sha256: hash,
    review: object({ verdict: choices("approved", "refused"), reason: choices("none", "embedded_data", "obfuscation", "network", "file_access", "processes", "resources", "interface"), model: metadata, model_version: metadata }),
    practice: nullable(object({ status: choices("running", "scored", "refused", "invalid", "timeout", "limit", "waiting"), score: nullable(number), reason: nullable(runReason) })) })) });
export type Entry = Value<typeof entrySchema>;
const source = object({ name: metadata, release: metadata, licence: metadata, url_pattern: match(/^https:\/\/[^\s@]+$/) });
const batchSchema = object({ schema: choices("batch.v1"), program: object({ pr: positive, revision: commit, entry_sha256: hash }),
  source, destination: nullable(id), candidates: count, sent: count, acknowledged: count,
  run: object({ scorer_commit: commit, image }) });
export type Batch = Value<typeof batchSchema>;
export type Kit = { kit: string; bin_labels?: Record<string, string | Record<string, string>>; round_units?: number };
export type Observation = { id: number; pr: number; head: string; base: string; state: "open" | "closed" | "merged";
  closed_at: number | null; project: string | null; kit: string | null; author_id: number; observed_at: number };

function reasonFor(status: string, reason: unknown) {
  if (status === "refused" || status === "waiting") return refusedReasons(reason);
  if (status === "timeout") return reason === "wall_time";
  if (status === "limit") return limitReasons(reason);
  if (status === "invalid") return invalidReasons(reason);
  return reason === null;
}
export function validateEntry(value: unknown, pr: number): Entry {
  const entry = read(entrySchema, value);
  requireValid(entry.pr === pr && new Set(entry.revisions.map(r => r.revision)).size === entry.revisions.length);
  for (const revision of entry.revisions) {
    requireValid(revision.review.verdict === "approved" ? revision.review.reason === "none" : reviewReasons(revision.review.reason));
    if (revision.practice === null) continue;
    requireValid((revision.practice.status === "scored") === (revision.practice.score !== null));
    requireValid(reasonFor(revision.practice.status, revision.practice.reason));
  }
  return entry;
}
export function validateBatch(value: unknown): Batch {
  const batch = read(batchSchema, value);
  requireValid(batch.acknowledged <= batch.sent && batch.sent <= batch.candidates);
  return batch;
}
export function validateRound(value: unknown, project: string, round: number): Round {
  const record = read(roundSchema, value);
  requireValid(record.project === project && record.round === round);
  requireValid(record.phase === "announced" ? round === 1 && record.close === null : record.close !== null && Number.isFinite(Date.parse(record.close)));
  if (record.close !== null) requireValid(Date.parse(record.close) % 1000 === 0 &&
    new Date(record.close).toISOString() === record.close.replace(/(?<=:\d\d)Z$/, ".000Z"));
  requireValid(new Set(record.received.map(r => r.pr)).size === record.received.length && new Set(record.results.map(r => r.pr)).size === record.results.length);
  requireValid(record.admitted_count === record.received.filter(r => r.outcome === "admitted").length);
  if (record.phase === "announced" || record.phase === "open") requireValid(record.received.length === 0 && record.admitted_count === 0);
  if (record.phase !== "scored") {
    requireValid(record.results.length === 0 && record.incumbent_result === null && record.kit_result === null && record.standings === null && record.earlier.length === 0);
  } else requireValid(record.incumbent_result !== null && record.standings !== null && record.results.length === record.admitted_count);
  if (record.phase === "empty") requireValid(record.admitted_count === 0);
  if (["preparing", "scoring", "paused", "scored"].includes(record.phase)) requireValid(record.admitted_count > 0);
  return record;
}
export function validateTransition(next: Round, previous: Round | null, previousCommit: string | null) {
  if (!previous) return;
  const phase = previous.phase;
  const transitions: Record<string, string[]> = { announced: ["open"], open: ["preparing", "empty"], preparing: ["scoring", "paused"],
    scoring: ["scored", "paused"], paused: ["preparing", "scoring"], scored: ["scored"], empty: [] };
  if (equal(next, previous)) return;
  requireValid(transitions[phase].includes(next.phase));
  if (phase === "scored") {
    const correction = new Set(["results", "incumbent_result", "kit_result", "standings", "earlier"]);
    for (const key of Object.keys(previous) as (keyof Round)[]) if (!correction.has(key)) requireValid(equal(previous[key], next[key]));
    requireValid(equal(next.earlier, [...previous.earlier, previousCommit]));
    const oldResults = [...previous.results.map(r => r.official), previous.incumbent_result, previous.kit_result];
    const newResults = [...next.results.map(r => r.official), next.incumbent_result, next.kit_result];
    requireValid(oldResults.every((r, i) => r === null || r.set_sha256 === newResults[i]?.set_sha256));
  } else {
    requireValid(equal(next.earlier, previous.earlier));
    if (phase !== "announced") {
      const mutable = new Set(["phase", "results", "incumbent_result", "kit_result", "standings"]);
      if (phase === "open") { mutable.add("received"); mutable.add("admitted_count"); }
      for (const key of Object.keys(previous) as (keyof Round)[]) if (!mutable.has(key)) requireValid(equal(previous[key], next[key]));
    }
  }
}

function validateOfficial(result: Official, kit: Kit) {
  const scored = result.status === "scored";
  requireValid(reasonFor(result.status, result.reason));
  for (const key of ["units", "plants", "recovered", "candidates", "set_aside", "score", "bins", "bootstrap"] as const) {
    requireValid(scored ? result[key] !== null : result[key] === null);
  }
  if (result.status === "refused") requireValid(result.image.entry === null);
  else requireValid(result.kit !== null && result.kit_sha256 !== null && result.scorer_commit !== null &&
    result.entry_sha256 !== null && result.review !== null && result.set_sha256 !== null && result.limits !== null && result.image.entry !== null);
  if (!scored) return;
  requireValid(result.bootstrap!.conclusion === "no_champion" ? result.bootstrap!.interval === null : result.bootstrap!.interval !== null);
  requireValid(result.recovered! <= result.plants! && (kit.round_units === undefined || result.units === kit.round_units));
  const labels = kit.bin_labels;
  requireValid(labels && equal(Object.keys(result.bins!).sort(), Object.keys(labels).sort()));
  for (const [family, label] of Object.entries(labels!)) {
    const bin = result.bins![family];
    requireValid(typeof label === "string" ? typeof bin === "string" : typeof bin === "object" && bin !== null &&
      equal(Object.keys(bin).sort(), Object.keys(label).sort()));
  }
}

export function validateRelations(round: Round, kit: Kit, incumbentHash: string, entries: Map<number, Entry>,
  observations: Observation[], start: number | null) {
  const frozen = !["announced", "open"].includes(round.phase);
  if (frozen) {
    const close = Date.parse(round.close!) / 1000;
    const groups = new Map<number, Observation[]>();
    for (const observation of observations) {
      const group = groups.get(observation.pr) ?? []; group.push(observation); groups.set(observation.pr, group);
    }
    const expected = new Map<number, { head: Observation; receipt: Observation; withdrawn: boolean }>();
    for (const [pr, group] of groups) {
      const head = group.filter(o => o.observed_at < close).at(-1);
      if (!head || !group.some(o => o.observed_at < close && o.project === round.project && o.kit === round.kit)) continue;
      const receipt = group.find(o => o.head === head.head)!;
      if (start !== null && receipt.observed_at < start) continue;
      const withdrawn = group.some(o => o.state === "closed" && o.closed_at !== null && o.closed_at < close &&
        !group.some(later => later.id > o.id && later.observed_at < close && later.state === "open"));
      expected.set(pr, { head, receipt, withdrawn });
    }
    requireValid(round.received.length === expected.size);
    for (const item of round.received) {
      const observed = expected.get(item.pr);
      requireValid(observed && item.revision === observed.head.head && item.received_at === observed.receipt.observed_at && item.author_id === observed.head.author_id);
      requireValid(observed.withdrawn ? item.outcome === "withdrawn" : item.outcome !== "withdrawn");
      if (!observed.withdrawn) requireValid(observed.head.project !== round.project || observed.head.kit !== round.kit ? item.outcome === "not_eligible" : item.outcome !== "not_eligible");
      const entry = entries.get(item.pr), revision = entry?.revisions.find(r => r.revision === item.revision);
      if (item.outcome === "admitted") requireValid(revision?.review.verdict === "approved" && item.project_entry === entry?.project_entry);
    }
  }
  if (round.phase !== "scored") return;
  const admitted = round.received.filter(r => r.outcome === "admitted");
  for (const result of round.results) {
    const receipt = admitted.find(r => r.pr === result.pr && r.revision === result.revision);
    const revision = entries.get(result.pr)?.revisions.find(r => r.revision === result.revision);
    requireValid(receipt && revision && result.official.entry_sha256 === revision.entry_sha256);
  }
  const all = [...round.results.map(r => r.official), round.incumbent_result!, ...(round.kit_result ? [round.kit_result] : [])];
  for (const result of all) {
    validateOfficial(result, kit);
    requireValid(result.kit === round.kit && result.kit_sha256 === round.kit_sha256 && result.scorer_commit === round.scorer_commit &&
      result.set_sha256 === round.incumbent_result!.set_sha256 && result.replay === "agreed");
  }
  requireValid(round.incumbent_result!.entry_sha256 === (round.incumbent.kind === "kit" ? incumbentHash : round.incumbent.entry_sha256));
  if (round.kit_result) requireValid(round.kit_result.entry_sha256 === incumbentHash);
  requireValid(round.incumbent.kind === "kit" ? round.kit_result === null : round.kit_result !== null);
  const ranked = round.results.filter(r => r.official.status === "scored" && !admitted.find(a => a.pr === r.pr)!.project_entry)
    .sort((a, b) => b.official.score! - a.official.score! || a.pr - b.pr);
  let place = 0;
  const expected = ranked.map((result, i) => {
    if (i === 0 || result.official.score !== ranked[i - 1].official.score) place = i + 1;
    return { pr: result.pr, revision: result.revision, place, score: result.official.score };
  });
  requireValid(equal(round.standings!.ranked, expected));
  const comparator = round.incumbent_result!.status === "scored" ? round.incumbent_result : round.kit_result;
  const winners = comparator?.status === "scored" ? ranked.filter(r => r.official.bootstrap?.conclusion === "replaces") : [];
  winners.sort((a, b) => b.official.score! - a.official.score! ||
    admitted.find(r => r.pr === a.pr)!.received_at - admitted.find(r => r.pr === b.pr)!.received_at || a.pr - b.pr);
  const winner = winners[0];
  const champion = winner ? { kind: "champion", pr: winner.pr, revision: winner.revision, entry_sha256: winner.official.entry_sha256, round: round.round } : round.incumbent;
  requireValid(equal(round.standings!.champion, champion));
}
