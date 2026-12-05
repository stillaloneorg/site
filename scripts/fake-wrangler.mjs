import assert from "node:assert/strict";
import { appendFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const args = process.argv.slice(2);
assert.equal(args[0], "d1");
assert.equal(args[1], "execute");
assert.deepEqual(args.slice(3, 8), ["--env", args[4], "--remote", "--json", "--command"]);
assert.equal(args[2], `stillalone-${args[4]}`);
assert.equal(args.length, 9);
appendFileSync(process.env.FAKE_D1_CALLS, JSON.stringify(args) + "\n");
const database = new DatabaseSync(process.env.FAKE_D1, { readOnly: true });
try {
  const results = database.prepare(args[8]).all();
  process.stdout.write(JSON.stringify([{ results, success: true }]));
} finally {
  database.close();
}
