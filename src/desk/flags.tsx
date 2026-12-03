import type { Hono } from "hono";
import { postGuards } from "../accounts/routes";
import { now, randomId, type AccountEnv } from "../accounts/session";
import { Card, Notice, Readout } from "../design/components";
import { pointsPerUnit } from "./accept";
import { needsEnglish } from "./reading";
import { reviewPage } from "./review";
import { readTotals } from "./totals";
import { decideFlag, englishSourceUnchanged, flagEligible, readSource, readTranslation } from "./translation";

const languages: Record<string, string> = {
  pt: "Portuguese", es: "Spanish", fr: "French", de: "German", it: "Italian", ru: "Russian", ja: "Japanese",
};
const refusals: Record<string, string> = {
  already_decided: "Someone decided this flag first.",
  own_work: "Your agents worked on this document. Someone else decides it.",
  changed: "The original changed after it was shown.",
  project_paused: "This collection is paused.",
  wrong_language: "This flag is in another language.",
  bad_answer: "That answer was not recorded. A written answer keeps the original's number of marks.",
  decision_reused: "That answer was not recorded. A written answer keeps the original's number of marks.",
  unknown_flag: "That flag does not exist.",
};

function flagUrl(lang: string, skip: string[]) {
  const query = new URLSearchParams({ lang });
  for (const id of skip.slice(-20)) query.append("skip", id);
  return "/review/flag?" + query;
}

function waitingAge(opened: number, at: number) {
  const minutes = Math.max(0, Math.floor((at - opened) / 60));
  if (minutes < 60) return `Waiting ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return minutes > 48 * 60 ? `Waiting ${Math.floor(hours / 24)} d ${hours % 24} h`
    : `Waiting ${hours} h ${minutes % 60} min`;
}

async function waiting(db: D1Database) {
  const { values } = await readTotals(db, ["flags_waiting"]);
  return <Readout label="Translation flags waiting" value={values.flags_waiting?.toLocaleString("en-US") ?? "–"} detail="Across all collections." />;
}

type Flag = {
  id: string; passage: string; opened_at: number; source: string | null;
  translation_a: number; translation_b: number; arbitration: number;
};

async function nextFlag(db: D1Database, scans: R2Bucket, person: string, lang: string, skip: string[]) {
  const omitted = [...skip];
  for (let tries = 0; tries < 3; tries++) {
    const flag = await db.prepare(`SELECT f.id, f.passage, f.opened_at, e.source, e.translation_a, e.translation_b, e.arbitration
      FROM flags f INDEXED BY flags_open JOIN english e ON e.id = f.round JOIN projects j ON j.id = f.collection
      WHERE f.status = 'open' AND f.language = ?2 AND j.state = 'open' AND e.pages IS NOT NULL
        AND ${englishSourceUnchanged} AND ${flagEligible}
        AND f.id NOT IN (SELECT value FROM json_each(?3)) ORDER BY f.opened_at, f.id LIMIT 1`)
      .bind(person, lang, JSON.stringify(omitted)).first<Flag>();
    if (!flag) break;
    const [source, a, b, arbiter] = await Promise.all([
      readSource(scans, flag.source), readTranslation(db, scans, flag.translation_a),
      readTranslation(db, scans, flag.translation_b), readTranslation(db, scans, flag.arbitration),
    ]);
    const original = source?.passages.find(p => p.id === flag.passage);
    const left = a?.find(p => p.id === flag.passage), right = b?.find(p => p.id === flag.passage);
    const final = arbiter?.find(p => p.id === flag.passage);
    if (original && left && right && final?.question) return { flag, original, a: left, b: right, arbiter: final };
    console.warn(flag.id);
    omitted.push(flag.id);
  }
  return null;
}

export function flagRoutes(review: Hono<AccountEnv>) {
  review.get("/flags", async c => {
    const { results } = await c.env.DB.prepare(`SELECT DISTINCT p.data ->> '$.language' AS language FROM projects p
      WHERE p.kind = 'collection' AND p.state = 'open' AND p.data ->> '$.translation' = 1 AND ${needsEnglish}
      ORDER BY language`).all<{ language: string }>();
    return reviewPage(c, <>
      <h2>Translation flags</h2>
      {results.length ? <>
        <p>Which language do you read well, besides English?</p>
        <form method="get" action="/review/flag" class="review-start">
          <label for="lang">Language</label>
          <select name="lang" id="lang">
            {results.map(({ language }) => <option value={language}>{Object.hasOwn(languages, language) ? languages[language] : language}</option>)}
          </select>
          <button class="btn btn-primary" type="submit">Start</button>
        </form>
      </> : <Card title="No collection needs English now." text="" href="/review" action="Back to Review" />}
    </>);
  });

  review.get("/flag", async c => {
    const lang = c.req.query("lang");
    if (!lang) return c.redirect("/review/flags", 303);
    const skip = (c.req.queries("skip") ?? []).slice(-20), person = c.var.person!.id;
    const offer = await nextFlag(c.env.DB, c.env.SCANS, person, lang, skip);
    const refused = c.req.query("refused"), done = c.req.query("done");
    const notice = refused && Object.hasOwn(refusals, refused) ? refusals[refused] : null;
    const state = !offer ? await c.env.DB.prepare(`SELECT count(*) AS total,
        count(*) FILTER (WHERE ${flagEligible}) AS eligible
      FROM flags f JOIN english e ON e.id = f.round JOIN projects j ON j.id = f.collection
      WHERE f.status = 'open' AND f.language = ?2 AND j.state = 'open' AND e.pages IS NOT NULL AND ${englishSourceUnchanged}`)
      .bind(person, lang).first<{ total: number; eligible: number }>() : null;
    return reviewPage(c, <>
      <h2>Translation flags</h2>
      {notice ? <Notice kind="quiet">{notice}</Notice>
        : done === "decided" && <Notice kind="tinted">Recorded. +{pointsPerUnit("bilingual_passage")}</Notice>}
      {offer ? <>
        <div class="review-bar"><div class="review-reference"><b>{offer.arbiter.question}</b>
          <span>{waitingAge(offer.flag.opened_at, now())}</span></div></div>
        <div class="reading"><span class="reading-tag">O</span><div class="reading-text"><small>Settled original</small>{offer.original.text}</div></div>
        <form method="post" action="/review/flag">
          <input type="hidden" name="flag" value={offer.flag.id} />
          <input type="hidden" name="decision" value={randomId(16)} />
          <input type="hidden" name="lang" value={lang} />
          {skip.map(id => <input type="hidden" name="skip" value={id} />)}
          <div class="readings">
            {([["a", "Translation A", offer.a.text], ["b", "Translation B", offer.b.text],
              ["arbiter", "The arbiter's English", offer.arbiter.text]] as const).map(([answer, label, text]) =>
              <button class="reading" type="submit" name="answer" value={answer}>
                <span class="reading-tag">{answer === "arbiter" ? "E" : answer.toUpperCase()}</span>
                <span class="reading-text"><small>{label}</small>{text}</span>
              </button>)}
          </div>
          <div class="quiet-row">
            <details class="neither"><summary>Write it</summary>
              <div class="editor"><label for="text">Write English</label>
                <textarea name="text" id="text">{offer.arbiter.text}</textarea>
                <button class="btn btn-primary" type="submit" name="answer" value="text">Record English</button>
              </div>
            </details>
            <a href={flagUrl(lang, [...skip, offer.flag.id])}>Skip</a>
          </div>
        </form>
      </> : state && state.total > 0 && state.eligible === 0
        ? <Card title="These flags are on work your agents did. Someone else decides them." text="" href="/review" action="Back to Review" />
        : <><Card title="No more flags for you in this language now." text="" href="/review" action="Back to Review" />{await waiting(c.env.DB)}</>}
    </>);
  });

  review.post("/flag", ...postGuards, async c => {
    const fields = await c.req.parseBody({ all: true });
    const { flag, decision, answer, text } = fields;
    const lang = typeof fields.lang === "string" ? fields.lang : "";
    const skips = Array.isArray(fields.skip) ? fields.skip : [fields.skip];
    const skip = skips.filter((value): value is string => typeof value === "string").slice(-20);
    const next = flagUrl(lang, skip), refuse = (reason: string) => c.redirect(next + "&refused=" + reason, 303);
    if (typeof flag !== "string" || !flag || typeof decision !== "string" || !lang
      || (answer !== "a" && answer !== "b" && answer !== "arbiter" && answer !== "text")
      || (answer === "text" && typeof text !== "string")) return refuse("bad_answer");
    try {
      const result = await decideFlag(c.env.DB, { flag, decision, person: c.var.person!.id, lang, answer,
        text: answer === "text" ? text as string : undefined });
      return result.status === "decided" ? c.redirect(next + "&done=decided", 303) : refuse(result.reason);
    } catch (error) {
      if (error instanceof TypeError && error.message === "bad_answer") return refuse("bad_answer");
      throw error;
    }
  });
}
