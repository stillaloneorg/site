#!/usr/bin/env bash
set -euo pipefail

# On staging behind Cloudflare Access, set CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET.

base=${1:-http://localhost:8787}
base=${base%/}
out=${2:-${TMPDIR:-/tmp}/stillalone-gallery}

if [[ -n ${CF_ACCESS_CLIENT_ID:-} || -n ${CF_ACCESS_CLIENT_SECRET:-} ]] && [[ -z ${CF_ACCESS_CLIENT_ID:-} || -z ${CF_ACCESS_CLIENT_SECRET:-} ]]; then
  echo "CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET must both be set." >&2
  exit 1
fi
if [[ -n ${CF_ACCESS_CLIENT_ID:-} ]]; then
  if ! status=$(printf 'header = "CF-Access-Client-Id: %s"\nheader = "CF-Access-Client-Secret: %s"\n' "${CF_ACCESS_CLIENT_ID:-}" "${CF_ACCESS_CLIENT_SECRET:-}" | curl -K - -fsS -o /dev/null "$base/_gallery" -w '%{http_code}') || [[ $status != 200 ]]; then
    echo "Gallery unavailable at $base/_gallery. Check the base URL and staging environment." >&2
    exit 1
  fi
elif ! status=$(curl -fsS -o /dev/null "$base/_gallery" -w '%{http_code}') || [[ $status != 200 ]]; then
  echo "Gallery unavailable at $base/_gallery. Check the base URL and staging environment." >&2
  exit 1
fi
chrome=${CHROME:-}
if [[ -z $chrome ]]; then
  chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  if [[ ! -x $chrome ]]; then
    chrome=$(command -v google-chrome || command -v chromium || true)
  fi
fi
if [[ -z $chrome ]] || ! command -v "$chrome" >/dev/null; then
  echo "Chrome or Chromium is required. Set CHROME to its executable." >&2
  exit 1
fi

mkdir -p -- "$out"
profile=$(mktemp -d)
"$chrome" --headless=new --use-mock-keychain --password-store=basic --hide-scrollbars --no-first-run --remote-debugging-port=0 \
  --user-data-dir="$profile" about:blank 2>/dev/null &
chrome_pid=$!
cleanup() {
  kill "$chrome_pid" 2>/dev/null || true
  wait "$chrome_pid" 2>/dev/null || true
  rm -rf -- "$profile"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

port=
for ((i=0; i<100; i++)); do
  if [[ -s "$profile/DevToolsActivePort" ]] && IFS= read -r port < "$profile/DevToolsActivePort"; then
    break
  fi
  kill -0 "$chrome_pid" 2>/dev/null || break
  sleep 0.1
done
if [[ ! $port =~ ^[0-9]+$ ]]; then
  echo "Chrome did not publish a DevTools port." >&2
  exit 1
fi

node --input-type=module - "$port" "$base" "$out" <<'NODE'
import { EventEmitter, once } from "node:events";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const [port, base, out] = process.argv.slice(2);
function fail(message) {
  console.error(message);
  process.exit(1);
}
setTimeout(() => fail("Gallery capture timed out."), 120_000).unref();
const response = await fetch(`http://127.0.0.1:${port}/json/list`);
if (!response.ok) fail(`DevTools target list returned HTTP ${response.status}.`);
const page = (await response.json()).find(target => target.type === "page");
if (!page?.webSocketDebuggerUrl) fail("Chrome has no debuggable page.");
const ws = new WebSocket(page.webSocketDebuggerUrl);
const disconnected = () => fail("Chrome disconnected during gallery capture.");
ws.addEventListener("error", () => fail("Chrome DevTools WebSocket failed."));
ws.addEventListener("close", disconnected);
await once(ws, "open");

const messages = new EventEmitter();
ws.addEventListener("message", event => {
  const message = JSON.parse(event.data);
  messages.emit(String(message.id ?? message.method), message);
});
let nextId = 0;
async function send(method, params = {}) {
  const id = ++nextId;
  const reply = once(messages, String(id));
  ws.send(JSON.stringify({ id, method, params }));
  const [{ result, error }] = await reply;
  if (error) fail(`${method}: ${error.message}`);
  return result;
}

await send("Page.enable");
await send("Network.enable");
const id = process.env.CF_ACCESS_CLIENT_ID || "";
const secret = process.env.CF_ACCESS_CLIENT_SECRET || "";
if (id && secret) {
  const originPattern = new URL(base).origin.replace(/[\\*?]/g, "\\$&");
  messages.on("Fetch.requestPaused", async ({ params: { requestId, request } }) => {
    const headers = Object.entries(request.headers).map(([name, value]) => ({ name, value }));
    headers.push({ name: "CF-Access-Client-Id", value: id }, { name: "CF-Access-Client-Secret", value: secret });
    await send("Fetch.continueRequest", { requestId, headers });
  });
  await send("Fetch.enable", { patterns: [{ urlPattern: originPattern + "/*", requestStage: "Request" }] });
}
const paths = [
  ["home", "/"],
  ["take-part", "/take-part"],
  ["gallery", "/_gallery"],
  ["roadmap", "/roadmap"],
  ["support", "/support"],
  ["docs", "/docs"],
  ["about", "/about"],
  ["rankings", "/rankings"],
  ["terms", "/terms"],
  ["status", "/status"],
  ["analytics", "/analytics"],
  ["analytics-work", "/analytics?view=work"],
  ["missing", "/no-such-page"],
];
for (const width of [1440, 1024, 390]) {
  for (const theme of ["light", "dark"]) {
    const metrics = { width, height: 900, deviceScaleFactor: 1, mobile: false };
    for (const [slug, path] of paths) {
      await send("Emulation.setDeviceMetricsOverride", metrics);
      await send("Network.setCookie", { name: "theme", value: theme, url: base });
      const loaded = once(messages, "Page.loadEventFired");
      const url = base + path + (slug === "gallery" ? `?theme=${theme}` : "");
      const { errorText } = await send("Page.navigate", { url });
      if (errorText) fail(`Could not load ${url}: ${errorText}`);
      await loaded;
      const { result, exceptionDetails } = await send("Runtime.evaluate", {
        expression: "document.fonts.ready.then(() => document.documentElement.scrollHeight)",
        awaitPromise: true,
        returnByValue: true,
      });
      if (exceptionDetails || !(result.value > 0)) fail(`Could not measure ${url} at ${width} px.`);
      await send("Emulation.setDeviceMetricsOverride", { ...metrics, height: result.value });
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      const file = join(out, `${slug}-${width}-${theme}.png`);
      writeFileSync(file, data, "base64");
      console.log(file);
    }
  }
}
ws.removeEventListener("close", disconnected);
ws.close();
NODE
