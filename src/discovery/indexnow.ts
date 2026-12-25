import { documentAddresses, pageAddresses, type Address } from "./sitemap";
import { siteOrigin } from "./site";

export const indexNowBatchSize = 10_000;
// Engines share what they accept. api.indexnow.org answers 429 to the addresses Workers share with other sites,
// whatever we send, so a batch the first engine does not take goes to the second.
const indexNowEngines = ["https://api.indexnow.org/indexnow", "https://yandex.com/indexnow"];
export type DiscoveryFetch = (input: string, init: RequestInit) => Promise<Response>;
export const validIndexNowKey = (key: string) => /^[0-9a-f]{32}$/.test(key);
const unxml = (text: string) => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

async function* oldAddresses(bucket: R2Bucket, keys: string[], documents: boolean): AsyncGenerator<Address> {
  for (const key of keys) {
    const object = await bucket.get(key);
    if (!object) continue;
    // At most one old shard is retained, independently of the total archive size.
    const text = await object.text();
    const rows = function* () {
      for (const match of text.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
        const address = match[1].match(/<loc>([\s\S]*?)<\/loc>/)?.[1];
        if (address) yield { address: unxml(address), lastmod: match[1].match(/<lastmod>(.*?)<\/lastmod>/)?.[1] ?? "" };
      }
    };
    if (documents) yield* rows();
    else yield* [...rows()].sort((a, b) => a.address < b.address ? -1 : a.address > b.address ? 1 : 0);
  }
}

async function differences(old: AsyncIterable<Address>, fresh: AsyncIterable<Address> | Iterable<Address>, documents: boolean) {
  const a = old[Symbol.asyncIterator]();
  async function* incoming() { yield* fresh; }
  const b = incoming()[Symbol.asyncIterator]();
  let left = await a.next(), right = await b.next();
  const changed: string[] = [];
  // Document ids, rather than encoded URL bytes, determine shard order.
  const order = (row: Address) => documents ? decodeURIComponent(new URL(row.address).pathname) : row.address;
  while (!left.done || !right.done) {
    if (left.done) { changed.push(right.value!.address); right = await b.next(); }
    else if (right.done) { changed.push(left.value.address); left = await a.next(); }
    else if (order(left.value) < order(right.value)) { changed.push(left.value.address); left = await a.next(); }
    else if (order(left.value) > order(right.value)) { changed.push(right.value.address); right = await b.next(); }
    else {
      if (left.value.address !== right.value.address || left.value.lastmod !== right.value.lastmod) changed.push(right.value.address);
      left = await a.next(); right = await b.next();
    }
  }
  return changed;
}

export async function indexNowDifference(db: D1Database, bucket: R2Bucket, S: number, environment: string): Promise<string[] | null> {
  const index = await bucket.get("site/sitemap.xml");
  if (!index) return null;
  const keys: string[] = [];
  for (const match of (await index.text()).matchAll(/<loc>([\s\S]*?)<\/loc>/g)) {
    const address = unxml(match[1]), prefix = siteOrigin(environment) + "/";
    if (!address.startsWith(prefix)) throw new Error("invalid previous sitemap");
    const name = address.slice(prefix.length);
    if (!/^sitemap-(?:pages|documents-[1-9][0-9]*)\.xml$/.test(name)) throw new Error("invalid previous sitemap shard");
    keys.push("site/" + name);
  }
  const documents = keys.filter(key => key !== "site/sitemap-pages.xml")
    .sort((a, b) => Number(a.match(/-(\d+)\.xml$/)![1]) - Number(b.match(/-(\d+)\.xml$/)![1]));
  return [...await differences(oldAddresses(bucket, keys.filter(key => key === "site/sitemap-pages.xml"), false),
    await pageAddresses(db, S, environment), false),
  ...await differences(oldAddresses(bucket, documents, true), documentAddresses(db, S, environment), true)];
}

export async function postIndexNow(addresses: string[], environment: string, key: string, notes: string[],
  send: DiscoveryFetch = fetch, batchSize = indexNowBatchSize) {
  if (environment !== "production" || !validIndexNowKey(key)) return;
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > indexNowBatchSize) throw new Error("invalid IndexNow batch size");
  const origin = siteOrigin(environment), total = Math.ceil(addresses.length / batchSize);
  for (let offset = 0, batch = 1; offset < addresses.length; offset += batchSize, batch++) {
    const init = {
      method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: new URL(origin).host, key, keyLocation: `${origin}/${key}.txt`, urlList: addresses.slice(offset, offset + batchSize) }),
    };
    const failures: string[] = [];
    for (const engine of indexNowEngines) {
      try {
        const response = await send(engine, init);
        if (response.ok) break;
        failures.push(String(response.status));
      } catch { failures.push("fetch"); /* A thrown fetch may contain a URL; never include it in the note. */ }
    }
    if (failures.length === indexNowEngines.length) notes.push(`indexnow batch ${batch} of ${total} failed: ${failures.join(", ")}`);
  }
}
