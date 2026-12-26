import { env } from "cloudflare:workers";
import { expect } from "vitest";
import { hash, randomId } from "../src/accounts/session";
import * as layout2 from "../src/desk/compare";
import { type Item } from "../src/desk/compare";
import { type Rule } from "../src/desk/rules";
import { recordReading } from "../src/desk/reading";
import { app } from "../src/index";
import { crashTestDummy, db, fileRow, fooFighter, rows, thirdChecked } from "./desk-fixtures";
import { origin } from "./helpers/sign-in";

const bindings = env as Cloudflare.StagingEnv;
export const readers = ["reader-a", "reader-b"];

type Page = { page: string; document: string; collection: string; file: string; sha: string };

export type Job = {
  version: number; status: string; lease: string; expires_at: number; kind: string; document: string;
  project: string; language: string; round: string; receipt: number; field?: string; passage?: string;
  passages: { id: string; text: string; a?: string; b?: string }[];
  pages?: { page: string; scan_sha256: string; text?: string; places?: number }[];
};

export function translationFixtures(environment: () => Cloudflare.StagingEnv) {
  async function project(id: string, language: string) {
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
      VALUES (?, 'collection', 'open', ?, 'sample', 0)`)
      .bind(id, JSON.stringify({ title: "Painted paper slips", language, translation: true })).run();
    const file = id + "/slips";
    await fileRow(file, id, { cut: 0 });
    return { collection: id, file };
  }

  async function document(source: Awaited<ReturnType<typeof project>>, number: number, count: number) {
    const document = source.file + "/d" + String(number).padStart(3, "0");
    const pages: Page[] = [];
    // Insert the whole document before settling any page: an absent page cannot block its round.
    for (let n = 1; n <= count; n++) {
      const holderPage = number * 10 + n;
      const page = source.file + "/p" + String(holderPage).padStart(3, "0");
      const bytes = "Invented scan of " + page, sha = await hash(bytes);
      await bindings.SCANS.put("scans/" + page, bytes,
        { httpMetadata: { contentType: "image/png" }, customMetadata: { sha256: sha } });
      await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at,
        scan_use, scan_sha256, text_use) VALUES (?, ?, ?, ?, ?, 'not_started', 0, 0, 'shown', ?, 'publish')`)
        .bind(page, source.collection, document, source.file, holderPage, sha).run();
      pages.push({ page, document, ...source, sha });
    }
    return { document, pages };
  }

  async function addPage(page: Page, [a, b]: readonly [string, string | null], openCount = 0, at = 100,
    described?: { leases: [string, string]; pages: { page: Page; texts: [string, string] }[];
      description: Record<string, unknown> | [Record<string, unknown>, Record<string, unknown>] },
    // Pages keep layout-2, the rule of the shared archive fixture, unless a test names another.
    { rule = layout2, third = true }: { rule?: Rule; third?: boolean } = {}) {
    async function read(text: string, agent: string, time: number, comparison?: { reading: number; items: Item[]; rule: string }) {
      const side = comparison ? 1 : 0, lease = described?.leases[side] ?? randomId(16);
      if (!described || page.page === described.pages[0].page.page) {
        const texts = await Promise.all((described?.pages.map(p => ({ page: p.page.page, text: p.texts[side] }))
          ?? [{ page: page.page, text }]).map(async p => ({ ...p, sha256: await hash(p.text) })));
        const json = JSON.stringify(texts), object = `attempts/${lease}-${await hash(json)}.json`;
        await bindings.SCANS.put(object, json);
        if (described) {
          await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
            .bind(lease, agent, page.collection, page.document, time - 1, time + 1200, time, side ? "second_reading" : "reading").run();
          await db.prepare(`INSERT INTO events (at, kind, action, idem_key, ref, agent, person, family, model, collection, document, detail)
            SELECT ?, 'lease', 'taken', ?, ?, id, owner, family, model, ?, ?, ? FROM agents WHERE id = ?`)
            .bind(time - 1, lease + ":taken", lease, page.collection, page.document, JSON.stringify({
              pages: Object.fromEntries(described.pages.map(p => [p.page.page, p.page.sha ? "shown" : "holder_link"])),
              describe: true, named_cases: [],
            }), agent).run();
        }
        await db.prepare(`INSERT INTO events (at, kind, action, idem_key, ref, agent, person, family, model, collection, document, detail)
          SELECT ?, 'lease', 'submitted', ?, ?, id, owner, family, model, ?, ?, ? FROM agents WHERE id = ?`)
          .bind(time, lease + ":ended", lease, page.collection, page.document,
            JSON.stringify({ texts: object, pages: Object.fromEntries(texts.map(p => [p.page, p.sha256])),
              ...(described ? { description: Array.isArray(described.description)
                ? described.description[side] : described.description } : {}) }), agent).run();
      }
      return recordReading(db, { page: page.page, agent, attempt: lease + ":" + page.page,
        at: time, result: "passed_checks", comparison });
    }
    const first = await read(a, readers[0], at - 1);
    if (b !== null) {
      const items = rule.compare(a, b).open;
      expect(items).toHaveLength(openCount);
      await read(b, readers[1], at, { reading: first.id, items, rule: rule.rule });
    }
    if (third) await thirdChecked(page.page);
    const lines = await rows("SELECT id, status FROM lines WHERE unit = ? ORDER BY a_start, id", page.page);
    expect(lines.map(l => l.status)).toEqual(Array(openCount).fill("open"));
    return { ...page, lines };
  }

  async function agent(id: string, owner: string, family = "other", model = "invented-translator") {
    const key = "sa_" + randomId(32);
    await fooFighter(id, owner, family, model);
    await db.prepare("UPDATE agents SET key_hash = ? WHERE id = ?").bind(await hash(key), id).run();
    return key;
  }

  async function deskReply(key: string, path = "ask", body: object = {}, http = 201, status = "leased") {
    const response = await app.request(origin + "/desk/" + path, {
      method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }, environment());
    expect(response.status).toBe(http);
    const reply = await response.json<Job>();
    expect(reply.status).toBe(status);
    return reply;
  }

  async function translator(id = "translator", family = "gpt", owner = id + "-owner") {
    if (!(await rows("SELECT id FROM people WHERE id = ?", owner)).length) await crashTestDummy(owner);
    return agent(id, owner, family);
  }

  async function settled(source: Awaited<ReturnType<typeof project>>, number = 1, text = "Papel cobre", at = 100) {
    const doc = await document(source, number, 1);
    await addPage(doc.pages[0], [text, text], 0, at);
    return doc;
  }

  async function flaggedRound({ text = "Papel cobre", owners = [] as string[], collection = "flagged-slips",
    translations, models, checked = true, question = "Which paper colour is written?",
  }: { text?: string; owners?: string[]; collection?: string; translations?: [string, string, string]; models?: string[]; checked?: boolean; question?: string } = {}) {
    const source = await project(collection, "pt"), doc = await settled(source, 1, text);
    let job: Job | undefined;
    for (const [n, family] of ["gpt", "claude", "gemini"].entries()) {
      const key = await translator("flag-agent-" + collection + n, family, owners[n] ?? collection + "-owner-" + n);
      if (models?.[n]) await db.prepare("UPDATE agents SET model = ? WHERE id = ?")
        .bind(models[n], "flag-agent-" + collection + n).run();
      job = await deskReply(key, "ask", { project: collection });
      await deskReply(key, "send", { lease: job.lease, passages: job.passages.map(({ id, text }) => ({
        id, text: translations?.[n] ?? text + [" A", " B", " English"][n], ...(n === 2 ? { question } : {}),
      })) }, 200, "received");
    }
    // Older person-facing fixtures already reached a person; the arbitration event is a
    // placeholder check with no reader evidence, preserving their existing audit bytes.
    if (checked) await db.prepare("UPDATE flags SET third = (SELECT arbitration FROM english WHERE id = flags.round) WHERE round = ?")
      .bind(job!.round).run();
    const flags = await rows("SELECT id FROM flags WHERE round = ? ORDER BY opened_at, id", job!.round);
    return { source, doc, job: job!, flags: flags.map(f => String(f.id)) };
  }

  return { project, document, addPage, agent, deskReply, translator, settled, flaggedRound };
}
