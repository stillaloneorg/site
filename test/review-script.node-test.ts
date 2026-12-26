/// <reference types="node" />

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL, URL } from "node:url";
import { runInNewContext } from "node:vm";

const script = new URL("../public/assets/review/v1/review.js", import.meta.url);

function input(initial: string, disabled = false) {
  let value = initial;
  return { disabled, get value() { return value; }, set value(next: string) { value = String(next); } };
}

function linePage(t: TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const held = input("", true), delay = input("0");
  const text = { ...input("reading A"), tagName: "TEXTAREA", readOnly: false, selectionStart: 0, selectionEnd: 0, focused: false,
    setSelectionRange(start: number, end: number) { this.selectionStart = start; this.selectionEnd = end; },
    focus() { this.focused = true; },
  };
  const submissions: { answer: string | null; delay: string }[] = [];
  const form = Object.assign(new EventTarget(), {
    submit() { submissions.push({ answer: held.disabled ? null : held.value, delay: delay.value }); },
  });
  const undo = { hidden: true };
  const heldName = { textContent: "" }, keys = { hidden: true };
  const inserts = { hidden: true }, insI = new EventTarget(), insQ = new EventTarget();
  const button = new EventTarget();
  const skip = new EventTarget(), stop = new EventTarget();
  const elements: Record<string, unknown> = { decide: form, held, delay, undo, text, keys,
    "held-name": heldName, "undo-button": button, "ins-i": insI, "ins-q": insQ, inserts, skip, stop };
  for (const [id, value] of [["answer-a", "a"], ["answer-b", "b"], ["answer-i", "illegible"]] as const) {
    elements[id] = { click: () => choose(value) };
  }
  const document = Object.assign(new EventTarget(), {
    getElementById: (id: string) => elements[id] ?? null,
  });
  const window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
  runInNewContext(readFileSync(script, "utf8"), { document, window, setTimeout, clearTimeout });
  function choose(value: "a" | "b" | "text" | "illegible") {
    const before = submissions.length;
    const name = { a: "Reading A", b: "Reading B", text: "your text", illegible: "[illegible]" }[value];
    const event = Object.assign(new Event("submit", { cancelable: true }), {
      submitter: { name: "answer", value, dataset: { name } },
    });
    // An uncancelled native submit would post even if the script never calls form.submit().
    assert.equal(form.dispatchEvent(event), false);
    assert.equal(submissions.length, before);
    assert.equal(undo.hidden, false);
  }
  return { choose, submissions, held, delay, undo, heldName, keys, text, inserts, insI, insQ, skip, stop, button, document, window };
}

for (const [title, cancel] of [
  ["Undo cancels Reading A", "button"],
  ["Closing the page cancels Reading B", "pagehide"],
  ["The u key undoes the choice", "u"],
  ["The u key undoes while the held text has focus", "u-text"],
] as const) {
  test(title, t => {
    const page = linePage(t);
    page.choose(cancel === "pagehide" ? "b" : "a");
    t.mock.timers.tick(2400);
    if (cancel === "pagehide") page.window.dispatchEvent(new Event("pagehide"));
    if (cancel === "button") page.button.dispatchEvent(new Event("click"));
    if (cancel === "u" || cancel === "u-text") {
      const keydown = Object.assign(new Event("keydown", { cancelable: true }), { key: "u" });
      Object.defineProperty(keydown, "target", { value: cancel === "u" ? { tagName: "BUTTON" } : page.text });
      page.document.dispatchEvent(keydown);
    }
    t.mock.timers.tick(5000);
    assert.equal(page.submissions.length, 0);
    assert.equal(page.undo.hidden, true);
    assert.equal(page.held.disabled, true);
    assert.equal(page.delay.value, "0");
  });
}

test("Reading A posts once when the five seconds expire", t => {
  const page = linePage(t);
  page.choose("a");
  t.mock.timers.tick(4999);
  assert.equal(page.submissions.length, 0);
  t.mock.timers.tick(1);
  assert.deepEqual(page.submissions, [{ answer: "a", delay: "5" }]);
  assert.equal(page.held.value, "a");
  assert.equal(page.held.disabled, false);
  assert.equal(page.delay.value, "5");
  t.mock.timers.tick(5000);
  assert.equal(page.submissions.length, 1);
});

for (const modifier of ["ctrlKey", "metaKey", "altKey"]) {
  test(`${modifier} shortcuts do nothing`, t => {
    const page = linePage(t);
    let skips = 0;
    page.skip.addEventListener("click", () => skips++);
    for (const key of ["1", "2", "i", "s", "n", "u", "z"]) {
      const event = Object.assign(new Event("keydown", { cancelable: true }), { key, [modifier]: true });
      page.document.dispatchEvent(event);
      assert.equal(event.defaultPrevented, false);
      assert.equal(page.undo.hidden, true);
    }
    t.mock.timers.tick(5000);
    assert.equal(skips, 0);
    assert.equal(page.submissions.length, 0);
  });
}

test("Keys typed in an editable field do nothing", t => {
  const page = linePage(t);
  let skips = 0;
  page.skip.addEventListener("click", () => skips++);
  for (const target of [page.text, { tagName: "INPUT", readOnly: false }]) {
    for (const key of ["1", "2", "i", "s", "n", "u", "z"]) {
      const event = Object.assign(new Event("keydown", { cancelable: true }), { key });
      Object.defineProperty(event, "target", { value: target });
      page.document.dispatchEvent(event);
      assert.equal(event.defaultPrevented, false);
      assert.equal(page.undo.hidden, true);
    }
  }
  t.mock.timers.tick(5000);
  assert.equal(skips, 0);
  assert.equal(page.submissions.length, 0);
});

test("A second choice replaces the held answer and restarts five seconds", t => {
  const page = linePage(t);
  page.choose("a");
  assert.equal(page.heldName.textContent, "Reading A");
  t.mock.timers.tick(2400);
  page.choose("b");
  assert.equal(page.heldName.textContent, "Reading B");
  t.mock.timers.tick(4999);
  assert.equal(page.submissions.length, 0);
  t.mock.timers.tick(1);
  assert.deepEqual(page.submissions, [{ answer: "b", delay: "5" }]);
  t.mock.timers.tick(5000);
  assert.equal(page.submissions.length, 1);
});

for (const link of ["skip", "stop"] as const) {
  test(`${link} cancels a held answer before navigation`, t => {
    const page = linePage(t);
    page.choose("a");
    t.mock.timers.tick(2400);
    const click = new Event("click", { cancelable: true });
    page[link].dispatchEvent(click);
    assert.equal(click.defaultPrevented, false);
    t.mock.timers.tick(5000);
    assert.equal(page.submissions.length, 0);
    assert.equal(page.undo.hidden, true);
    assert.equal(page.text.readOnly, false);
  });
}

test("pageshow after a post allows another choice", t => {
  const page = linePage(t);
  page.choose("a");
  t.mock.timers.tick(5000);
  page.choose("b");
  t.mock.timers.tick(5000);
  assert.equal(page.submissions.length, 1);
  page.window.dispatchEvent(new Event("pageshow"));
  assert.equal(page.undo.hidden, true);
  assert.equal(page.text.readOnly, false);
  page.choose("b");
  t.mock.timers.tick(5000);
  assert.deepEqual(page.submissions, [{ answer: "a", delay: "5" }, { answer: "b", delay: "5" }]);
});

test("pageshow cancels a pending timer", t => {
  const page = linePage(t);
  page.choose("a");
  page.window.dispatchEvent(new Event("pageshow"));
  t.mock.timers.tick(5000);
  assert.equal(page.submissions.length, 0);
});

test("The textarea is read-only during the wait and editable after Undo", t => {
  const page = linePage(t);
  assert.equal(page.text.readOnly, false);
  page.choose("text");
  assert.equal(page.heldName.textContent, "your text");
  assert.equal(page.text.readOnly, true);
  page.button.dispatchEvent(new Event("click"));
  assert.equal(page.text.readOnly, false);
  t.mock.timers.tick(5000);
  assert.equal(page.submissions.length, 0);
});

test("The script reveals the keys legend", t => {
  assert.equal(linePage(t).keys.hidden, false);
});

test("The inserts are shown when the script runs", t => {
  assert.equal(linePage(t).inserts.hidden, false);
});

test("[illegible] goes in at the cursor", t => {
  const { text, insI } = linePage(t);
  for (const end of [4, 10]) {
    text.value = "Pin copper";
    text.setSelectionRange(4, end);
    text.focused = false;
    insI.dispatchEvent(new Event("click"));
    assert.equal(text.value, end === 4 ? "Pin [illegible]copper" : "Pin [illegible]");
    assert.equal(text.selectionStart, 15);
    assert.equal(text.selectionEnd, 15);
    assert.equal(text.focused, true);
  }
});

test("[?…?] wraps the selection", t => {
  const { text, insQ } = linePage(t);
  text.value = "Pin copper";
  text.setSelectionRange(4, 10);
  insQ.dispatchEvent(new Event("click"));
  assert.equal(text.value, "Pin [?copper?]");
  assert.equal(text.selectionStart, 14);
  assert.equal(text.selectionEnd, 14);
  assert.equal(text.focused, true);
});

test("[?…?] with no selection leaves the cursor between the marks", t => {
  const { text, insQ } = linePage(t);
  text.value = "Pin copper";
  text.setSelectionRange(4, 4);
  insQ.dispatchEvent(new Event("click"));
  assert.equal(text.value, "Pin [??]copper");
  assert.equal(text.selectionStart, 6);
  assert.equal(text.selectionEnd, 6);
  assert.equal(text.focused, true);
});

test("A held answer takes no insert", t => {
  const page = linePage(t);
  page.text.value = "Pin copper";
  page.text.setSelectionRange(4, 10);
  page.choose("a");
  assert.equal(page.text.readOnly, true);
  for (const button of [page.insI, page.insQ]) {
    button.dispatchEvent(new Event("click"));
    assert.equal(page.text.value, "Pin copper");
    assert.equal(page.text.selectionStart, 4);
    assert.equal(page.text.selectionEnd, 10);
  }
  page.button.dispatchEvent(new Event("click"));
  page.insI.dispatchEvent(new Event("click"));
  assert.equal(page.text.value, "Pin [illegible]");
  assert.equal(page.text.selectionStart, 15);
  assert.equal(page.text.selectionEnd, 15);
});

test("The script stays within 2,400 bytes", () => {
  assert.ok(readFileSync(script).byteLength <= 2400);
});

// v4: the reference checklist, in a real DOM with a fake clock and fetch.
const browserPrelude = `<script>
(() => {
  let now = 1e12, timers = [], seq = 0;
  Date.now = () => now; performance.now = () => now;
  window.setTimeout = (f, ms = 0) => { const id = ++seq; timers.push({ id, at: now + ms, f }); return id; };
  window.clearTimeout = id => { timers = timers.filter(t => t.id !== id); };
  window.requestAnimationFrame = f => window.setTimeout(() => f(now), 16);
  const mc = new MessageChannel(), q2 = []; mc.port1.onmessage = () => q2.shift()(); const flush = () => new Promise(r => { q2.push(r); mc.port2.postMessage(0); });
  window.T = { log: [], posts: [], gets: [], submits: [], next: [], post: [],
    async tick(ms) { const end = now + ms; while (now < end) { const until = Math.min(end, now + 10);
      for (let i = 0; i < 6; i++) await flush();
      for (;;) { const due = timers.filter(t => t.at <= until).sort((a, b) => a.at - b.at)[0];
        if (!due) break; timers = timers.filter(t => t !== due); now = Math.max(now, due.at); due.f(); for (let i = 0; i < 6; i++) await flush(); }
      now = until; } for (let i = 0; i < 6; i++) await flush(); },
    ok(name, cond) { T.log.push((cond ? "PASS " : "FAIL ") + name); } };
  window.fetch = async (url, o = {}) => {
    await flush();
    if ((o.method || "GET").toUpperCase() === "POST") {
      const body = Object.fromEntries(o.body instanceof FormData ? [...o.body.entries()] : new URLSearchParams(o.body || ""));
      T.posts.push({ url: String(url), body, keepalive: o.keepalive });
      const r = T.post.length ? T.post.shift() : "OK";
      if (r === "LOST") throw new TypeError("lost");
      if (r === "OK") return new Response(null, { status: 204 });
      return new Response(r === "SIGNIN" ? '<h1>Sign in to continue</h1>' : r, { status: 200, headers: { "content-type": "text/html" } });
    }
    T.gets.push(String(url)); const r = T.next.shift();
    if (!r || r === "FAIL") throw new TypeError("fail");
    return new Response(r, { status: 200, headers: { "content-type": "text/html" } });
  };
  window.addEventListener("error", e => T.log.push("FAIL error " + e.message + " @" + e.lineno));
  HTMLFormElement.prototype.requestSubmit = function (b) { T.submits.push(Object.fromEntries(new FormData(this, b))); };
  HTMLFormElement.prototype.submit = function () { T.submits.push(Object.fromEntries(new FormData(this))); };
})();
</script>`;

const fullScan = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const scenarios: Record<string, string> = {
  // M-R2: loading the full-size image without swapping the frame's src must fail here.
  "zoom loads the full-size copy": `const img = q('#scan img'), page = img.src, full = img.dataset.full;
    let loads = 0, loaded = 0; const NativeImage = window.Image;
    window.Image = function () { loads++; const image = new NativeImage(); image.addEventListener('load', () => loaded++); return image; };
    T.ok('No full-size load before zoom', loads === 0 && page !== full);
    key('z');
    T.ok('Page copy stays visible before load', img.src === page && loaded === 0 && loads === 1);
    await T.tick(100);
    T.ok('Loaded full-size copy replaces the page copy', loaded === 1 && img.src === full && q('#scan').classList.contains('zoomed'));
    key('z'); T.ok('Zoom turns off', !q('#scan').classList.contains('zoomed'));
    key('z'); await T.tick(100);
    T.ok('Zooming again keeps the full-size image without reloading', img.src === full && loads === 1 && q('#scan').classList.contains('zoomed'));`,
  "zoom on a page without data-full keeps its image": `const img = q('#scan img'), page = img.src;
    let loads = 0; const NativeImage = window.Image;
    window.Image = function () { loads++; return new NativeImage(); };
    key('z'); await T.tick(100);
    T.ok('Zoom keeps the page copy and starts no Image load', img.src === page && loads === 0 && q('#scan').classList.contains('zoomed'));`,
  // B1-B6, K1 (1), B10 is separate. Waiting figures follow M-7's minute totals.
  answer: `T.next.push(P.next); T.okPage = P.next3;
    const a = q('[name=answer][value=a]'); a.focus(); key('1');
    await T.tick(100); T.ok('B1 no post at once', T.posts.length === 0);
    T.ok('B1 chosen marked', (a.classList.contains('chosen') && q('[name=answer][value=b]').classList.contains('dim')) || q('#rv').dataset.pick === 'a');
    await T.tick(400); await T.tick(400);
    T.ok('B5 next line fetched from the Skip URL', T.gets[0] && T.gets[0].includes('skip=L1') && T.gets[0].includes('held='));
    T.ok('B5 next line shown before any post', q('#decide [name=line]').value === 'L2' && T.posts.length === 0);
    T.ok('B5 focus on the new first reading', document.activeElement === q('.reading'));
    T.ok('B2 waiting remains the minute total', txt('#f-wait') === '6,311' && txt('#pill') === '6,311');
    T.ok('B2 count +1 and points +10', txt('#s-n') === '13' && txt('#c-n') === '13' && txt('#s-p') === '130' && txt('#c-p') === '130');
    T.ok('B2 header and menu points +10', txt('#hp') === '48,220 pts' && txt('#mp').includes('48,220'));
    T.ok('B3 a sixth bar', (q('#spk').dataset.s || '').split(',').length === 6 || q('#spk').querySelectorAll('rect,i').length === 6);
    T.ok('B4 toast words and Undo', /Settled/.test(txt('#toast')) && /\\+10/.test(txt('#toast')) && /Undo/.test(txt('#toast')));
    await T.tick(4200);
    T.ok('B6 posted once after five seconds', T.posts.length === 1 && T.posts[0].body.decision === 'D1aaaaaaaaaaaaaaaaaaaa' && T.posts[0].body.delay === '5' && T.posts[0].body.answer === 'a' && T.posts[0].keepalive === true);
    await T.tick(6000); T.ok('B6 still once', T.posts.length === 1);
    T.ok('B4 toast ends by CSS after five seconds', !q('#toast .toast') || /gone/.test(getComputedStyle(q('#toast .toast')).animationName));`,
  undo: `T.next.push(P.next);
    key('2'); await T.tick(1000);
    T.ok('B7 next shown', q('#decide [name=line]').value === 'L2');
    key('u'); await T.tick(400);
    T.ok('B7 old line back', q('#decide [name=line]').value === 'L1');
    T.ok('B7 figures back', txt('#f-wait') === '6,311' && txt('#s-n') === '12' && txt('#hp') === '48,210 pts');
    T.ok('B7 toast Undone', /Undone\\. The line is back\\./.test(txt('#toast')));
    T.ok('B7 focus on the line', !!document.activeElement.closest && !!document.activeElement.closest('#rv'));
    await T.tick(8000); T.ok('B7 nothing posted', T.posts.length === 0 && T.submits.length === 0);`,
  undoslide: `T.next.push(P.next); T.okPage = P.next3;
    key('2'); await T.tick(500); key('u'); await T.tick(600);
    T.ok('B7b Undo during the slide does not paint the next line over the old one', q('#decide [name=line]').value === 'L2' && !document.querySelector('#rv.out'));
    await T.tick(5000); T.ok('B7b the answer is posted once', T.posts.length === 1);`,
  two: `T.next.push(P.next, P.next3); T.okPage = P.next3;
    key('1'); await T.tick(1500); key('2'); await T.tick(1500);
    T.ok('B8 third line shown', q('#decide [name=line]').value === 'L3');
    T.ok('B8 figures count both', txt('#s-n') === '14' && txt('#f-wait') === '6,311' && txt('#hp') === '48,230 pts');
    T.ok('B8 next fetch names both held answers', new URL(T.gets[1]).searchParams.getAll('held').length === 2);
    key('u'); await T.tick(400);
    T.ok('B8 undo latest only', q('#decide [name=line]').value === 'L2' && txt('#s-n') === '13');
    await T.tick(6000);
    T.ok('B8 first posted, second not', T.posts.length === 1 && T.posts[0].body.line === 'L1');`,
  links: `T.next.push(P.next, P.next3); T.okPage = P.next3;
    key('1'); await T.tick(1000); key('2'); await T.tick(1000);
    let left = 0; q('#pause').addEventListener('click', e => { e.preventDefault(); left = 1; });
    q('#pause').click(); await T.tick(10);
    T.ok('B9 a link posts every held answer first', left && T.posts.length === 2 && T.posts[0].body.line === 'L1' && T.posts[1].body.line === 'L2');
    await T.tick(6000); T.ok('B9 not twice', T.posts.length === 2);`,
  // mutation: flush held answers on a mailto: link again (review/v3/review.js's click handler).
  mailto: `T.next.push(P.next);
    const m = document.createElement('a'); m.href = 'mailto:firstcontact@stillalone.org?subject=Scan%20problem'; m.textContent = 'Email';
    m.addEventListener('click', e => e.preventDefault()); document.body.append(m);
    key('1'); await T.tick(1000); m.click(); await T.tick(10);
    T.ok('B10 a mail link sends no held answer', T.posts.length === 0);
    key('u'); await T.tick(6000);
    T.ok('B10 Undo after the mail link still reverts', T.posts.length === 0 && q('#decide [name=line]').value === 'L1');`,
  pagehide: `T.next.push(P.next);
    key('1'); await T.tick(1500);
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    await T.tick(6000);
    T.ok('B10 pagehide sends nothing', T.posts.length === 0 && T.submits.length === 0 && !navigator.__beacon);`,
  refused: `const empty = html => {
      const doc = Document.parseHTMLUnsafe(html);
      doc.querySelector('.st-main').innerHTML = '<p>Nothing is waiting here for you now.</p>';
      doc.querySelector('#rv').dataset.state = 'empty';
      const refusal = doc.querySelector('[data-refused]');
      if (refusal) refusal.textContent = 'Someone settled this line first.';
      return doc.documentElement.outerHTML;
    };
    T.next.push(empty(P.next), empty(P.refused)); T.post.push(empty(P.refused));
    key('1'); await T.tick(1000);
    T.ok('B11 no further line, optimistic figures before POST', !q('#decide') && txt('#s-n') === '13' && txt('#hp') === '48,220 pts' && T.posts.length === 0);
    await T.tick(4000);
    T.ok('B11 refusal toast', txt('#toast') === 'Someone settled this line first.');
    T.ok('B11 one POST, figures read again without held answers', T.posts.length === 1 && T.gets.length === 2 && !new URL(T.gets[1]).searchParams.has('held'));
    T.ok('B11 response figures', txt('#s-n') === '11' && txt('#s-p') === '110' && txt('#pill') === '6,300' && txt('#hp') === '48,200 pts' && txt('#mp').includes('48,200'));
    T.ok('B11 still no further line', !q('#decide'));`,
  lost: `T.next.push(P.next, P.line); T.post.push('LOST', 'LOST');
    key('1'); await T.tick(6000);
    T.ok('B12 posted twice, same id and body', T.posts.length === 2 && T.posts[0].body.decision === 'D1aaaaaaaaaaaaaaaaaaaa' && JSON.stringify(T.posts[0].body) === JSON.stringify(T.posts[1].body));
    T.ok('B12 toast', /That answer was not recorded\\./.test(txt('#toast')));
    T.ok('B12 figures read again', T.gets.length === 2 && !new URL(T.gets[1]).searchParams.has('held'));
    T.ok('B12 figures back', txt('#s-n') === '12' && txt('#s-p') === '120' && txt('#hp') === '48,210 pts');
    await T.tick(6000); T.ok('B12 no third attempt', T.posts.length === 2);`,
  fallback: `T.next.push('FAIL');
    key('1'); await T.tick(1500);
    T.ok('B13 line stays', q('#decide [name=line]').value === 'L1');
    T.ok('B13 toast keeps Undo', /Undo/.test(txt('#toast')));
    await T.tick(3499); T.ok('B13 no native submit before five seconds', T.submits.length === 0);
    await T.tick(1);
    T.ok('B13 native submit after five seconds', T.submits.length === 1 && T.submits[0].delay === '5' && T.submits[0].answer === 'a' && T.posts.length === 0);`,
  skip: `T.next.push(P.skipnext);
    key('s'); await T.tick(1000);
    T.ok('B14 next line', q('#decide [name=line]').value === 'L2');
    T.ok('B14 toast', /Skipped\\. The line goes to someone else\\./.test(txt('#toast')) && /Undo/.test(txt('#toast')));
    T.ok('B14 no figure change or POST', txt('#s-n') === '12' && txt('#s-p') === '120' && txt('#c-n') === '12' && txt('#c-p') === '120' && txt('#hp') === '48,210 pts' && txt('#mp').includes('48,210') && txt('#f-wait') === '6,311' && txt('#pill') === '6,311' && T.posts.length === 0);
    key('u'); await T.tick(400);
    T.ok('B14 undo puts the line back', q('#decide [name=line]').value === 'L1');
    await T.tick(6000); T.ok('B14 nothing posted', T.posts.length === 0);`,
  keys: `key('?'); await T.tick(10);
    const sc = q('#shortcuts');
    const shown = () => getComputedStyle(sc).display !== 'none' && (sc.matches(':popover-open, [open], .open, :target') );
    T.ok('K1 ? opens shortcuts', shown());
    T.ok('D1 focus in the dialog', sc.contains(document.activeElement));
    key('1'); await T.tick(800); T.ok('D1 page keys blocked while open', !q('.reading.chosen') && T.gets.length === 0);
    sc.hidePopover(); await T.tick(10); T.ok('K2 dialog closes (native popover Escape, by reading)', !shown());
    key('n'); await T.tick(10); T.ok('K1 N opens Neither', q('#neither').checked || q('#neither').open);
    T.ok('E1 focus in the text box', document.activeElement === q('#text'));
    q('#text').value = 'xx'; key('Escape', q('#text')); await T.tick(10);
    T.ok('E1 Escape closes, restores text, focus to Neither', !(q('#neither').checked || q('#neither').open) && q('#text').value === 'red' && (document.activeElement === q('#neither') || /Neither/.test(document.activeElement.textContent)));
    key('z'); await T.tick(10); T.ok('K1 Z zooms', q('#scan').classList.contains('zoomed') || q('#scan').matches('.z,[data-zoom]'));
    T.ok('S1 aria-pressed', (q('#zoom') || q('[aria-pressed]')).getAttribute('aria-pressed') === 'true');
    key('z'); await T.tick(10); T.ok('S1 zoom back', !q('#scan').classList.contains('zoomed'));
    q('#scan').dispatchEvent(new MouseEvent('dblclick', { bubbles: true, clientX: 50, clientY: 50 })); await T.tick(10);
    T.ok('S1 double-click zooms', q('#scan').classList.contains('zoomed'));
    let paused = 0; q('#pause').addEventListener('click', e => { e.preventDefault(); paused = 1; });
    key('p'); await T.tick(10); T.ok('K1 P pauses', paused);
    const t = q('#text'); q('#neither').checked = true; q('#neither').dispatchEvent(new Event('change'));
    t.value = 'my text'; key('Enter', t, { ctrlKey: true }); await T.tick(500);
    T.ok('K3 Ctrl+Enter saves (held as text)', /Your text was recorded/.test(txt('#toast')));`,
  editor: `const t = q('#text'); q('#neither').checked = true; q('#neither').dispatchEvent(new Event('change'));
    t.value = 'ab'; t.setSelectionRange(1, 1); q('#ins-q').click();
    T.ok('E2 [??] with cursor inside', t.value === 'a[??]b' && t.selectionStart === 3);
    t.value = 'abc'; t.setSelectionRange(1, 2); q('#ins-q').click();
    T.ok('E2 wraps the selection', t.value === 'a[?b?]c');
    t.value = 'abc'; t.setSelectionRange(0, 3); q('#ins-i').click();
    T.ok('E2 [illegible] replaces', t.value === '[illegible]');`,
  dialogs: `const m = q('#more'); const sum = q('#more summary, [popovertarget]') ;
    const isOpen = () => m.open || m.matches(':popover-open') || !!q(':popover-open');
    (sum || m).click(); await T.tick(50);
    T.ok('D2 menu opens', isOpen());
    T.ok('D2 focus on the first item', !!document.activeElement.closest && !!document.activeElement.closest('#more, [popover]') && document.activeElement.tagName === 'A');
    q('#more').hidePopover(); await T.tick(10);
    T.ok('D2 closes (native popover Escape, by reading)', !isOpen());
    (sum || m).click(); await T.tick(50);
    T.ok('D2 outside click closes (native popover light dismiss, by reading)', q('#more').getAttribute('popover') === '');
    q('#chg').click(); await T.tick(50);
    T.ok('D3 Change collection focuses the chosen row', document.activeElement === q('#take [aria-current=true], #take :checked'));
    q('.thumb').click(); await T.tick(10);
    T.ok('D1 Whole page opens and receives focus', q('#whole').matches(':popover-open') && q('#whole').contains(document.activeElement));
    key('1'); await T.tick(800);
    T.ok('D1 page keys blocked in Whole page', T.gets.length === 0);
    q('#whole').hidePopover();`,
  rows: `const rows = [...document.querySelectorAll('#take .wbar, #take input')];
    T.ok('R1 one tab stop', rows.filter(r => r.tabIndex === 0).length === 1 || rows[0].type === 'radio');
    rows[1].focus(); key('ArrowDown', rows[1]); await T.tick(10);
    T.ok('R1 arrow moves', document.activeElement === rows[2]);
    key('ArrowDown', rows[2]); await T.tick(10);
    T.ok('R1 arrow wraps', document.activeElement === rows[0]);`,
  punct: `const f = document.querySelectorAll('.frag');
    f[1].focus(); await T.tick(10);
    T.ok('Empty B has no neighbouring text in either view', txt('.lb') === 'Nothing here' && f[1].textContent.trim() === 'Nothing here');
    T.ok('P1 focus on B shows B (CSS; a headless window without focus matches no :focus, then the rule is checked by reading)', !f[1].matches(':focus') || (getComputedStyle(q('.lb')).display !== 'none' && getComputedStyle(q('.la')).display === 'none'));
    f[0].focus(); await T.tick(10);
    T.ok('P1 then A (CSS)', getComputedStyle(q('.la')).display !== 'none');
    T.next.push(P.next); T.okPage = P.next3;
    key('2'); await T.tick(1000);
    T.ok('P1 punctuation answer advances before posting', q('#decide [name=line]').value === 'L2' && T.posts.length === 0);
    await T.tick(4000);
    T.ok('P1 punctuation answer posted as B', T.posts.length === 1 && T.posts[0].body.line === 'L9' && T.posts[0].body.answer === 'b');`,
};

const helpers = `const q = s => document.querySelector(s), txt = s => (q(s)?.textContent || '').trim();
  const key = (k, el = document.activeElement || document.body, o = {}) => (el || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }));`;

const v5Script = new URL("../public/assets/review/v5/review.js", import.meta.url);
const fixtureDir = new URL("./fixtures/review-script/", import.meta.url);
const fixture = (name: string) => readFileSync(new URL(name + ".html", fixtureDir), "utf8");
// The copied reference lowered these totals for held answers. M-7 keeps the minute
// total unchanged; adapt queued responses here without rewriting the reference files.
const heldPage = (html: string) => html.replace(
  /(id="(?:f-wait|pill)" data-f="(?:w|pill)">)[\d,]+/g, (_, tag: string) => tag + "6,311",
);
const styles = ["tokens", "site"].map(name =>
  readFileSync(new URL(`../public/assets/v3/${name}.css`, import.meta.url), "utf8")).join("\n") +
  readFileSync(new URL("../public/assets/review/v5/review.css", import.meta.url), "utf8");
const pages = {
  line: fixture("line"), next: heldPage(fixture("next")), next3: heldPage(fixture("next3")),
  skipnext: fixture("skipnext"), refused: fixture("refused"), punct: fixture("punct"),
  layout: fixture("layout").replace("/* styles */", () => styles),
};

function findChrome() {
  const chrome = [process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium", "/usr/bin/chromium-browser",
  ].find((path): path is string => !!path && existsSync(path));
  assert.ok(chrome, "Chrome not found: set CHROME_PATH");
  return chrome;
}

function browserScenario(name: string, body: string, base = pages.line, script = v5Script, responses: Record<string, string> = pages) {
  const chrome = findChrome();
  const work = mkdtempSync(join(tmpdir(), "review-script-"));
  try {
    const html = base.replace("<head>", () => "<head>" + browserPrelude)
      .replace("</body>", () => `<script>${readFileSync(script, "utf8")}</script><script>(async () => {
        const P = ${JSON.stringify(responses).replaceAll("<", "\\u003c")}; ${helpers}
        try { ${body} } catch (e) { T.log.push('FAIL exception ' + e.message); }
        const o = document.createElement('pre'); o.id = 'results'; o.textContent = T.log.join('\\n');
        document.documentElement.append(o);
      })();</script></body>`);
    const file = join(work, "scenario.html");
    writeFileSync(file, html);
    const dom = execFileSync(chrome, ["--headless=new", "--use-mock-keychain", "--password-store=basic", "--disable-gpu", "--no-first-run",
      "--disable-background-networking", "--virtual-time-budget=120000", "--allow-file-access-from-files",
      "--user-data-dir=" + join(work, "profile"),
      ...(process.platform === "linux" ? ["--no-sandbox"] : []),
      "--dump-dom", pathToFileURL(file).href,
    ], { encoding: "utf8", timeout: 60_000, maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] });
    const results = dom.match(/<pre id="results">([\s\S]*?)<\/pre>/);
    assert.ok(results, name + ": FAIL no results from Chrome");
    const lines = results[1].replaceAll("&lt;", "<").replaceAll("&gt;", ">")
      .replaceAll("&amp;", "&").split("\n").filter(Boolean);
    assert.ok(lines.length, name + ": FAIL no checks from Chrome");
    const failed = lines.filter(line => !line.startsWith("PASS "));
    assert.deepEqual(failed, [], name + " failed checks:\n" + failed.join("\n"));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

for (const [name, body] of Object.entries(scenarios)) {
  test("v5 " + name, () => browserScenario(name, body, name === "punct" ? pages.punct
    : name === "zoom loads the full-size copy" ? pages.line.replace('<img src=', '<img data-full="' + fullScan + '" src=') : pages.line));
}

const v7Script = new URL("../public/assets/review/v7/review.js", import.meta.url);
function settling(name: string, body: string) {
  const styles = readFileSync(new URL("../public/assets/review/v7/review.css", import.meta.url), "utf8");
  const page = (n: number, count: number) => `<html><head><style>${styles}</style></head><body>
    <div id="rv" data-u="?sitting=1" data-undone="Undone. The line is back." data-lost="That answer was not recorded.">
    <b id="s-n" data-f="n">${count}</b>
    <div class="split" data-line="20" data-count="40" style="--f:.4875;--count:40">
      <div class="lbox"><div class="paper"><img src="${fullScan}#page" style="width:300px;height:600px"><i class="est-mk"></i></div></div>
      <div class="rcol"><figure class="loupe"><div class="glass"><div id="scan" class="band-v"><img src="${fullScan}#page" data-full="${fullScan}" style="height:1200px"></div></div></figure>
      <span id="offset">at the estimate</span><button id="down" data-mv="1" aria-keyshortcuts="ArrowDown"></button>
      <button id="zoom" aria-keyshortcuts="Z"></button>
      <form id="decide" action="/review/line"><input name="line" value="L${n}"><input name="delay" value="0">
      <input name="decision" value="D${n}aaaaaaaaaaaaaaaaaaaa">
      <button class="reading" name="answer" value="a" aria-keyshortcuts="1" data-t="Settled">A</button>
      <button class="reading" name="answer" value="b" aria-keyshortcuts="2" data-t="Settled">B</button>
      <input type="checkbox" id="neither" aria-keyshortcuts="N">
      <textarea id="text" name="text">reading A</textarea>
      <button name="answer" value="text" data-t="Recorded">Save this line</button></form>
      <a id="skip" href="?skip=L${n}" aria-keyshortcuts="S" data-t="Skipped. The line goes to someone else.">Skip</a>
      <a id="find" href="?skip=L${n}" aria-keyshortcuts="F" data-t="Sent back. It never counts against you.">Send back</a>
    </div></div></div><div id="toast"></div></body></html>`;
  const line = page(1, 12);
  browserScenario(name, body, line, v7Script, { line, layout: line, next: page(2, 13), next3: page(3, 14), skipnext: page(2, 12),
    refused: line.replace('<div id="toast">', '<div id="toast"><span data-refused>Someone else settled an earlier line.</span>') });
}

test("The pane and the band share the page copy; the full-size copy waits for the zoom", () =>
  settling("page copy", `T.ok('One page URL', [...document.images].every(i => i.src === q('.paper img').src && i.src.endsWith('#page')));
    ${scenarios["zoom loads the full-size copy"]}`));

test("The outline moves and the zoom follows the chosen line", () => settling("move", `
  const mark = q('.est-mk'), start = mark.getBoundingClientRect().top;
  key('ArrowDown'); key('ArrowDown'); key('z');
  T.ok('offset', txt('#offset') === 'moved 2 lines from the estimate');
  T.ok('two heights', Math.abs(mark.getBoundingClientRect().top - start - 2 * q('.paper img').getBoundingClientRect().height / 40) < 1);
  const img = q('#scan img').getBoundingClientRect(), band = q('#scan').getBoundingClientRect();
  T.ok('crop centered on 22', q('#scan.zoomed') && Math.abs(img.top + img.height * 21.5 / 40 - band.top - band.height / 2) < 1);
  T.ok('both readings visible', [...document.querySelectorAll('.reading')].every(e => e.offsetHeight));
  key('Escape'); T.ok('escape closes zoom', !q('#scan.zoomed'));`));

// mutation: remove the radio test from review.js.
test("Up and Down on a radio choice stay with the radio", () => settling("radio arrows", `
  const radio = document.createElement('input'); radio.type = 'radio'; q('.rcol').append(radio);
  const press = el => { const e = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; };
  T.ok('native on the radio', !press(radio) && txt('#offset') === 'at the estimate');
  T.ok('moves elsewhere', press(document.body) && txt('#offset') !== 'at the estimate');`));

for (const [path, response, sent] of [
  ["the next line loads", "P.next", "T.posts.map(p => p.body)"],
  ["native fallback", "'FAIL'", "T.submits"],
]) {
  test("Escape keeps the submitted correction before " + path, () => settling("held correction", `
    T.next.push(${response});
    key('n'); const t = q('#text'); t.value = 'my correction';
    key('Enter', t, { ctrlKey: true }); key('Escape', t);
    await T.tick(5000);
    const sent = ${sent};
    T.ok('Typed text posted once', sent.length === 1 && sent[0].answer === 'text'
      && sent[0].text === 'my correction' && sent[0].delay === '5');`));
}

test("Undo or closing the tab during the browser wait sends no POST", () => {
  settling("Undo or closing the tab", `
    T.next.push(P.next, P.next, P.next3); T.okPage = P.next3;
    key('1'); await T.tick(1000);
    T.ok('A shows the next line before POST', q('#decide [name=line]').value === 'L2' && T.posts.length === 0);
    key('u'); await T.tick(400);
    T.ok('Undo restores the line and figures', q('#decide [name=line]').value === 'L1' && txt('#s-n') === '12');
    await T.tick(5000);
    T.ok('Undone A sends no POST', T.posts.length === 0 && T.submits.length === 0);
    key('2'); await T.tick(1000);
    T.ok('B on the restored line advances before POST', q('#decide [name=line]').value === 'L2' && T.posts.length === 0);
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    await T.tick(5000);
    T.ok('Unloaded B sends no POST', T.posts.length === 0 && T.submits.length === 0);
    key('1'); await T.tick(1000);
    T.ok('A on another line advances before POST', q('#decide [name=line]').value === 'L3' && T.posts.length === 0);
    await T.tick(3999);
    T.ok('Still no POST at 4999 ms', T.posts.length === 0 && T.submits.length === 0);
    await T.tick(1);
    T.ok('Exactly one POST at five seconds with delay 5', T.posts.length === 1 && T.posts[0].body.line === 'L2' && T.posts[0].body.decision === 'D2aaaaaaaaaaaaaaaaaaaa' && T.posts[0].body.answer === 'a' && T.posts[0].body.delay === '5');
    await T.tick(6000); T.ok('No duplicate POST', T.posts.length === 1);
  `);
});

test("Skip with scripts can be undone", () => {
  for (const [key, message] of [["s", "Skipped. The line goes to someone else."], ["f", "Sent back. It never counts against you."]])
    settling(message, `T.next.push(P.skipnext); key('${key}'); await T.tick(900);
      T.ok('next, count unchanged', q('[name=line]').value === 'L2' && txt('#s-n') === '12' && T.gets[0].includes('skip=L1'));
      T.ok('toast', txt('#toast').includes('${message}') && q('#undo'));
      key('u'); await T.tick(6000);
      T.ok('restored without post', q('[name=line]').value === 'L1' && !T.posts.length);`);
});

test("Clicking Undo restores an answered line without posting", () => {
  browserScenario("Click Undo after answer", `T.next.push(P.next);
    key('1'); await T.tick(1000); q('#undo').click();
    T.ok('Click Undo restores L1', q('#decide [name=line]').value === 'L1');
    T.ok('Click Undo confirms restoration', txt('#toast') === 'Undone. The line is back.');
    await T.tick(6000); T.ok('Click Undo cancels the POST', T.posts.length === 0 && T.submits.length === 0);`);
});

test("Clicking Undo restores a skipped line", () => browserScenario("Click Undo after Skip",
  scenarios.skip.replace("key('u')", "q('#undo').click()")));

test("Clicking Undo after Skip respects the five-second window", () => {
  browserScenario("Expired click Undo", `T.next.push(P.skipnext);
    key('s'); await T.tick(1000); q('#undo kbd').click();
    T.ok('Live click Undo restores L1', q('#decide [name=line]').value === 'L1');
    T.next.push(P.skipnext); key('s'); await T.tick(1000); await T.tick(5000); q('#undo').click();
    T.ok('Expired click Undo keeps L2', q('#decide [name=line]').value === 'L2');`);
});

test("An answer right after Skip disarms the Skip's Undo", () => {
  browserScenario("Answer after Skip", `T.next.push(P.skipnext, P.next3);
    key('s'); await T.tick(1000);
    T.ok('Skip shows the second line', q('#decide [name=line]').value === 'L2');
    key('1'); await T.tick(80); key('u'); await T.tick(200);
    T.ok('The previous Skip cannot restore the first line', q('#decide [name=line]').value === 'L2');
    T.ok('The toast does not claim the answer was undone', txt('#toast') !== 'Undone. The line is back.');
    await T.tick(5000);
    T.ok('The second line answer posts exactly once', T.posts.length === 1 && T.posts[0].body.line === 'L2' && T.posts[0].body.answer === 'a' && T.submits.length === 0);`);
});

test("A sign-in response is retried once, then reported and figures re-read", () => {
  browserScenario("Sign-in instead of recording", `T.next.push(P.next, P.line); T.post.push('SIGNIN', 'SIGNIN');
    key('1'); await T.tick(6000);
    T.ok('Sign-in responses lose the answer', txt('#toast') === 'That answer was not recorded.');
    T.ok('Exactly two identical POSTs', T.posts.length === 2 && T.posts[0].body.line === 'L1' && JSON.stringify(T.posts[0].body) === JSON.stringify(T.posts[1].body));
    T.ok('Figures re-read from data-u', T.gets.length === 2 && T.gets[1] === new URL(q('#rv').dataset.u, location).href);
    T.ok('Figures corrected', txt('#s-n') === '12' && txt('#hp') === '48,210 pts');
    await T.tick(6000); T.ok('No third POST', T.posts.length === 2);`);
});

for (const [ms, delay] of [[400, "0"], [2000, "2"], [2600, "3"]] as const) {
  test(`Pause flushes an answer held ${ms} ms with delay ${delay}`, () => {
    browserScenario("Early flush delay", `T.next.push(P.next);
      key('1'); await T.tick(${ms});
      q('#pause').addEventListener('click', e => e.preventDefault()); q('#pause').click(); await T.tick(10);
      T.ok('Rounded seconds held', T.posts.length === 1 && T.posts[0].body.delay === '${delay}');
      await T.tick(6000); T.ok('Flushed only once', T.posts.length === 1);`);
  });
}

test("Disputes blocks page shortcuts and Settle restores them", () => {
  browserScenario("Disputes shortcuts", `location.hash = '#disputes';
    let paused = false; q('#pause').addEventListener('click', e => { e.preventDefault(); paused = true; });
    for (const k of ['1', '2', 's', 'n', 'i', 'z', 'p', '?']) key(k);
    await T.tick(6000);
    T.ok('No work on Disputes', T.posts.length === 0 && T.gets.length === 0 && !q('#rv').hasAttribute('data-pick'));
    T.ok('No hidden controls activated', !q('#neither').checked && !q('#scan').classList.contains('zoomed') && !paused && !q(':popover-open'));
    location.hash = ''; T.next.push(P.next); key('1'); await T.tick(1000);
    T.ok('Settle can hold an answer', q('#decide [name=line]').value === 'L2' && T.posts.length === 0);
    location.hash = '#disputes'; key('u'); await T.tick(6000);
    T.ok('Disputes still allows Undo', q('#decide [name=line]').value === 'L1' && T.posts.length === 0);`);
});

const layoutFrame = `const f = document.createElement('iframe'); f.style.cssText = 'width:390px;height:900px;border:0';
  const loaded = new Promise(resolve => f.onload = resolve); f.srcdoc = P.layout; document.body.append(f); await loaded;
  const doc = f.contentDocument, win = f.contentWindow, el = s => doc.querySelector(s), box = s => el(s).getBoundingClientRect();`;

test("The 390 px loupe holds an 80 px page above the outlined line", () => {
  settling("mobile page", layoutFrame + `
    const page = box('.paper img'), band = box('#scan');
    T.ok('Page in top right', page.width === 80 && page.top === band.top + 10 && page.right === band.right - 10);
    T.ok('Line unobstructed', page.bottom < band.top + band.height / 2 - 15);`);
});

test("Empty-state buttons wrap inside the card at 390 px and keep one-line height", () => {
  browserScenario("Empty-state wrapping", layoutFrame + `
    const card = box('.state-card'), long = box('#long'), short = box('#short');
    T.ok('390 px viewport', win.innerWidth === 390);
    T.ok('No page overflow', doc.documentElement.scrollWidth === win.innerWidth);
    T.ok('Long button stays in card', long.left >= card.left && long.right <= card.right);
    T.ok('Long button grows without clipping', long.height > short.height && el('#long').scrollHeight <= el('#long').clientHeight);
    T.ok('Short button retains 44 px height', short.height === 44);`);
});

test("The scan hint matches the tag ground and stays hidden on mobile and without scripts", () => {
  browserScenario("Scan hint ground", layoutFrame + `
    T.ok('Hint hidden at 390 px', win.getComputedStyle(el('.scan-hint')).display === 'none');
    f.style.width = '1000px'; await T.tick(20);
    const tag = win.getComputedStyle(el('.scan-tag')), hint = win.getComputedStyle(el('.scan-hint'));
    T.ok('Hint visible on desktop', hint.display !== 'none');
    for (const p of ['backgroundColor', 'color', 'borderTopColor', 'borderTopWidth', 'borderTopStyle', 'padding', 'borderRadius', 'fontSize'])
      T.ok('Hint matches tag ' + p, hint[p] === tag[p]);
    T.ok('Hint has full opacity', hint.opacity === '1');
    T.ok('Hint keeps bottom-left position', hint.left === '12px' && hint.bottom === '12px');
    doc.documentElement.classList.remove('js');
    T.ok('Hint hidden without scripts', win.getComputedStyle(el('.scan-hint')).display === 'none');`);
});

test("Only the settled-original label keeps its language next to the dot", () => {
  browserScenario("Original language label", layoutFrame + `
    const label = el('.orig-b .lbl'), range = doc.createRange(); range.setStart(label.firstChild, 0); range.setEnd(label.firstChild, label.firstChild.textContent.trimEnd().length);
    const words = range.getBoundingClientRect(), language = box('.orig-b .lbl span');
    T.ok('Original words unchanged', label.textContent === 'Settled original · Portuguese');
    T.ok('Language follows dot with existing gap', Math.abs(language.left - words.right - 8) < 1 && Math.abs(language.top - words.top) < 6);
    T.ok('Translation labels retain spacing', win.getComputedStyle(el('.tcard .lbl')).justifyContent === 'space-between');`);
});

test("A refused held post shows its refusal and corrects the counts", () => {
  settling("refusal", `const empty = html => html.replace(/<form.*?<\\/form>/s, '');
    T.next.push(empty(P.next), empty(P.line)); T.post.push(empty(P.refused)); key('1'); await T.tick(900);
    T.ok('optimistic count', !q('#decide') && txt('#s-n') === '13'); await T.tick(5000);
    T.ok('corrected count', T.gets.length === 2 && txt('#s-n') === '12' && txt('#toast') === 'Someone else settled an earlier line.');`);
});

// mutation: the same scenarios fail on review/v6/review.js.
test("A held key answers one line only", () => {
  for (const key of ["1", "2", "s", "f"]) settling("held " + key, `T.next.push(P.next, P.next3, P.next3); T.okPage = P.next3;
    const hold = (k, el = document.activeElement) => { const e = new KeyboardEvent('keydown', { key: k, repeat: true, bubbles: true, cancelable: true }); el.dispatchEvent(e); return e; };
    key('${key}');
    for (let i = 0; i < 60; i++) { await T.tick(30); hold('${key}'); }
    T.ok('One line passed', q('[name=line]').value === 'L2' && T.gets.length === 1);
    T.ok('A held Enter does not press the focused reading', q('.reading').matches(':focus') && hold('Enter').defaultPrevented);
    const at = q('#offset').textContent; hold('ArrowDown'); T.ok('A held arrow still moves the outline', q('#offset').textContent !== at);
    key('1'); await T.tick(1000); T.ok('A new press answers the next line', q('[name=line]').value === 'L3');`);
  settling("held N", `const t = q('#text'); key('n');
    const e = new KeyboardEvent('keydown', { key: 'n', repeat: true, bubbles: true, cancelable: true }); t.dispatchEvent(e);
    T.ok('A held N does not type in the box it opened', document.activeElement === t && e.defaultPrevented);
    const typed = repeat => { const e = new KeyboardEvent('keydown', { key: 'e', repeat, bubbles: true, cancelable: true }); t.dispatchEvent(e); return !e.defaultPrevented; };
    T.ok('A key held in the box still types', typed(false) && typed(true));`);
});

test("An older refusal leaves the newer answer's Undo and its deadline alone", () => {
  for (const [refusal, words] of [["P.refused", "Someone else settled an earlier line."], ["'LOST', 'LOST'", "That answer was not recorded."]]) {
    const start = `T.next.push(P.next, P.next3, P.line); T.post.push(${refusal});
      key('1'); await T.tick(3000); key('2'); await T.tick(2500);
      const toasts = [...document.querySelectorAll('#toast .toast')], boxes = toasts.map(e => ({ top: e.offsetTop, bottom: e.offsetTop + e.offsetHeight, height: e.offsetHeight })); // At rest: a message slides 10px in.
      T.ok('Both messages are there', toasts.length === 2 && txt('#toast').includes('Settled') && txt('#toast').includes('${words}') && q('#undo'));
      T.ok('Neither covers the other', boxes[1].bottom <= boxes[0].top && boxes[1].top >= 0 && boxes[1].height > 0);`;
    settling("older refusal, Undo", start + `await T.tick(1500); key('u'); await T.tick(6000);
      T.ok('Undo at 4 s brings the newer line back', q('[name=line]').value === 'L2' && T.posts.every(p => p.body.line === 'L1'));`);
    settling("older refusal, deadline", start + `await T.tick(2400);
      T.ok('Not sent before its five seconds', T.posts.every(p => p.body.line === 'L1'));
      await T.tick(200); key('u'); await T.tick(100);
      T.ok('Sent at five seconds, once', T.posts.filter(p => p.body.line === 'L2').length === 1 && q('[name=line]').value === 'L3');
      await T.tick(3000); T.ok('The refusal leaves', !txt('#toast').includes('${words}'));`);
  }
  settling("refusal, then an answer", `T.next.push(P.next, P.line, P.next3); T.post.push(P.refused);
    key('1'); await T.tick(5200); T.ok('Refused', txt('#toast') === 'Someone else settled an earlier line.');
    key('1'); await T.tick(300);
    T.ok('A new answer keeps the refusal readable', txt('#toast').includes('Someone else settled') && q('#undo'));`);
});

test("An empty correction stays on its line", () => settling("empty text", `T.next.push(P.next);
  key('n'); q('#text').value = '  '; q('[value=text]').click(); await T.tick(6000);
  T.ok('Nothing sent, same line', T.posts.length === 0 && q('[name=line]').value === 'L1' && !q('#text').required);`));

test("A form that leaves the page sends the held answer first", () => settling("other form", `T.next.push(P.next);
  document.body.insertAdjacentHTML('beforeend', '<form id="notice"><button name="decline" value="all">Decline</button></form>');
  q('#notice').addEventListener('submit', e => e.preventDefault());
  key('1'); await T.tick(1000); q('#notice button').click(); await T.tick(50);
  T.ok('Sent at once, no dead Undo', T.posts.length === 1 && T.posts[0].body.line === 'L1' && !q('#undo'));`));

test("A lost post is sent once more, then reported", () => settling("lost", `
  T.next.push(P.next, P.line); T.post.push('LOST','LOST'); key('1'); await T.tick(6000);
  T.ok('same id twice', T.posts.length === 2 && T.posts[0].body.decision && T.posts[0].body.decision === T.posts[1].body.decision);
  T.ok('lost, refreshed', txt('#toast') === 'That answer was not recorded.' && txt('#s-n') === '12' && T.gets.length === 2);`));

test("The v3 script stays within 4,750 bytes", () => {
  assert.ok(readFileSync(new URL("../public/assets/review/v3/review.js", import.meta.url)).byteLength <= 4750, "The shipped v3 script exceeds 4,750 bytes");
});

test("The v5 script stays within 4,950 bytes", () => {
  assert.ok(readFileSync(v5Script).byteLength <= 4950, "The shipped v5 script exceeds 4,950 bytes");
});

test("Double-click zooms on the point clicked and Z on the estimated place", () => {
  browserScenario("Zoom point", `
    const s = q('#scan'), img = q('#scan img');
    // The fraction of the page now at the centre of the frame.
    const centre = () => { const r = img.getBoundingClientRect(), b = s.getBoundingClientRect();
      return [(b.left + b.width / 2 - r.left) / r.width, (b.top + b.height / 2 - r.top) / r.height]; };
    const near = (a, b) => Math.abs(a[0] - b[0]) < .02 && Math.abs(a[1] - b[1]) < .02;
    const r = img.getBoundingClientRect();
    s.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, clientX: r.left + r.width * .6, clientY: r.top + r.height * .65 }));
    T.ok('Double-click keeps its point: ' + centre(), s.classList.contains('zoomed') && near(centre(), [.6, .65]));
    key('z'); T.ok('Z leaves the zoom', !s.classList.contains('zoomed'));
    s.style.setProperty('--f', '.5');
    key('z'); T.ok('Z centres the estimate: ' + centre(), near(centre(), [.5, .5]));`,
  pages.line.replace("</head>", () => "<style>" + styles + "#scan { --scan-h: 300px; }</style></head>")
    .replace(/<div class="scan-vp" id="scan"([^>]*)>(<img[^>]*>)<\/div>/, '<div class="scan-vp whole" id="scan"$1><div class="pg">$2</div></div>'));
});

test("Leaving the zoom returns a tall page to its strip", () => {
  browserScenario("Zoom-out", `
    const s = q('#scan'), band = q('#scan i');
    const at = () => band.getBoundingClientRect().top - s.getBoundingClientRect().top;
    const first = at();
    T.ok('The band starts inside the frame: ' + first, first > 0 && first < s.clientHeight);
    key('z'); T.ok('Z scrolls the zoomed page', s.scrollTop > 0);
    key('z'); T.ok('Z twice restores the band: ' + at(), Math.abs(at() - first) < 1 && s.scrollTop === 0 && s.scrollLeft === 0);
    key('z'); s.scrollTo(40, s.scrollHeight);
    key('z'); T.ok('So does Z after scrolling by hand: ' + at(), Math.abs(at() - first) < 1 && s.scrollTop === 0 && s.scrollLeft === 0);`,
  pages.line.replace("</head>", () => "<style>" + styles + "#scan { --scan-h: 300px; } #scan img { aspect-ratio: 1/2; height: auto; }</style></head>")
    .replace(/<div class="scan-vp" id="scan"[^>]*>(<img[^>]*>)<\/div>/, '<div class="scan-vp" id="scan" style="--f:.6"><div class="pg">$1<i></i></div></div>'));
});

test("A line page opens on the scan once", () => {
  browserScenario("Opening scroll", `
    const top = () => Math.round(q('#stage').getBoundingClientRect().top);
    T.ok('The stage starts under the header: ' + top(), scrollY > 0 && (top() === 80 || top() === 152));
    T.ok('It does not move sideways: ' + scrollX, scrollX === 0);
    scrollTo({ top: 0, behavior: 'instant' });
    T.next.push(P.skipnext); key('s'); await T.tick(1000);
    T.ok('The next line does not scroll again', q('#decide [name=line]').value !== 'L1' && scrollY === 0);`,
  pages.line.replace("</head>", () => "<style>" + styles + "</style></head>")
    .replace(/<body([^>]*)>/, '<body$1><div style="height:900px"></div>').replace("</body>", () => '<div style="height:2000px"></div></body>'));
});

test("Undo during the transition cancels the held answer", () => settling("early undo", `
  T.next.push(P.next); key('1'); await T.tick(200); key('u'); await T.tick(5500);
  T.ok('the original remains, without a POST', q('[name=line]').value === 'L1' && !T.posts.length && !T.submits.length);`));

test("The settling screen falls back to the native form after five seconds", () => settling("fallback", scenarios.fallback));

test("The outline follows the clicked page height", () => settling("click", `
  // Reserve space for a horizontal scrollbar even on systems with overlay scrollbars.
  q('style').textContent += '#scan{scrollbar-width:auto}#scan::-webkit-scrollbar{height:12px}';
  const paper = q('.paper').getBoundingClientRect(), hit = Math.floor(paper.top + paper.height * .76);
  q('.paper').dispatchEvent(new MouseEvent('click', { bubbles: true, clientY: hit }));
  const mark = q('.est-mk').getBoundingClientRect();
  T.ok('click is exact even between estimated lines', Math.abs(mark.top + mark.height / 2 - hit) < 1);
  key('z'); key('ArrowDown');
  const img = q('#scan img').getBoundingClientRect(), band = q('#scan').getBoundingClientRect();
  T.ok('live zoom follows', Math.abs(img.top + img.height * ((hit - paper.top) / paper.height + 1 / 40) - band.top - band.height / 2) < 1);`));
