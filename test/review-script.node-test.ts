/// <reference types="node" />

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, type TestContext } from "node:test";
import { URL } from "node:url";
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
