import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const ACCOUNT_ID = "bce2723632624f142068cc982049c38c";
const token = "invented-pool-token";

function sha256(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

function run(dir: string, args: string[], endpoint?: string) {
  const env = { ...process.env, TMPDIR: dir, PATH: dir + ":" + process.env.PATH };
  if (endpoint) {
    env.POOL_CLOUDFLARE_API = endpoint;
    env.POOL_R2_ENDPOINT = endpoint;
  }
  // spawnSync would block this process, so the local server could not answer.
  if (endpoint) {
    return new Promise<{ status: number; stdout: string; stderr: string }>((resolve, reject) => {
      execFile(process.execPath, ["scripts/pool.ts", ...args], { cwd: root, encoding: "utf8", timeout: 15000, env }, (error, stdout, stderr) => {
        const code = (error as NodeJS.ErrnoException | null)?.code;
        if (typeof code === "string") return reject(error);
        resolve({ status: typeof code === "number" ? code : error ? 1 : 0, stdout, stderr });
      });
    });
  }
  const result = spawnSync(process.execPath, ["scripts/pool.ts", ...args], { cwd: root, encoding: "utf8", timeout: 15000, env });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

test("verify prints the set and a changed byte stays off stderr", async (t: TestContext) => {
  const dir = mkdtempSync(join(tmpdir(), "pool-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "cred"), `#!/bin/sh\n[ "$*" = "get stillalone/cloudflare-r2-pool/staging/site" ] || exit 1\nprintf '%s\\n' '${token}'\n`, { mode: 0o755 });
  const record = `{"document":"sample/f1/d001","file":"sample/f1","lines":[],"page":"sample/f1/p001","readings":[],"rule":"layout-2","scan_sha256":null,"scan_use":"none","settled_at":1,"text":"Invented slip"}`;
  const recordHash = sha256(record);
  const revision = `{"files":["sample/f1"],"language":"pt","pages":[{"page":"sample/f1/p001","record":"${recordHash}"}],"project":"sample"}`;
  const digest = sha256(revision);
  const pageKey = `/stillalone-exports-staging/pool/sample/pages/${recordHash}.json`;
  const setKey = `/stillalone-exports-staging/pool/sample/sets/${digest}.json`;
  const objects = new Map([[pageKey, record], [setKey, revision]]);
  let verifies = 0;
  const requests: string[] = [];
  const server = createServer((req, res) => {
    const path = (req.url ?? "").split("?")[0];
    requests.push(`${req.method} ${path}`);
    if (req.method === "GET" && path === `/accounts/${ACCOUNT_ID}/tokens/verify`) {
      verifies++;
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
        success: true, result: { id: "invented-id", status: "active" },
      }));
      return;
    }
    const body = req.method === "GET" || req.method === "HEAD" ? objects.get(path) : undefined;
    if (body === undefined) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(req.method === "HEAD" ? undefined : body);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const ok = await run(dir, ["verify", "staging", "sample", digest], endpoint);
  assert.equal(ok.status, 0, `${ok.stderr}\n${requests.join("\n")}`);
  assert.equal(ok.stdout, `pages=1 digest=${digest} ok\n`);
  assert.equal(ok.stderr.includes(token), false);
  assert.equal(ok.stdout.includes(record), false);
  assert.equal(verifies, 1);

  const mutated = `${record.slice(0, -3)}x"}`;
  objects.set(pageKey, mutated);
  const bad = await run(dir, ["verify", "staging", "sample", digest], endpoint);
  assert.equal(bad.status, 1, bad.stderr);
  assert.equal(bad.stdout, "");
  assert.match(bad.stderr, /record hash differs/);
  assert.equal(bad.stderr.includes(record), false);
  assert.equal(bad.stderr.includes(mutated), false);
  assert.equal(bad.stderr.includes(token), false);

  objects.set(pageKey, "\uFEFF" + record);
  const bom = await run(dir, ["verify", "staging", "sample", digest], endpoint);
  assert.equal(bom.status, 1, bom.stderr);
  assert.equal(bom.stdout, "");
  assert.match(bom.stderr, /record hash differs/);
  assert.equal(bom.stderr.includes(record), false);
  assert.equal(bom.stderr.includes(token), false);
});

test("verify rejects a multiline credential without printing it", async (t: TestContext) => {
  const dir = mkdtempSync(join(tmpdir(), "pool-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "cred"), "#!/bin/sh\nprintf 'invented-first-half\\ninvented-second-half\\n'\n", { mode: 0o755 });
  const result = await run(dir, ["verify", "staging", "sample", "0".repeat(64)], "http://127.0.0.1:9");
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /R2 credential has a control character/);
  assert.equal(result.stderr.includes("invented-first-half"), false);
  assert.equal(result.stderr.includes("invented-second-half"), false);
});

test("bad arguments exit before reading a credential", (t: TestContext) => {
  const dir = mkdtempSync(join(tmpdir(), "pool-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const marker = join(dir, "cred-ran");
  writeFileSync(join(dir, "cred"), '#!/bin/sh\ntouch "$TMPDIR/cred-ran"\nexit 1\n', { mode: 0o755 });
  for (const args of [["nonsense"], ["verify", "staging", "sample", "not-a-digest"]]) {
    const result = run(dir, args);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(existsSync(marker), false);
  }
});
