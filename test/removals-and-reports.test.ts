import { describe, expect, it } from "vitest";
import { hash, randomId } from "../src/accounts/session";
import { compare } from "../src/desk/compare";
import { recordReading } from "../src/desk/reading";
import { app } from "../src/index";
import { ReportDialog } from "../src/removals/report";
import { eligiblePath } from "../src/tracking/consent";
import { db, fileRow, fooFighter } from "./desk-fixtures";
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
      result: "passed_checks", comparison: i ? { reading: first, items: compare(readings[0], readings[1]).open } : undefined });
    first = reading.id;
  }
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
    expect(html).toContain('<h3>Write a removal request</h3>');
    expect(html.match(/href="mailto:firstcontact@stillalone.org\?subject=Removal%20request"/g)).toHaveLength(2);
    expect(html).toContain('<a class="btn btn-primary" href="mailto:firstcontact@stillalone.org?subject=Removal%20request">Write a removal request</a>');
    expect(html).toContain('href="/terms">Terms and privacy</a>');
    expect(html).toContain('href="/assets/removals/v1/removals.css"');
    expect(html).toContain('<script defer="" src="/assets/removals/v1/report.js"></script>');
    expect(html).not.toMatch(/aria-current="page"/);
    rows(html, "Removal request");
    for (const omitted of ["History at each address", "Changes made on request", "Mockup"])
      expect(html).not.toContain(omitted);
  });

  // mutation: remove hidden from a copy button in CopyRows.
  it("T2: keeps copy controls hidden and fallback text selectable without scripts", async () => {
    const html = await (await rule()).text();
    const buttons = html.match(/<button\b[^>]*\bdata-copy(?:="[^"]*")?[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(button).toMatch(/\shidden(?:[\s=>])/);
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
    const assets = import.meta.glob<string>("../public/assets/removals/v1/*", { query: "?raw", import: "default", eager: true });
    expect(assets["../public/assets/removals/v1/removals.css"]).toBeTypeOf("string");
    const script = assets["../public/assets/removals/v1/report.js"];
    expect(script).toBeTypeOf("string");
    expect(new TextEncoder().encode(script).byteLength).toBeLessThanOrEqual(600);
    expect(script).not.toMatch(/fetch\s*\(|localStorage/);
    // design.test.ts already rejects colour literals in every public/assets/**/*.css file.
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
    function absent(html: string) {
      for (const word of ["Report a problem with this scan", "Report a scan problem", "/assets/removals/v1/"])
        expect(html).not.toContain(word);
    }
    const shown = await review();
    expect(shown).toContain('<button type="button" popovertarget="scan-report">Report a problem with this scan</button>');
    expect(shown).toContain('id="scan-report" role="dialog"');
    expect(shown.match(/role="dialog" aria-labelledby="scan-report-title"/g)).toHaveLength(1);
    expect(shown).toContain(fixture.reference);
    expect(shown).toContain("&amp;body=" + encodeURIComponent(fixture.reference));
    expect(shown).not.toContain("paper-kites/paper-kites/");
    expect(shown).toContain('href="/assets/removals/v1/removals.css"');
    expect(shown).toContain('<script defer="" src="/assets/removals/v1/report.js"></script>');
    absent(await review("/review"));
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
