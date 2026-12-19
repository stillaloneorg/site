import type { Context, Hono } from "hono";
import { postGuards } from "../accounts/routes";
import { now, randomId, type AccountEnv } from "../accounts/session";
import { pointsPerUnit } from "./accept";
import { needsEnglish } from "./reading";
import { reviewPage } from "./review";
import { decideFlag, englishSourceUnchanged, flagEligible, readSource, readTranslation } from "./translation";

export const languages: Record<string, string> = {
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

type Flag = {
  id: string; round: string; passage: string; opened_at: number; source: string | null;
  translation_a: number; translation_b: number; arbitration: number;
};

async function nextFlag(db: D1Database, scans: R2Bucket, person: string, lang: string, skip: string[], only?: string) {
  const omitted = [...skip], broken: string[] = [];
  for (;;) {
    const flag = await db.prepare(`SELECT f.id, f.round, f.passage, f.opened_at, e.source, e.translation_a, e.translation_b, e.arbitration
      FROM flags f INDEXED BY flags_open JOIN english e ON e.id = f.round JOIN projects j ON j.id = f.collection
      WHERE f.status = 'open' AND f.third IS NOT NULL AND f.language = ?2 AND j.state = 'open' AND e.pages IS NOT NULL
        AND ${englishSourceUnchanged} AND ${flagEligible}
        AND f.id NOT IN (SELECT value FROM json_each(?3))
        AND f.round NOT IN (SELECT value FROM json_each(?4))
        AND (?5 IS NULL OR f.id = ?5) ORDER BY f.opened_at, f.id LIMIT 1`)
      .bind(person, lang, JSON.stringify(omitted), JSON.stringify(broken), only ?? null).first<Flag>();
    if (!flag) break;
    const [source, a, b, arbiter] = await Promise.all([
      readSource(scans, flag.source), readTranslation(db, scans, flag.translation_a, flag.round, "translation"),
      readTranslation(db, scans, flag.translation_b, flag.round, "translation"), readTranslation(db, scans, flag.arbitration, flag.round, "arbitration"),
    ]);
    const original = source?.passages.find(p => p.id === flag.passage);
    const left = a?.find(p => p.id === flag.passage), right = b?.find(p => p.id === flag.passage);
    const final = arbiter?.find(p => p.id === flag.passage);
    if (original && left && right && final?.question) return { flag, original, a: left, b: right, arbiter: final };
    console.warn(flag.id);
    broken.push(flag.round);
  }
  return null;
}

type Offer = NonNullable<Awaited<ReturnType<typeof nextFlag>>>;
const rate = pointsPerUnit("bilingual_passage");
const answerLabels = { a: "Translation A", b: "Translation B", arbiter: "The arbiter's English" } as const;
const recorded = { a: "translation A", b: "translation B", arbiter: "the arbiter's English", text: "your English" };

// Hirschberg's word LCS keeps linear working space even for a long passage.
// Each pair records both sets of word positions, so a repeated word is not a membership test.
function wordMatches(a: string[], b: string[]) {
  const left = new Set<number>(), right = new Set<number>();
  function lengths(a0: number, a1: number, b0: number, b1: number, backwards = false) {
    let previous = new Uint32Array(b1 - b0 + 1), current = new Uint32Array(b1 - b0 + 1);
    for (let i = 0; i < a1 - a0; i++) {
      current[0] = 0;
      for (let j = 1; j <= b1 - b0; j++) {
        current[j] = a[backwards ? a1 - 1 - i : a0 + i] === b[backwards ? b1 - j : b0 + j - 1]
          ? previous[j - 1] + 1 : Math.max(previous[j], current[j - 1]);
      }
      [previous, current] = [current, previous];
    }
    return previous;
  }
  function match(a0: number, a1: number, b0: number, b1: number) {
    while (a0 < a1 && b0 < b1 && a[a0] === b[b0]) { left.add(a0++); right.add(b0++); }
    while (a0 < a1 && b0 < b1 && a[a1 - 1] === b[b1 - 1]) { left.add(--a1); right.add(--b1); }
    if (a0 === a1 || b0 === b1) return;
    if (a1 - a0 === 1) {
      for (let j = b0; j < b1; j++) if (a[a0] === b[j]) { left.add(a0); right.add(j); break; }
      return;
    }
    const middle = Math.floor((a0 + a1) / 2);
    // Release the rows before recursing, keeping memory linear across the recursion.
    const split = (() => {
      const forward = lengths(a0, middle, b0, b1), reverse = lengths(middle, a1, b0, b1, true);
      let best = -1, at = 0;
      for (let j = 0; j <= b1 - b0; j++) {
        const score = forward[j] + reverse[b1 - b0 - j];
        if (score >= best) { best = score; at = j; }
      }
      return b0 + at;
    })();
    match(a0, middle, b0, split);
    match(middle, a1, split, b1);
  }
  match(0, a.length, 0, b.length);
  return [left, right] as const;
}

function translationCards(offer: Offer) {
  const texts = [offer.a.text, offer.b.text, offer.arbiter.text];
  const words = texts.map(text => text.match(/\S+/gu) ?? []), shared = words.map(() => new Set<number>());
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) {
    const matches = wordMatches(words[a], words[b]);
    matches[0].forEach(index => shared[a].add(index));
    matches[1].forEach(index => shared[b].add(index));
  }
  return (["a", "b", "arbiter"] as const).map((answer, card) => {
    let word = 0;
    return <div class={answer === "arbiter" ? "tcard merged" : "tcard"} data-c={answer}>
      <div class="lbl">{answerLabels[answer]}</div><p class="t">{texts[card].split(/(\s+)/u).map(part => {
        if (!part || /^\s+$/u.test(part)) return part;
        return shared[card].has(word++) ? part : <u>{part}</u>;
      })}</p>
    </div>;
  });
}

function flagContent(offer: Offer, lang: string, skip: string[], editor?: { text: string; decision: string }) {
  const language = Object.hasOwn(languages, lang) ? languages[lang] : lang;
  return <>
    <div class="split" data-private><div class="orig"><div class="orig-b">
        <div class="lbl">Settled original · <span>{language}</span></div><p class="otext">{offer.original.text}</p>
      </div></div>
    <div class="rcol">
    <div class="flagq"><span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
      <path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01" /></svg></span>
      <div class="qt"><span>{language} → English · {offer.flag.passage} · {waitingAge(offer.flag.opened_at, now())}</span>
        <h1>{offer.arbiter.question}</h1></div><span class="ptsb">{rate} pts</span></div>
    <div class="tf-bar"><span>The original is settled; only the English is in question.</span></div>
    <form method="post" action="/review/flag" class="flag-form">
      <input type="hidden" name="flag" value={offer.flag.id} />
      <input type="hidden" name="decision" value={editor?.decision ?? randomId(16)} />
      <input type="hidden" name="lang" value={lang} />
      {skip.map(id => <input type="hidden" name="skip" value={id} />)}
      <div class="tcards">{translationCards(offer)}</div>
      <input type="checkbox" class="sr-only" id="write-english" accesskey="t n" checked={editor ? true : undefined} />
      <div class="tf-ans">
        {(["a", "b", "arbiter"] as const).map((answer, i) => <button accesskey={String(i + 1)} class="btn btn-outline" type="submit" name="answer" value={answer}>{answerLabels[answer]}</button>)}
        <label class="qb" for="write-english">Write it</label>
        <a class="qb" accesskey="s" href={flagUrl(lang, [...skip, offer.flag.id]) + "&skipped=1"}>Skip</a>
      </div>
      <div class="edit write"><label for="text">Write English</label>
        <textarea name="text" id="text" rows={3}>{editor?.text ?? offer.arbiter.text}</textarea>
        <div class="edit-row"><span class="sp" /><label for="write-english" class="btn btn-quiet btn-sm">Cancel</label>
          <button class="btn btn-primary btn-sm" type="submit" name="answer" value="text">Record English</button></div>
      </div>
    </form></div></div>
  </>;
}

function flagToast(c: Context<AccountEnv>) {
  const refused = c.req.query("refused"), done = c.req.query("done");
  if (refused && Object.hasOwn(refusals, refused)) return refusalToast(refused);
  if (done && Object.hasOwn(recorded, done)) return <div class="toast" role="status">Recorded: {recorded[done as keyof typeof recorded]} · <b>+{rate}</b></div>;
  if (c.req.query("skipped") === "1") return <div class="toast" role="status">Skipped. The flag goes to someone else.</div>;
}

function refusalToast(reason: string) {
  return <div class="toast" data-refused={reason} role="status">{refusals[reason]}</div>;
}

export function flagRoutes(review: Hono<AccountEnv>) {
  review.get("/flags", async c => {
    const { results } = await c.env.DB.prepare(`SELECT DISTINCT p.data ->> '$.language' AS language FROM projects p
      WHERE p.kind = 'collection' AND p.state = 'open' AND ${needsEnglish}
      ORDER BY language`).all<{ language: string }>();
    return reviewPage(c, results.length ? <div class="state-card"><h1>Which language do you read well, besides English?</h1>
      <form method="get" action="/review/flag" class="review-start">
        <select name="lang" id="lang" aria-label="Which language do you read well, besides English?">
          {results.map(({ language }) => <option value={language}>{Object.hasOwn(languages, language) ? languages[language] : language}</option>)}
        </select>
        <button class="btn btn-primary" type="submit">Start</button>
      </form>
    </div> : <div class="state-card"><h1>No collection needs English now.</h1></div>);
  });

  review.get("/flag", async c => {
    const lang = c.req.query("lang");
    if (!lang) return c.redirect("/review/flags", 303);
    const skip = (c.req.queries("skip") ?? []).slice(-20), person = c.var.person!.id;
    const offer = await nextFlag(c.env.DB, c.env.SCANS, person, lang, skip);
    const state = !offer ? await c.env.DB.prepare(`SELECT count(*) AS total,
        count(*) FILTER (WHERE ${flagEligible}) AS eligible
      FROM flags f JOIN english e ON e.id = f.round JOIN projects j ON j.id = f.collection
      WHERE f.status = 'open' AND f.third IS NOT NULL AND f.language = ?2 AND j.state = 'open' AND e.pages IS NOT NULL AND ${englishSourceUnchanged}`)
      .bind(person, lang).first<{ total: number; eligible: number }>() : null;
    return reviewPage(c, offer ? flagContent(offer, lang, skip) : <div class="state-card"><h1>{state && state.total > 0 && state.eligible === 0
      ? "These flags are on work your agents did. Someone else decides them."
      : "No more flags for you in this language now."}</h1></div>, { toast: flagToast(c), reference: offer?.flag.passage });
  });

  review.post("/flag", ...postGuards, async c => {
    const fields = await c.req.parseBody({ all: true });
    const { flag, decision, answer, text } = fields;
    const lang = typeof fields.lang === "string" ? fields.lang : "";
    const skips = Array.isArray(fields.skip) ? fields.skip : [fields.skip];
    const skip = skips.filter((value): value is string => typeof value === "string").slice(-20);
    const next = flagUrl(lang, skip);
    const refuse = async (reason: string) => {
      if (reason === "bad_answer" && answer === "text" && typeof text === "string"
        && typeof flag === "string" && typeof decision === "string" && lang) {
        // Recheck ownership, language, rights and open state before showing the same flag again.
        const offer = await nextFlag(c.env.DB, c.env.SCANS, c.var.person!.id, lang, [], flag);
        if (offer) return reviewPage(c, flagContent(offer, lang, skip, { text, decision }), { toast: refusalToast(reason), status: 422, reference: offer.flag.passage });
      }
      return c.redirect(next + "&refused=" + reason, 303);
    };
    if (typeof flag !== "string" || !flag || typeof decision !== "string" || !lang
      || (answer !== "a" && answer !== "b" && answer !== "arbiter" && answer !== "text")
      || (answer === "text" && typeof text !== "string")) return refuse("bad_answer");
    try {
      const result = await decideFlag(c.env.DB, { flag, decision, person: c.var.person!.id, lang, answer,
        text: answer === "text" ? text as string : undefined });
      return result.status === "decided" ? c.redirect(next + "&done=" + answer, 303) : refuse(result.reason);
    } catch (error) {
      if (error instanceof TypeError && error.message === "bad_answer") return refuse("bad_answer");
      throw error;
    }
  });
}
