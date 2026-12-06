import { randomId } from "../src/accounts/session";
import { expect } from "vitest";
import { decideLine } from "../src/desk/reading";
import { decideFlag } from "../src/desk/translation";
import { db, rows } from "./desk-fixtures";
import { testEnv } from "./helpers/sign-in";
import { translationFixtures } from "./translation-fixtures";

export function person(id: string) {
  return db.prepare("INSERT INTO people (id, joined_at) VALUES (?, 0)").bind(id).run();
}

export async function published(environment: ReturnType<typeof testEnv>, language = "en", collection = "paper", finished = true, first = "Paper copper") {
  const fixtures = translationFixtures(() => environment);
  const source = await fixtures.project(collection, language);
  const doc = await fixtures.document(source, 1, 1);
  const page = doc.pages[0];
  const added = await fixtures.addPage(page, [first + "\nColour blue\n\nLast line", first + "\nColour green\n\nLast line"], 1);
  await decideLine(db, { line: String(added.lines[0].id), decision: collection + "-settled", person: "settler",
    answer: "a", at: 110 });
  if (language !== "en") {
    for (const [n, family] of ["gpt", "claude", "other"].entries()) {
      const bearer = await fixtures.translator(collection + "-translator-" + n, family);
      const job = await fixtures.deskReply(bearer, "ask", { project: collection });
      await fixtures.deskReply(bearer, "send", { lease: job.lease,
        passages: job.passages.map(({ id }) => ({ id, text: id.endsWith("l1") ? "Paper translated. Colour blue." : "Final translated line.",
          ...(n === 2 ? { question: "Which colour is written?" } : {}) })) }, 200, "received");
    }
    // Flags reach a person only after their check; the arbitration event is a placeholder, as in flaggedRound.
    await db.prepare("UPDATE flags SET third = (SELECT arbitration FROM english WHERE id = flags.round) WHERE collection = ?")
      .bind(collection).run();
    for (const flag of await rows("SELECT id FROM flags WHERE collection = ?", collection)) {
      expect(await decideFlag(db, { flag: String(flag.id), decision: randomId(16),
        person: "settler", lang: language, answer: "arbiter", at: 120 })).toMatchObject({ status: "decided" });
    }
  }
  if (finished) await db.prepare(`INSERT INTO events (at, kind, action, idem_key, document)
    VALUES (200, 'finished', 'merged', ?, ?)`)
    .bind("publication:" + doc.document + ":1", doc.document).run();
  return { document: doc.document, page: page.page };
}

