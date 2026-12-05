import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { validateBatch } from "../src/science/batch.ts";
import { head, LoaderError, put, r2Target, stagingClient } from "./load-scans.ts";

// Prepared files in --frames are named by SHA-256, without an extension.
async function run() {
  let options;
  try {
    options = parseArgs({ options: {
      env: { type: "string" }, project: { type: "string" }, batch: { type: "string" },
      frames: { type: "string" }, apply: { type: "boolean" },
    } }).values;
  } catch { throw new LoaderError("Invalid arguments for load-science"); }
  if (options.env !== "staging") {
    throw new LoaderError(options.env === "production" ?
      "Science frames are staging only: no production scan token exists before the launch rehearsal." : "--env must be staging");
  }
  if (!options.project || !/^[a-z0-9-]+$/.test(options.project)) throw new LoaderError("--project must match [a-z0-9-]+");
  if (!options.batch || !options.frames) throw new LoaderError("--batch and --frames are required");
  const checked = validateBatch(`projects/${options.project}/${basename(options.batch)}`, readFileSync(options.batch, "utf8"), true);
  if (!checked.ok) throw new LoaderError(checked.error);
  const fingerprints = new Set(checked.value.items.flatMap(item =>
    "frames" in item ? item.frames.map(frame => frame.sha256) : item.image ? [item.image.sha256] : []));
  // Read and verify the entire input before credentials, HEADs or PUTs.
  const frames = [...fingerprints].map(fingerprint => {
    const body = readFileSync(join(options.frames!, fingerprint));
    if (createHash("sha256").update(body).digest("hex") !== fingerprint) {
      throw new LoaderError(`Frame bytes do not match SHA-256: ${fingerprint}`);
    }
    const contentType = body.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ? "image/jpeg" :
      body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? "image/png" : "application/octet-stream";
    return { fingerprint, body, contentType, key: `science/${options.project}/${fingerprint}` };
  });
  console.log(`batch ${options.batch}`);
  for (const frame of frames) console.log(`put ${frame.key} bytes=${frame.body.length}`);
  console.log(`frames=${frames.length} bytes=${frames.reduce((n, frame) => n + frame.body.length, 0)}`);
  if (!options.apply) return;
  const { api, endpoint } = r2Target();
  const client = frames.length ? await stagingClient(api) : null;
  let uploaded = 0, skipped = 0;
  for (const frame of frames) {
    const url = `${endpoint}/stillalone-scans-staging/${frame.key}`;
    const compare = (stored: Awaited<ReturnType<typeof head>>) => {
      if (stored.fingerprint !== frame.fingerprint) throw new LoaderError("The saved frame differs. Nothing was replaced.");
    };
    const stored = await head(client!, url);
    if (stored.exists) { compare(stored); skipped++; continue; }
    const response = await put(client!, url, new Uint8Array(frame.body).buffer, frame.contentType, frame.fingerprint);
    if (response.status === 412) {
      const raced = await head(client!, url);
      if (!raced.exists) throw new LoaderError("Conditional PUT lost a race but no stored frame was found");
      compare(raced); skipped++; continue;
    }
    if (!response.ok) throw new LoaderError(`Frame PUT returned HTTP ${response.status}`);
    uploaded++;
  }
  console.log(`uploaded=${uploaded} skipped=${skipped}`);
}

try { await run(); }
catch (error) {
  console.error(error instanceof LoaderError ? error.message : "Could not complete science frame loading");
  process.exitCode = 1;
}
