---
area: be
depends_on: [014, 015]
parallel_with: []
reads: [docs/memory/CONVENTIONS.md, docs/memory/CONTRACTS.md, docs/agents/be.md]
---

# Spec 019: Price lock and supplier period message

## Goal
Stop simultaneous `PUT /api/daily-prices` requests from deadlocking, and fix the doubled word "xưởng Xưởng" in the supplier `PERIOD_CLOSED` message.

Found on a local PostgreSQL 17 through the real server: overlapping batches in a different row order, sent at the same time, deadlocked (`40P01`). 89 of 160 requests answered 500 and wrote nothing.

## Acceptance criteria
- [ ] `shared.ts` exports a second lock function next to `lockSalesAndStatements`, running `SELECT pg_advisory_xact_lock($1)` with the fixed key `12003` (`12001` is the migration's, `12002` the sales and statements one).
- [ ] `savePrices` calls it as the first query after `BEGIN`, before the `DELETE` and the `INSERT`, on the transaction's client. This holds for a batch with only `upserts`, only `removals`, or both. It does not take `12002`.
- [ ] An invalid body still gives 400 without opening a transaction. Responses, codes and rollback of `PUT /api/daily-prices` do not change.
- [ ] The supplier `PERIOD_CLOSED` message puts the statement's `party_name`, unchanged, in brackets after the code: `Ngày 10/12/2026 đã nằm trong bảng kê BK0002 (Xưởng Đạt). Vui lòng chọn ngày thuộc kỳ sau của xưởng.`
- [ ] The customer `PERIOD_CLOSED` message does not change.

## Decisions (Opus's call, override if wrong)
- **One lock for all price writes, not sorted rows.** Sorting the `INSERT` leaves the `DELETE`, whose row lock order the query plan picks. Price writes wait for each other, which is fine with one admin and short batches.
- **A key of its own**, so saving prices never waits for a sale or a statement being closed.
- **No retry on `40P01`.** With the lock, two price writes can no longer wait on each other.
- **The other write paths were checked and stay as they are:**
  - Sales and statements: every write takes `12002` first, so they cannot deadlock each other. They share only foreign-key locks on catalog rows with other writes, and catalog updates do not conflict with those.
  - Login, logout and `user:create`: no crossing lock order found. The only multi-row write is the `DELETE` of sessions, and it scans them in the same order each time.
  - Catalog: one row per request, so not the same way. One rare case remains: two `PATCH` requests that swap two names at the same moment (A to B's name, B to A's name) can deadlock. Reproduced on PostgreSQL 17 in 9 of 36,000 updates in a tight loop. One request then answers 500 instead of 409 `NAME_TAKEN`, and no data is lost. Not worth a lock for one admin.

## Scope
- May edit:
  - `backend/shared.ts` (the lock function)
  - `backend/prices.ts` (`savePrices`: import and call)
  - `backend/sales.ts` (the message in `checkDeadPeriod` only)
  - `tests/be-019-price-lock.test.mjs` (new)
  - `tests/be-015-dead-period.test.mjs`: exactly one assertion, line 95, in the test "customer refusal precedes first refused supplier and names use statement snapshots". Only its expected text changes, to `Ngày 05/12/2026 đã nằm trong bảng kê BK0002 (Đạt). Vui lòng chọn ngày thuộc kỳ sau của xưởng.` The customer text in the same test (`const message`, BK0003) stays.
- Must not touch: `backend/migrations/`, other `backend/` files, `frontend/`, `docs/`, other existing tests, `package.json`, `package-lock.json`.
- Out of scope: catalog renames, paging, a version check on sales, frontend wiring.

## Tests (written test-first by the area worker)
Worker commits `test(019)` red first, including the changed line in the 015 test; tests are read-only after that commit.
- `tests/be-019-price-lock.test.mjs`: set up as `tests/be-014-prices.test.mjs` does, and record the queries the transaction client receives, as `tests/be-015-sales.test.mjs` does. For each of the three batch shapes, assert that the first two queries are `BEGIN` and the lock with `[12003]`, that the writes come after, and that `12002` is never taken. For an invalid body, assert that no query reached the client.
- `tests/be-015-dead-period.test.mjs`: line 95 covers the new text. No other test of the text is needed.
- PGlite has one connection, so these tests prove only that the lock comes first inside the transaction, not that the deadlock is gone. The orchestrator reruns the parallel check on a local PostgreSQL afterwards. Say this in `worker_done`; do not claim the deadlock is verified.
- Runner setup: none.

## Contract changes
- `PERIOD_CLOSED`: new text for the supplier period. No endpoint, code or status changes.

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes
- Ask first (via `orca orchestration ask`): new dependencies, schema changes, edits outside scope, a test or contract that looks wrong
- Never: connect to Neon; read, copy or print `.env.local`; run `db:migrate`, `db:check`, `user:create`, `test:live`, `dev` or `start`; edit or delete tests after the red commit; write docs/memory or docs/specs; push or merge

## Open questions
- none.

## Commands
- Test: `npm test && npx tsc -p tsconfig.node.json --noEmit`
- Run (no database, so only error answers): `PORT=3901 node backend/server.ts`

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (implementer, test runner)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Open issues / assumptions

## Failure semantics
Non-zero test exit or a test changed after the red commit = Task failed (not a deliverable).
