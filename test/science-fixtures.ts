import type { ScienceBatch } from "../src/science/batch";
import { syncRegistry } from "../src/registry/sync";
import { FakeGitHub, project, registryEnv } from "./registry-github-fake";

export function batch(path: "text" | "signal" = "text", name = "first"): ScienceBatch {
  return { batch: name, path, revision: "sample-1", settings: {}, question: "What explains this observation?",
    results: ["weather", "instrument"], tests: path === "signal" ? ["Compare neighbouring frames"] : [],
    source: { credit: "Sample holder", url: "https://example.org/source", rights: "Public domain", copy: true },
    parents: [{ ref: "parent-1", status: "searched", units: 1, usable: 8, total: 10, unit: "frames", domain: "Sample day" },
      { ref: "empty", status: "incomplete", units: 1, usable: null, total: null, unit: "frames", domain: "Another day" }],
    items: path === "text" ? [{ id: "entry-1", parent: "parent-1", ref: "Remark 1", date: "1800-01-01",
      limitations: "A transcription", text: "Light above the sea", context: "Before dawn" }] : [
      { id: "candidate-1", parent: "parent-1", ref: "Frame 1", date: "2026-01-01", limitations: "Reduced frame",
        frames: [{ sha256: "a".repeat(64), caption: "Marked frame", role: "marked" }], known_objects: ["Sun"] }],
  };
}

export function checking(state = "draft", id = "ships") {
  return JSON.stringify({ ...JSON.parse(project(state, id)), kind: "checking" });
}

export async function intake(value = batch(), id = "ships", state = "draft") {
  const gh = new FakeGitHub();
  gh.commit({ [`${id}/${value.batch}.yaml`]: JSON.stringify(value), [`${id}.yaml`]: checking("draft", id) });
  if (state !== "draft") gh.commit({ [`${id}.yaml`]: checking("approved", id) });
  if (state === "open") gh.commit({ [`${id}.yaml`]: checking("open", id) });
  const bindings = await registryEnv();
  await syncRegistry(bindings, 100, gh.fetch);
  return { gh, bindings };
}

