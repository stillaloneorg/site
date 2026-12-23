/// <reference types="node" />

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, type TestContext } from "node:test";
import { URL } from "node:url";
import { runInNewContext } from "node:vm";

const script = readFileSync(new URL("../public/assets/agents/v2/pair.js", import.meta.url), "utf8");

function openPage(t: TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const heading = { lastChild: { data: "Waiting for your agent" } }, text = { textContent: "desk collects its key" };
  const classes: string[] = [], asked: string[] = [];
  const root = { dataset: { agent: "a-1", name: "desk", state: "waiting" }, classList: { add: (name: string) => classes.push(name) },
    querySelector: (selector: string) => selector === "h1" ? heading : text };
  const document = Object.assign(new EventTarget(), { hidden: false, title: "", querySelector: () => root });
  const page = { reply: { state: "waiting" } as object, status: 200 };
  runInNewContext(script, { document, setTimeout, clearTimeout, encodeURIComponent, fetch: async (url: string) => {
    asked.push(url);
    return { ok: page.status === 200, status: page.status, json: async () => page.reply };
  } });
  async function wait(asks: number, ms = 3000) {
    for (let i = 0; i < asks; i++) {
      t.mock.timers.tick(ms);
      await new Promise(resolve => setImmediate(resolve));
    }
  }
  return { page, root, heading, text, classes, asked, document, wait };
}

test("The script follows the agent until its first document is sent and stops", async t => {
  const { page, root, heading, text, asked, document, wait } = openPage(t);
  await wait(1);
  assert.deepEqual(asked, ["/pair/state?agent=a-1"]);
  assert.equal(text.textContent, "desk collects its key");
  page.reply = { state: "connected" };
  await wait(1);
  assert.deepEqual([root.dataset.state, heading.lastChild.data, text.textContent],
    ["connected", "Connected", "desk has its key and is asking for its first document."]);
  page.reply = { state: "reading", pages: 1, collection: "Lanterns" };
  await wait(1);
  assert.deepEqual([heading.lastChild.data, text.textContent, document.title],
    ["Reading its first document", "desk is reading 1 page from Lanterns.", "Reading its first document · Still Alone"]);
  page.reply = { state: "sent" };
  await wait(4);
  assert.equal(asked.length, 4);
  assert.deepEqual([root.dataset.state, heading.lastChild.data, text.textContent],
    ["sent", "First document sent", "desk has sent its first document. Follow the rest on your Dashboard."]);
});

test("A long first document is asked for less often, then the page points to the Dashboard", async t => {
  const { page, text, classes, asked, wait } = openPage(t);
  page.reply = { state: "reading", pages: 30, collection: "Lanterns" };
  await wait(60);
  assert.equal(asked.length, 60);
  await wait(4);
  assert.equal(asked.length, 60);
  await wait(45, 15000);
  assert.equal(asked.length, 100);
  assert.deepEqual(classes, ["is-stopped"]);
  assert.equal(text.textContent, "desk is still on its first document. Follow it on your Dashboard.");
});

test("The script pauses in a hidden tab and gives up after 3 minutes of asking", async t => {
  const { text, classes, asked, document, wait } = openPage(t);
  document.hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  await wait(5);
  assert.equal(asked.length, 0);
  document.hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  await wait(59);
  assert.deepEqual(classes, []);
  await wait(4);
  assert.equal(asked.length, 60);
  assert.deepEqual(classes, ["is-stopped"]);
  assert.equal(text.textContent, "Still waiting. Check that your agent is running, then ask it for a new link.");
});

test("A missing agent stops the script", async t => {
  const { page, asked, wait } = openPage(t);
  page.status = 404;
  await wait(3);
  assert.equal(asked.length, 1);
});
