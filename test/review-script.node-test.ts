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
  const submissions: { answer: string | null; delay: string }[] = [];
  const form = Object.assign(new EventTarget(), {
    submit() { submissions.push({ answer: held.disabled ? null : held.value, delay: delay.value }); },
  });
  const undo = { hidden: true, textContent: "Sending in 5 s." };
  const button = new EventTarget();
  const elements: Record<string, unknown> = { decide: form, held, delay, undo, "undo-button": button };
  const document = Object.assign(new EventTarget(), {
    getElementById: (id: string) => elements[id] ?? null,
  });
  const window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
  runInNewContext(readFileSync(script, "utf8"), { document, window, setTimeout, clearTimeout });
  function choose(value: string) {
    const event = Object.assign(new Event("submit", { cancelable: true }), { submitter: { name: "answer", value } });
    // An uncancelled native submit would post even if the script never calls form.submit().
    assert.equal(form.dispatchEvent(event), false);
    assert.equal(submissions.length, 0);
    assert.equal(undo.hidden, false);
  }
  return { choose, submissions, held, delay, undo, button, document, window };
}

for (const [title, cancel] of [
  ["Undo cancels Reading A", "button"],
  ["Closing the page cancels Reading B", "pagehide"],
  ["The u key undoes the choice", "u"],
] as const) {
  test(title, t => {
    const page = linePage(t);
    page.choose(cancel === "pagehide" ? "b" : "a");
    t.mock.timers.tick(2400);
    if (cancel === "pagehide") page.window.dispatchEvent(new Event("pagehide"));
    if (cancel === "button") page.button.dispatchEvent(new Event("click"));
    if (cancel === "u") {
      const keydown = Object.assign(new Event("keydown", { cancelable: true }), { key: "u" });
      Object.defineProperty(keydown, "target", { value: { tagName: "BUTTON" } });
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
