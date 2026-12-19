import { describe, expect, it } from "vitest";
import { hash, randomId } from "../src/accounts/session";
import { agentByKey } from "../src/agents/keys";
import { compare } from "../src/desk/compare";
import { deleteAccount } from "../src/desk/people";
import { inline, seedSet, type Query, type Store } from "../src/desk/pool";
import { publish } from "../src/desk/publication";
import { recordReading } from "../src/desk/reading";
import { app } from "../src/index";
import { ReportDialog } from "../src/removals/report";
import { eligiblePath } from "../src/tracking/consent";
import { db, fileRow, fooFighter, rows as deskRows, thirdChecked } from "./desk-fixtures";
import { FakeArchive } from "./archive-github-fake";
import { registryEnv } from "./registry-github-fake";
import { translationFixtures } from "./translation-fixtures";
import { origin, signedInPerson, testEnv } from "./helpers/sign-in";

const reference = "br-an/ARX.0.0.184 · d003 · p007";
const sentences = [
  "We publish files as their holders released them, with the holders’ redactions. If you are named in a file or hold rights to material in it, you can ask for its removal.",
  "Send the document or page address and what you want removed. The founder replies within 7 days and checks the privacy or rights issue against the holder’s release before deciding.",
  "When a request is granted, we withdraw the material from this site and the current archive files and mark the change in public. Earlier downloads and clones may persist.",
  "Git history is rewritten only in exceptional cases after legal review.",
  "Email firstcontact@stillalone.org with the subject ‘Removal request’.",
  "Include the address or identifier. You do not need to send us a copy of the material.",
  "For example, " + reference,
  "Replies go only to the requester.",
  `“We received your removal request for ${reference}. The founder will review it.”`,
  `“The founder is reviewing your removal request for ${reference}.”`,
  `“Your request for ${reference} was granted. We will reply when the material has been withdrawn.”`,
  "“The material was withdrawn from the site and the current archive files. Earlier downloads and clones may persist. View the change.”",
];

function text(html: string) {
  return html.replace(/<[^>]*>/g, "").replaceAll("&amp;", "&").replaceAll("&#39;", "'");
}

function rows(html: string, subject: string) {
  for (const [label, value] of [["Email address", "firstcontact@stillalone.org"], ["Subject", subject]]) {
    expect(html).toContain(`<p class="instr-line" tabindex="0" aria-label="${label}">${value}</p>`);
  }
}

async function rule() {
  return app.request(origin + "/removal-requests", undefined, testEnv());
}

// Invented scan and readings, using the same accepted-reading path as the settle-queue fixtures.
async function offeredScan() {
  const env = testEnv(), collection = "paper-kites", file = collection + "/slips";
  const document = file + "/d003", page = file + "/p007";
  const scan = "Invented paper kite scan", sha = await hash(scan);
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES (?, 'collection', 'open', ?, 'sample', 0)`)
    .bind(collection, JSON.stringify({ title: "Paper kite slips", language: "en" })).run();
  await fileRow(file, collection, { cut: 0 });
  await env.SCANS.put("scans/" + page, scan, { customMetadata: { sha256: sha } });
  await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at,
    scan_use, scan_sha256, text_use) VALUES (?, ?, ?, ?, 7, 'not_started', 0, 0, 'shown', ?, 'publish')`)
    .bind(page, collection, document, file, sha).run();
  const readings = ["Pin copper", "Pin silver"];
  let first = 0;
  for (let i = 0; i < 2; i++) {
    const owner = await signedInPerson(env, { handle: "kite_reader_" + i, email: `kite${i}@example.org` });
    const agent = "kite-reader-" + i;
    await fooFighter(agent, owner.person, i ? "gemini" : "grok", "invented-reader");
    const lease = randomId(16), digest = await hash(readings[i]);
    const json = JSON.stringify([{ page, text: readings[i], sha256: digest }]);
    const object = `attempts/${lease}-${await hash(json)}.json`;
    await env.SCANS.put(object, json);
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, ref, agent, person, family, model, collection, document, detail)
      SELECT ?, 'lease', 'submitted', ?, ?, id, owner, family, model, ?, ?, ? FROM agents WHERE id = ?`)
      .bind(99 + i, lease + ":ended", lease, collection, document,
        JSON.stringify({ texts: object, pages: { [page]: digest } }), agent).run();
    const reading = await recordReading(db, { page, agent, attempt: lease + ":" + page, at: 99 + i,
      result: "passed_checks", comparison: i ? { reading: first, items: compare(readings[0], readings[1]).open, rule: "layout-2" } : undefined });
    first = reading.id;
  }
  await thirdChecked(page);
  const reviewer = await signedInPerson(env, { handle: "kite_reviewer", email: "reviewer@example.org" });
  return { env, cookie: reviewer.cookie, page, file, reference: file + " · d003 · p007" };
}

describe("row 27: removal rule and scan reports", () => {
  // mutation: drop "founder" from the rule page's second paragraph.
  it("T1: serves the complete removal rule and replies", async () => {
    const response = await rule();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
    const html = await response.text(), words = text(html);
    for (const sentence of sentences) expect(words).toContain(sentence);
    for (const heading of ["Removal requests", "What happens next", "Received", "Under review", "Granted", "Done"])
      expect(html).toMatch(new RegExp(`<h[1-3][^>]*>${heading}</h[1-3]>`));
    expect(html).toContain('<h2>Write a removal request</h2>');
    expect(html.match(/href="mailto:firstcontact@stillalone.org\?subject=Removal%20request"/g)).toHaveLength(2);
    expect(html).toContain('<a class="btn btn-primary" href="mailto:firstcontact@stillalone.org?subject=Removal%20request">Write a removal request</a>');
    expect(html).toContain('href="/terms">Terms and privacy</a>');
    expect(html).toContain('href="/assets/removals/v3/removals.css"');
    expect(html).toContain('<script defer="" src="/assets/removals/v1/report.js"></script>');
    expect(html).not.toMatch(/aria-current="page"/);
    rows(html, "Removal request");
    for (const omitted of ["History at each address", "Changes made on request", "Mockup"])
      expect(html).not.toContain(omitted);
  });

  // mutation: delete display:none from the .copy-ico rule in removals.css.
  it("T2: keeps copy controls hidden and fallback text selectable without scripts", async () => {
    const html = await (await rule()).text();
    expect(html.match(/<html\b[^>]*>/)?.[0]).not.toMatch(/\bjs-copy\b/);
    const assets = import.meta.glob<string>("../public/assets/removals/v*/*", { query: "?raw", import: "default", eager: true });
    const css = assets["../public/assets/removals/v3/removals.css"];
    expect(css).toContain(".rq-card h2{font-size:16px");
    expect(css).toMatch(/(?:^|\})\s*\.copy-ico\s*\{[^}]*\bdisplay\s*:\s*none\s*[;}]/);
    expect(css).toMatch(/\.js-copy\s+\.copy-ico\s*\{\s*display\s*:\s*grid\s*;?\s*\}/);
    expect(assets["../public/assets/removals/v1/report.js"]).toContain("document.documentElement.classList.add('js-copy')");
    const buttons = html.match(/<button\b[^>]*\bdata-copy(?:="[^"]*")?[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(button).toContain('class="copy-ico"');
      expect(button).not.toMatch(/\shidden(?:[\s=>])/);
      expect(button).toContain('aria-label="Copy"');
    }
    rows(html, "Removal request");
  });

  // mutation: add await c.env.DB.prepare("SELECT 1").first() to the rule handler.
  it("T3: renders signed out without any D1 or R2 read", async () => {
    const env = testEnv();
    const DB = new Proxy(env.DB, { get(target, key) {
      if (key === "prepare") return () => { throw new Error("Unexpected D1 read"); };
      return Reflect.get(target, key);
    } });
    const SCANS = new Proxy(env.SCANS, { get() { return () => { throw new Error("Unexpected R2 call"); }; } });
    const EXPORTS = new Proxy(env.EXPORTS, { get() { return () => { throw new Error("Unexpected R2 call"); }; } });
    const response = await app.request(origin + "/removal-requests", undefined, { ...env, DB, SCANS, EXPORTS });
    expect(response.status).toBe(200);
    const words = text(await response.text());
    for (const sentence of sentences) expect(words).toContain(sentence);
  });

  // mutation: remove "/account" from underneath in consent.tsx.
  it("T4: measures the static rule but excludes the entire account subtree", () => {
    expect(eligiblePath("/removal-requests")).toBe(true);
    for (const path of ["/account", "/account/delete/link/x", "/account/export"])
      expect(eligiblePath(path)).toBe(false);
  });

  // mutation: add fetch("/report") to report.js (color:#000 is covered by design.test.ts's glob).
  it("T5: ships both assets and keeps the copy script small and local", () => {
    const assets = import.meta.glob<string>("../public/assets/removals/v*/*", { query: "?raw", import: "default", eager: true });
    expect(assets["../public/assets/removals/v2/removals.css"]).toBeTypeOf("string");
    const script = assets["../public/assets/removals/v1/report.js"];
    expect(script).toBeTypeOf("string");
    expect(new TextEncoder().encode(script).byteLength).toBeLessThanOrEqual(600);
    expect(script).not.toMatch(/fetch\s*\(|localStorage/);
    // design.test.ts already rejects colour literals in every public/assets/**/*.css file.
  });

  // mutation: drop position:sticky from .r27-actions in removals/v2/removals.css.
  it("T20: pins the dialog's action row at its foot, as drawn (Report A, D-13)", () => {
    const css = import.meta.glob<string>("../public/assets/removals/v2/removals.css", { query: "?raw", import: "default", eager: true })[
      "../public/assets/removals/v2/removals.css"];
    const rule = css.match(/(?:^|\})\s*\.r27-actions\s*\{([^}]*)\}/)?.[1] ?? "";
    // The drawing's .dlg-row inside its 24 px padded scroller; .r27-body is the same scroller here.
    for (const declaration of ["position:sticky", "bottom:-24px", "margin:20px -24px -24px", "padding:12px 24px 24px", "background:var(--surface)"])
      expect(rule.split(";").map(part => part.trim())).toContain(declaration);
    expect(css).toMatch(/\.r27-body\s*\{[^}]*\bpadding\s*:\s*24px[^}]*\boverflow\s*:\s*auto/);
  });

  // mutation: change ReportDialog's mailto subject to Scan%20report.
  it("T6: renders a script-free report popover with email and selectable fallback", async () => {
    const html = await ReportDialog({ id: "scan-report", reference }).toString();
    for (const words of ["Report a scan problem", "Include the address and tell us what is wrong.",
      "Email firstcontact@stillalone.org", "For private material, use", "Cancel", reference]) expect(text(html)).toContain(words);
    expect(html).toContain(`href="mailto:firstcontact@stillalone.org?subject=Scan%20problem&amp;body=${encodeURIComponent(reference)}"`);
    rows(html, "Scan problem");
    expect(html).toContain('href="/removal-requests"');
    expect(html).toContain('popover="auto" id="scan-report" role="dialog" aria-labelledby="scan-report-title"');
    expect(html).toContain('id="scan-report-title"');
    expect(html).toContain('popovertarget="scan-report" popovertargetaction="hide"');
    expect(html).not.toContain("<form");
    const empty = await ReportDialog({ id: "empty-report" }).toString();
    expect(empty).toContain('href="mailto:firstcontact@stillalone.org?subject=Scan%20problem"');
    expect(empty).not.toContain("body=");
  });

  // mutation: concatenate the reference into the mailto body without encodeURIComponent.
  it("T7: escapes the reference in HTML and percent-encodes the mailto body", async () => {
    const unsafe = '<b>&" with spaces';
    const html = await ReportDialog({ id: "escaped-report", reference: unsafe }).toString();
    expect(html).toContain("&lt;b&gt;&amp;&quot; with spaces");
    expect(html).toContain("&amp;body=" + encodeURIComponent(unsafe));
    expect(html).not.toContain("<b>");
  });

  // mutation: drop scan_use === "shown" from the Review report condition.
  it("T8: offers the report dialog only for a shown scan in Review's menu", async () => {
    const fixture = await offeredScan();
    async function review(path = "/review/line?collection=paper-kites", signedIn = true) {
      const response = await app.request(origin + path, signedIn ? { headers: { Cookie: fixture.cookie } } : undefined, fixture.env);
      expect(response.status).toBe(200);
      return response.text();
    }
    const script = '<script defer="" src="/assets/removals/v1/report.js"></script>';
    function copyScript(html: string) {
      const [head, body] = html.split("</head>");
      expect(head).toContain(script);
      expect(body).not.toContain(script);
    }
    function absent(html: string) {
      copyScript(html);
      for (const word of ["Report a problem with this scan", "Report a scan problem", "/assets/removals/v2/removals.css"])
        expect(html).not.toContain(word);
    }
    const shown = await review();
    expect(shown).toContain('<button type="button" popovertarget="scan-report">Report a problem with this scan</button>');
    expect(shown).toContain('id="scan-report" role="dialog"');
    expect(shown.match(/role="dialog" aria-labelledby="scan-report-title"/g)).toHaveLength(1);
    expect(shown).toContain(fixture.reference);
    expect(shown).toContain("&amp;body=" + encodeURIComponent(fixture.reference));
    expect(shown).not.toContain("paper-kites/paper-kites/");
    expect(shown).toContain('href="/assets/removals/v2/removals.css"');
    copyScript(shown);
    expect(await review("/review")).toMatch(/id="help"[^>]*>[\s\S]*?popovertarget="scan-report"/);
    absent(await review("/review/line?collection=paper-kites", false));
    await db.prepare("UPDATE units SET scan_use = 'holder_link', holder_url = 'https://holder.example.org/scan' WHERE id = ?")
      .bind(fixture.page).run();
    const holder = await review();
    expect(text(holder)).toContain("This page's scan is on the holder's site.");
    absent(holder);
    await db.prepare("UPDATE units SET scan_use = 'shown', holder_url = NULL WHERE id = ?").bind(fixture.page).run();
    await fixture.env.SCANS.delete("scans/" + fixture.page);
    const unavailable = await review();
    expect(unavailable).toContain("The scan for this page is unavailable.");
    absent(unavailable);
    await db.prepare("UPDATE projects SET state = 'paused' WHERE id = 'paper-kites'").run();
    absent(await review());
  });

  // mutation: revert "The founder decides" to "Fred decides" in About.
  it("T9: describes the founder's decision while keeping the withdrawal wording", async () => {
    const response = await app.request(origin + "/about", undefined, testEnv());
    expect(response.status).toBe(200);
    const words = text(await response.text());
    expect(words).toContain("The founder decides under a short published rule.");
    expect(words).not.toContain("Fred decides under a short published rule.");
    expect(words).toContain("When he grants a request");
  });

  // mutation: change the removal route registration from GET to ALL.
  it("T10: registers the rule as a fixed GET route outside the parameter audit", () => {
    // Static rule page; no secret link or email from a visitor's session.
    const routes = app.routes.filter(route => route.path === "/removal-requests");
    expect(routes.map(route => route.method)).toEqual(["GET"]);
    expect(routes.every(route => !/[:*]/.test(route.path))).toBe(true);
    // tracking.test.ts audits only registrations containing : or *; no list entry is needed.
  });
});

describe("row 27: deletion inventory and retained withdrawal marks (part 1)", () => {
  async function deletionInventory() {
    const env = testEnv();
    const { person } = await signedInPerson(env, { handle: "paper_owner", email: "paper-owner@example.org" });
    const { person: other } = await signedInPerson(env, { handle: "reed_owner", email: "reed-owner@example.org" });
    const keys = ["sa_" + randomId(32), "sa_" + randomId(32), "sa_" + randomId(32)];
    for (const [n, id] of ["paper-agent-a", "paper-agent-b", "reed-agent"].entries()) {
      await fooFighter(id, n === 2 ? other : person, n === 1 ? "gpt" : "claude", "invented-reader");
      await db.prepare("UPDATE agents SET name = ?, key_hash = ? WHERE id = ?")
        .bind("Invented reader " + n, await hash(keys[n]), id).run();
    }
    for (const [status, agent, owner] of [
      ["waiting", "unclaimed-paper-agent", person],
      ["approved", "paper-agent-a", null],
      ["denied", "paper-agent-b", null],
      ["delivered", "paper-agent-a", null],
      ["waiting", "reed-agent", other],
    ]) {
      await db.prepare(`INSERT INTO pairings (link_hash, claim_hash, agent, name, family, model, effort,
        tool, status, person, created_at, polled_at) VALUES (?, ?, ?, 'Invented reader', 'claude',
        'invented-reader', 'default', 'local', ?, ?, 10, 10)`)
        .bind(await hash("link:" + status + agent), await hash("claim:" + status + agent), agent, status, owner).run();
    }
    for (const [token, owner, email, used] of [
      ["unused", person, "paper-owner@example.org", null],
      ["used", person, "paper-owner@example.org", 20],
      ["other", other, "reed-owner@example.org", null],
    ] as const) {
      await db.prepare(`INSERT INTO deletion_links (token_hash, person, email, created_at, used_at)
        VALUES (?, ?, ?, 10, ?)`).bind(await hash(token), owner, email, used).run();
    }
    for (const owner of [person, other]) {
      await db.prepare(`INSERT INTO account_exports (person, state, requested_at, ready_at, object)
        VALUES (?, 'ready', 10, 20, ?)`).bind(owner, "exports/accounts/invented-" + owner + ".zip").run();
    }
    // Accepted readings give both the deleted and unrelated person nonempty ledger history.
    await db.prepare(`INSERT INTO units (id, collection, document, state, opened_at, changed_at)
      VALUES ('inventory-page', 'paper-test', 'paper-test/slips/d001', 'not_started', 0, 0)`).run();
    const first = await recordReading(db, { page: "inventory-page", agent: "paper-agent-a",
      attempt: "inventory-a", result: "passed_checks", at: 30 });
    await db.prepare("UPDATE agents SET family = 'gpt' WHERE id = 'reed-agent'").run();
    await recordReading(db, { page: "inventory-page", agent: "reed-agent", attempt: "inventory-b",
      result: "passed_checks", comparison: { reading: first.id, items: [] }, at: 31 });
    return { person, other, keys };
  }

  async function unrelated(person: string) {
    return {
      people: await deskRows("SELECT * FROM people WHERE id = ?", person),
      agents: await deskRows("SELECT * FROM agents WHERE owner = ?", person),
      pairings: await deskRows("SELECT * FROM pairings WHERE person = ?", person),
      links: await deskRows("SELECT * FROM deletion_links WHERE person = ?", person),
      exports: await deskRows("SELECT * FROM account_exports WHERE person = ?", person),
      sessions: await deskRows("SELECT * FROM sessions WHERE person = ? ORDER BY id_hash", person),
    };
  }

  // mutation: drop OR agent IN (SELECT id FROM agents WHERE owner = ?1) from the pairings delete.
  it("T11: deletes the part 1 inventory and preserves keys, awards and unrelated rows", async () => {
    const { person, other, keys } = await deletionInventory();
    const before = await unrelated(other), ledger = await deskRows("SELECT * FROM ledger ORDER BY id");
    expect(ledger).toHaveLength(2);
    const events = await deskRows("SELECT * FROM events ORDER BY id");
    await deleteAccount(db, { person, at: 100 });
    expect(await deskRows("SELECT id, name, state, key_hash FROM agents WHERE owner = ? ORDER BY id", person)).toEqual([
      { id: "paper-agent-a", name: null, state: "removed", key_hash: await hash(keys[0]) },
      { id: "paper-agent-b", name: null, state: "removed", key_hash: await hash(keys[1]) },
    ]);
    expect(await deskRows("SELECT * FROM pairings WHERE person = ?1 OR agent IN (SELECT id FROM agents WHERE owner = ?1)", person))
      .toEqual([]);
    expect(await deskRows("SELECT token_hash, email, used_at FROM deletion_links WHERE person = ?", person))
      .toEqual([{ token_hash: await hash("used"), email: null, used_at: 20 }]);
    expect(await deskRows("SELECT state, object FROM account_exports WHERE person = ?", person))
      .toEqual([{ state: "expired", object: "exports/accounts/invented-" + person + ".zip" }]);
    const after = await deskRows("SELECT * FROM events ORDER BY id");
    expect(after.slice(0, events.length)).toEqual(events);
    expect(after.slice(events.length)).toEqual([expect.objectContaining({ kind: "account", action: "deleted", person })]);
    expect(await deskRows("SELECT * FROM ledger ORDER BY id")).toEqual(ledger);
    expect(await unrelated(other)).toEqual(before);
    expect(await deskRows("SELECT * FROM pairings")).toEqual(before.pairings);
  });

  // mutation: also set key_hash = NULL in the agents update in deleteAccount.
  it("T12: a used key answers removed after its owner is deleted", async () => {
    const { person, keys } = await deletionInventory();
    expect((await agentByKey(db, keys[0], 90)).status).toBe("active");
    await deleteAccount(db, { person, at: 100 });
    expect(await agentByKey(db, keys[0], 101)).toEqual({ status: "removed" });
  });

  // mutation: replace the export UPDATE with an INSERT of the existing person's ready row.
  it("T13: deleting twice returns the same receipt and leaves the inventory unchanged", async () => {
    const { person } = await deletionInventory();
    const receipt = await deleteAccount(db, { person, at: 100 });
    const inventory = await unrelated(person), events = await deskRows("SELECT * FROM events ORDER BY id");
    expect(await deleteAccount(db, { person, at: 200 })).toEqual(receipt);
    expect(await unrelated(person)).toEqual(inventory);
    expect(await deskRows("SELECT * FROM events ORDER BY id")).toEqual(events);
    expect(await deskRows("SELECT id FROM events WHERE kind = 'account' AND action = 'deleted' AND person = ?", person)).toHaveLength(1);
  });

  const collection = "br-test", file = collection + "/INVENTED.0.0.1";
  const prior = file + "/d001", sibling = file + "/d002", yamlPath = "br/" + file + "/file.yaml";
  const expectedYaml = import.meta.glob<string>("./fixtures/archive/**/file.yaml", {
    query: "?raw", import: "default", eager: true,
  })["./fixtures/archive/br/br-test/INVENTED.0.0.1/file.yaml"];

  async function publicationFixture() {
    const env = await registryEnv(), archive = new FakeArchive();
    const fixture = translationFixtures(() => env);
    await fixture.project(collection, "en");
    await fileRow(file, collection, { cut: 10 });
    for (const [n, id] of ["reader-a", "reader-b"].entries()) {
      const { person } = await signedInPerson(testEnv(), { handle: "slip_reader_" + n, email: `slip${n}@example.org` });
      await fooFighter(id, person, n ? "gpt" : "claude", "invented-reader");
    }
    await db.prepare(`INSERT INTO registry_files (path, blob, "commit") VALUES (?, ?, ?)`)
      .bind("projects/" + file + ".yaml", "b".repeat(40), "c".repeat(40)).run();
    async function addPage(n: number, document: string) {
      const page = file + "/p00" + n;
      await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at,
        scan_use, scan_sha256, holder_url, text_use) VALUES (?, ?, ?, ?, ?, 'not_started', 0, 0, ?, ?, ?, 'publish')`)
        .bind(page, collection, document, file, n, n === 1 ? "shown" : n === 2 ? "holder_link" : "none",
          n === 1 ? "1".repeat(64) : null, n === 2 ? "https://example.org/invented.pdf" : null).run();
      await fixture.addPage({ page, document, collection, file, sha: n === 1 ? "1".repeat(64) : "" },
        ["Invented paper slip", "Invented paper slip"], 0, 100 + n);
    }
    async function cut(id: string, documents: Record<string, [number, number]>) {
      await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind)
        VALUES (?, 'reader-a', ?, ?, 1, 1201, 10, 'cutting')`).bind(id, collection, file).run();
      await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, item, detail)
        VALUES (10, 'work', 'cutting', ?, ?, ?, ?)`)
        .bind("cut:" + id, collection, file, JSON.stringify({ documents, retired: [] })).run();
    }
    async function tick(at: number, DB = db) {
      await db.prepare(`INSERT INTO job_runs (job, last_attempt, last_success, outcome) VALUES ('registry', ?, ?, 'ok')
        ON CONFLICT(job) DO UPDATE SET last_attempt = excluded.last_attempt, last_success = excluded.last_success`)
        .bind(at, at).run();
      return publish({ ...env, DB }, at, archive.fetch, 0);
    }
    await addPage(1, prior);
    await addPage(2, prior);
    await cut("prior-cut", { [prior]: [1, 2] });
    await tick(500);
    const originalYaml = archive.contents(1)[yamlPath];
    archive.verify(archive.pulls.get(1)!.head.sha);
    await tick(501);
    await tick(502);
    expect(await deskRows("SELECT state FROM units WHERE document = ?", prior))
      .toEqual([{ state: "finished" }, { state: "finished" }]);
    await db.prepare("UPDATE units SET text_use = 'held' WHERE document = ?").bind(prior).run();
    await addPage(3, sibling);
    await cut("sibling-cut", { [prior]: [1, 2], [sibling]: [3, 3] });
    return { archive, tick, originalYaml };
  }

  async function withdrawal(scope: "document" | "pages", pages: string[]) {
    // prepare ran on 25 November; Fred merged on the next UTC day.
    await db.prepare(`INSERT INTO withdrawals (document, revision, scope, pages, date, at, "commit", pr, files, file_yaml_sha256)
      VALUES (?, 2, ?, ?, '2026-11-25', ?, ?, 7, '{}', ?)`)
      .bind(prior, scope, JSON.stringify(pages), Date.UTC(2026, 10, 26, 9, 30) / 1000,
        "d".repeat(40), "e".repeat(64)).run();
  }

  // mutation: write page.text_use unconditionally instead of checking withdrawn page ids.
  // mutation: date the mark from withdrawals.at (the merge time) instead of withdrawals.date.
  it("T14: sibling publication keeps a page withdrawal and an unrelated held page", async () => {
    const { archive, tick } = await publicationFixture();
    await withdrawal("pages", [file + "/p001"]);
    await tick(503);
    const yaml = JSON.parse(archive.contents(2)[yamlPath]);
    expect(yaml.pages.map((page: { text: string }) => page.text)).toEqual(["withdrawn", "held", "publish"]);
    expect(yaml.withdrawals).toEqual([{ document: "d001", pages: ["p001"], date: "2026-11-25", revision: 2 }]);
    expect(Object.keys(yaml).slice(-2)).toEqual(["retired", "withdrawals"]);
  });

  // mutation: always add withdrawals: [] to fileYaml.
  it("T15: without withdrawals file.yaml keeps the existing bytes and omits the key", async () => {
    const { archive, tick, originalYaml } = await publicationFixture();
    expect(originalYaml).toBe(expectedYaml);
    await tick(503);
    const bytes = archive.contents(2)[yamlPath], expected = JSON.parse(expectedYaml);
    for (const page of expected.pages) page.text = "held";
    expected.pages.push({ page: "p003", position: 3, scan: "none", address: null, sha256: null, text: "publish" });
    expected.cut.push({ document: "d002", first: 3, last: 3 });
    expect(bytes).toBe(JSON.stringify(expected, null, 1) + "\n");
    expect(JSON.parse(bytes)).not.toHaveProperty("withdrawals");
  });

  // mutation: only mark a withdrawn page when the row's scope is pages.
  it("T16: a whole-document withdrawal marks every listed page in a sibling publication", async () => {
    const { archive, tick } = await publicationFixture();
    await withdrawal("document", [file + "/p001", file + "/p002"]);
    await tick(503);
    const yaml = JSON.parse(archive.contents(2)[yamlPath]);
    expect(yaml.pages.map((page: { text: string }) => page.text)).toEqual(["withdrawn", "withdrawn", "publish"]);
    expect(yaml.withdrawals).toEqual([{ document: "d001", pages: ["p001", "p002"], date: "2026-11-25", revision: 2 }]);
  });

  // mutation: catch a failed withdrawals read and continue with an empty list.
  it("T17: a failed withdrawals read stops publication for evidence without pushing file.yaml", async () => {
    const { archive, tick } = await publicationFixture();
    await withdrawal("pages", [file + "/p001"]);
    const writes = archive.writes.length;
    let failedReads = 0;
    const DB = new Proxy(db, { get(target, property) {
      if (property === "prepare") return (sql: string) => {
        if (/FROM withdrawals\b/.test(sql)) { failedReads++; throw new Error("Invented evidence read failure"); }
        return target.prepare(sql);
      };
      const value = Reflect.get(target, property);
      return typeof value === "function" ? value.bind(target) : value;
    } });
    await tick(503, DB);
    expect(failedReads).toBe(1);
    expect(await deskRows("SELECT state, reason FROM publications WHERE document = ?", sibling))
      .toEqual([{ state: "failed", reason: "evidence" }]);
    expect(archive.writes).toHaveLength(writes);
    expect(archive.pulls.size).toBe(1);
  });

  // mutation: remove unit.text_use !== 'publish' from seedSet's skip condition.
  it("T18: the seed skips and counts a settled held page while keeping a publish page", async () => {
    const env = testEnv(), fixture = translationFixtures(() => env);
    const source = await fixture.project("paper-test", "en");
    for (const [n, id] of ["reader-a", "reader-b"].entries()) {
      const { person } = await signedInPerson(env, { handle: "seed_reader_" + n, email: `seed${n}@example.org` });
      await fooFighter(id, person, n ? "gpt" : "claude", "invented-reader");
    }
    const doc = await fixture.document(source, 1, 2);
    for (const page of doc.pages) await fixture.addPage(page, ["Invented settled slip", "Invented settled slip"]);
    await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(doc.pages[0].page).run();
    const query: Query = { all: async (sql, ...args) => (await db.prepare(inline(sql, args)).all()).results as never };
    function store(bucket: R2Bucket): Store {
      return { get: async key => (await bucket.get(key))?.text() ?? null,
        head: async key => (await bucket.head(key)) !== null,
        put: async (key, body) => { await bucket.put(key, body); } };
    }
    const result = await seedSet(query, store(env.SCANS), store(env.EXPORTS), source.collection, [source.file]);
    expect(result).toMatchObject({ pages: 1, skipped: 1 });
    const manifest = (await env.EXPORTS.get(`pool/${source.collection}/sets/${result.digest}.json`))!;
    const set = await manifest.json<{ pages: { page: string; record: string }[] }>();
    expect(set.pages).toEqual([{ page: doc.pages[1].page, record: expect.any(String) }]);
    const objects = (await env.EXPORTS.list({ prefix: `pool/${source.collection}/pages/` })).objects;
    expect(objects).toHaveLength(1);
    expect(await (await env.EXPORTS.get(objects[0].key))!.json()).toMatchObject({ page: doc.pages[1].page });
  });

  // mutation: drop CHECK (revision >= 2) from the withdrawals table.
  it("T19: the migration creates the tables and index and refuses invalid withdrawal revisions and scopes", async () => {
    expect(await deskRows(`SELECT name FROM sqlite_master WHERE name IN
      ('withdrawals', 'deletion_links', 'account_exports', 'events_person') ORDER BY name`)).toEqual([
      { name: "account_exports" }, { name: "deletion_links" }, { name: "events_person" }, { name: "withdrawals" },
    ]);
    const insert = (revision: number, scope: string) => db.prepare(`INSERT INTO withdrawals
      (document, revision, scope, pages, date, at, "commit", pr, files, file_yaml_sha256)
      VALUES ('paper-test/slips/d001', ?, ?, '[]', '1970-01-01', 10, 'invented-commit', 1, '{}', 'invented-digest')`)
      .bind(revision, scope).run();
    await expect(insert(1, "pages")).rejects.toThrow(/CHECK constraint failed/);
    await expect(insert(2, "line")).rejects.toThrow(/CHECK constraint failed/);
    await insert(2, "pages");
    await insert(3, "document");
  });
});
