---
area: be
depends_on: [015, 016, 019]
parallel_with: []
reads: [docs/memory/CONVENTIONS.md, docs/memory/CONTRACTS.md, docs/agents/be.md]
---

# Spec 020: Refuse a save on a sale somebody else changed

## Goal
When two people open the same sale, the first save wins and the second is refused with a clear message, instead of silently overwriting the first (user decision, 2026-12-22). Deleting a sale somebody has just changed is refused the same way.

## Acceptance criteria
- [ ] `PUT /api/sales/:id` requires `updatedAt` in the body, next to the `SaleInput` fields. `DELETE /api/sales/:id` requires it in the query: `?updatedAt=<value>`. It is the `updatedAt` of the sale the user opened, sent back unchanged.
- [ ] A missing or malformed value gives 400 `INVALID_INPUT`. Valid is exactly the form the API returns: a real UTC date and time with 3 decimals and `Z`. An unknown query parameter on `DELETE` also gives 400.
- [ ] A valid value that differs from the sale's current `updatedAt`, older or newer, gives 409 `SALE_CHANGED` "Phiếu đã được người khác sửa. Vui lòng tải lại." Nothing is written and the transaction rolls back.
- [ ] The value is compared inside the transaction, after `lockSalesAndStatements`, with the sale read after the lock.
- [ ] Order of refusals: `NOT_FOUND`, `SALE_LOCKED`, `INVALID_INPUT`, `SALE_CHANGED`, `PERIOD_CLOSED`. `DELETE` has the same order without `PERIOD_CLOSED`. An unknown customer, supplier or seafood is still found by the database at write time, so it gives 400 only after the other checks.
- [ ] Every successful `PUT` returns an `updatedAt` at least 1 ms later than the one it replaced, even when the stored time has microseconds or is ahead of the clock. Sending that value back allows the next save.
- [ ] `POST /api/sales` does not change: `updatedAt` in its body is an unknown field and gives 400.

## Decisions (Opus's call, override if wrong)
- **The version is the existing `updatedAt`, no migration.** Plain `now()` is not safe: it is the time the transaction started, so a save that waited for the lock can store an older time, and two saves can show the same millisecond. Storing `GREATEST(clock_timestamp(), updated_at + interval '1 millisecond')` fixes both, because saves of one sale run one after another under the lock.
  - Checked with the installed `pg` parser: it cuts microseconds down to milliseconds, and for all 999,000 microsecond offsets tried, adding 1 ms gives a later visible value.
  - Only this `PUT` updates a row of `sales`, so there is no other place to change.
- **Compare in JavaScript**, `previous.updatedAt.toISOString()` with the sent text, not in SQL. The stored microseconds then never matter.
- **`DELETE` gets the same guard**, or it would discard the other person's work just as silently. It uses a query parameter because the contract gives `DELETE` no body.
- **`SALE_LOCKED` before `INVALID_INPUT`** keeps today's order: a locked sale cannot be saved whatever is sent.
- **Not needed elsewhere now:** statements are never edited, their status changes are checked under the lock, and closing compares `expectedTotal`; catalog and prices write only the fields or cells sent, so at worst the last value typed in one field wins.

## Scope
- May edit:
  - `backend/sales.ts` (`PUT` and `DELETE`)
  - `backend/shared.ts` (the `SALE_CHANGED` entry in `errors` only)
  - `tests/be-020-sale-conflict.test.mjs` (new)
  - Existing tests, only to send the version, with no assertion changed:
    - `tests/be-015-sales.test.mjs`: the `put` helper (line 72); the `DELETE` on line 132; the `PUT` and `DELETE` on lines 199-200.
    - `tests/be-015-dead-period.test.mjs`: the `put` helper (line 64).
    - `tests/be-016-statements.test.mjs`: the `DELETE` on line 157; the `PUT` on line 174.
- Must not touch: `backend/migrations/`, other `backend/` files, `frontend/`, `docs/`, other existing tests, `package.json`, `package-lock.json`.
- Out of scope: frontend, merging edits, showing who made the change.

## Tests (written test-first by the area worker)
Worker commits `test(020)` red first, including the changed lines above; tests are read-only after that commit.
- In both `put` helpers, read the sale with `GET` and put its `updatedAt` before the body's fields. The invalid bodies in the 015 test then still fail for their own reason, not for a missing version.
- Leave the `404` and `SALE_LOCKED` requests in the existing tests without a version: they prove the order.
- `tests/be-020-sale-conflict.test.mjs`, set up as `tests/be-015-sales.test.mjs`:
  - Two `PUT` with the same opened version: the first gives 200, the second 409 with the exact message. The sale is still the first one's and the last query is `ROLLBACK`. The version returned by the first then works.
  - `DELETE` with the old version gives 409 and keeps the sale; with the current one, 204.
  - Missing and malformed versions on `PUT` and `DELETE` (no milliseconds, microseconds, an offset instead of `Z`, 30 February, not a date) give 400. A valid version 1 ms newer than the current one gives 409.
  - Order: an invalid body with an old version gives 400; an old version with a date in a closed period gives `SALE_CHANGED`.
  - Set `updated_at` by SQL to a future time ending in `.123999`. A `PUT` with the visible `.123Z` succeeds and returns `.124Z`; the `.123Z` version is then refused.
  - `POST` with `updatedAt` gives 400.
- PGlite has one connection, so these tests do not prove the parallel case. The orchestrator runs two truly parallel saves on a local PostgreSQL afterwards. Say this in `worker_done`.
- Runner setup: none.

## Contract changes
- `PUT /api/sales/:id`: `updatedAt` required in the body; new 409 `SALE_CHANGED`.
- `DELETE /api/sales/:id`: `?updatedAt=` required; new 400 and 409 `SALE_CHANGED`.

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
