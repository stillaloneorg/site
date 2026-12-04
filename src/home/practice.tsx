import type { Context } from "hono";
import { html, raw } from "hono/html";
import type { AccountEnv } from "../accounts/session";
import { cookieTheme, Shell } from "../design/shell";
import { LineReadings, practiceLines, RuleCards } from "../desk/review";
import { ArtDefs, PracticeCrop, PracticePage, RulePicture } from "./art";

function PracticeLine({ number }: { number: 1 | 2 | 3 }) {
  const example = practiceLines[number - 1], line = [4, 9, 14][number - 1];
  const underline = [[40, 45], [23, 30], [27, 30]][number - 1];
  return <section class="practice-line stage" id={`practiceLine${number}`} data-ref={example.ref} data-right={example.right} hidden>
    <div class="scan" data-ux={(44 + (underline[0] + underline[1]) / 2 * 14.4) / 720} data-uy={158 / 300}>
      <span class="scan-tag">Scan · p001 · line {line}</span>
      <div class="scan-vp">{raw(PracticeCrop({ line: number }).toString().replace('aria-hidden="true"', 'role="img" aria-label="Scan crop of the line with one line above and below"'))}</div>
      <span class="scan-hint">Double-click to zoom</span>
      <div class="scan-tools">
        <button class="tool zoomBtn" type="button" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5M11 8.5v5M8.5 11h5" /></svg><span class="tl">Zoom</span> <kbd>Z</kbd></button>
        <button class="tool wholeBtn" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h8l4 4v14H6z" /><path d="M8.5 13h7" stroke-width="2.6" opacity=".5" /><path d="M8.5 9h5M8.5 17h7" stroke-linecap="round" /></svg><span class="tl">Whole page</span></button>
      </div>
    </div>
    <LineReadings example={example} />
    <div class="qrow">{[["neither", "Neither", "N"], ["cant", "Can't read it", "I"], ["skip", "Skip", "S"]].map(([choice, label, key]) =>
      <button class="qb" type="button" data-q={choice}>{label} <kbd>{key}</kbd></button>)}</div>
    <div class="whyHost" hidden>
      <div class="reason" role="status"><span class="av" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 11v6M12 7.5v.4" /></svg></span><p>{example.why}</p></div>
      <div class="rules-go"><button class="btn btn-primary nextBtn" type="button">Next line</button></div>
    </div>
    <div class="page-art" hidden>{raw(PracticePage({ line: number, whole: true }).toString().replace('aria-hidden="true"', `role="img" aria-label="Page 1, with line ${line} outlined"`))}</div>
  </section>;
}

/** Made-up examples only. The ordinary shell session is the only visitor state. */
export function practice(c: Context<AccountEnv>) {
  const person = c.var.person;
  return c.html(html`<!DOCTYPE html>${<Shell title="Review" theme={cookieTheme(c)} user={person && { handle: "@" + person.handle, points: person.points }}>
    <link rel="stylesheet" href="/assets/review/v2/review.css" />
    <link rel="stylesheet" href="/assets/home/v1/art.css" />
    <link rel="stylesheet" href="/assets/home/v1/practice.css" />
    <div class="review-frame practice-frame">
      <ArtDefs />
      <div class="wrap"><div class="rv-top"><div class="rv-head"><h1>Review</h1><p class="rv-sub">Where a person decides what two readings could not agree on.</p></div></div></div>
      <section class="wrap panel" id="p-settle" aria-labelledby="practiceH"><h2 class="sr-only" id="practiceH">Practice lines</h2>
        <div class="st">
          <aside class="st-left" aria-label="Keys"><div class="sbox"><h3>Keys</h3><dl class="keys">
            <dt><kbd>1</kbd><kbd>2</kbd></dt><dd>Reading A or B</dd>
            <dt><kbd>N</kbd></dt><dd>Neither</dd>
            <dt><kbd>I</kbd></dt><dd>Can't read it</dd>
            <dt><kbd>S</kbd></dt><dd>Skip</dd>
            <dt><kbd>Z</kbd></dt><dd>Zoom the scan</dd>
          </dl></div></aside>
          <div class="st-main">
            <div class="tbar" id="tbar" hidden>
              <a class="ib" href="/" aria-label="Back to Home"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></a>
              <div class="tb-ref"><span class="mono" id="tbRef">{practiceLines[0].ref}</span><span class="coll" id="tbColl">Example page</span></div>
              <span class="who-tag">Practice</span><span class="counter" aria-live="polite" id="pCount">Practice line 1 of 3</span>
              <button class="ib" id="moreBtn" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="moreMenu" aria-label="More"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="18.5" cy="12" r="1.6" /></svg></button>
              <div class="dd" id="moreMenu" hidden><button type="button" data-m="keys">Keyboard shortcuts <kbd>?</kbd></button></div>
            </div>
            <div id="stageWrap">
              <section class="stage" id="rulesScreen"><h3 class="rules-h">Three rules, once per session</h3><p class="rules-sub">About ten seconds a line. One person decides each line, so care matters more than speed.</p>
                <RuleCards pictures={([1, 2, 3] as const).map(rule => <RulePicture rule={rule} />)} />
                <div class="rules-go"><button class="btn btn-primary btn-lg" type="button" id="goBtn" hidden>Start</button><a class="btn btn-primary btn-lg" id="practiceSignIn" href="/sign-in?next=/review">Sign in</a></div>
              </section>
              {([1, 2, 3] as const).map(number => <PracticeLine number={number} />)}
              <section class="state-card stage" id="endScreen" hidden><h2>That is all there is to it.</h2>
                {!person && <p>Sign in with your email to make it count.</p>}
                <div class="btns">{person ? <a class="btn btn-primary" href="/review">Settle a real line</a> : <a class="btn btn-primary" href="/sign-in?next=/review">Sign in</a>}<a class="link-arrow" href="/" style="align-self:center">Back to Home</a></div>
              </section>
            </div>
          </div>
          <aside class="st-right" aria-label="The whole page" style="visibility:hidden"><button class="thumb" id="thumb" type="button" aria-label="Open the whole page"></button><div class="thumb-cap"><span id="thCap">Page 1 of 1</span><span class="mono" id="thLine">line 4</span></div></aside>
        </div>
      </section>
      <div id="ovlHost"></div>
    </div>
    <script defer src="/assets/home/v1/practice.js" />
  </Shell>}`, 200, { "Cache-Control": person ? "private, no-store" : "private, no-cache" });
}
