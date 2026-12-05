## Veredito: aprovado com mudanças

The batch guards, the shared end key, and the reading key fit `write` and `recordReading`. Fix the return report, close the send retry gap, and cut the future-facing fields.

Q1. YES. D-5 steps 4 and 7 look up `attempt:<agent>:<attempt>`, which is what `recordReading` stores: `attempt:${attempt}` with that prefixed attempt (`reading.ts:35`). A second call hits `write.ts:6-7` and the batch does not run, so the first receipt comes back and no second reading is inserted. Also run the `<id>:ended` write when those receipts exist and the lease is still open. Step 4 returns before step 8, so a crash after the last page answers `received` and leaves the lease open; the next ask is `lease_held`.

Q2. YES. `write.ts:5` matches `(kind, idem_key)` only. `reading.ts:35` does not add the agent. Two agents reusing one client attempt id share one `work` row, and the later caller receives the earlier receipt. The prefix is required. Also reject a repeated attempt id inside one send (D-5 step 2): the key has no page, so two pages with the same attempt collapse to one receipt.

Q3. NO. Each ask uses a fresh `<id>:taken`, so the lookup in `write` does not collapse the two calls. The open-lease tests sit inside the batch (D-4 step 5), and a D1 batch is one transaction on a single writer (D-1). The second transaction sees the first lease, stores a NULL idem_key, and aborts.

Q4. YES. Submitted, returned, and expired all use kind `lease` and `<id>:ended` (D-2). `UNIQUE(kind, idem_key)` plus the BEFORE INSERT trigger leave one row. The later `write` returns that row (`write.ts:6-7`, `13-14`) and does not insert another action.

Q5. YES. Return reads the lease, then calls `write` (D-6). If send or the sweep commits `<id>:ended` in between, `write.ts:6-7` returns that receipt and supplies only `{id, at}`. Treating that receipt as success answers `returned` for a `submitted` or `expired` lease. After `write`, read `action` and answer `returned` only when the action is `returned`; otherwise `410 lease_expired`.

Q6. YES. The subquery repeats the partial-index predicate and seeks `collection = p.id` with `ORDER BY opened_at, id LIMIT 1` (D-8). SQLite can prove `units_first_read` applies and walk that collection; `NOT EXISTS` only filters those entries. The outer `units` access is a primary-key lookup. High confidence from the planner rules. I did not run `EXPLAIN QUERY PLAN` in this worktree.

Q7. YES. Cut `kind` and `pass` on the leased reply and `pass` in the taken detail (D-2, D-4). This change has one job; rows 08 and 09 can add them. Cut the second copy of the ask guard on the lease INSERT (D-4 step 5). The event CASE is the first statement, and a NULL key aborts the batch, so the lease row cannot commit alone. Keep `units.holder_url`, both lease indexes, the sweep, and the agent prefix.
