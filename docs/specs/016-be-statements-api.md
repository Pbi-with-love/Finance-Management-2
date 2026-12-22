---
area: be
depends_on: [015]
parallel_with: []
reads: [docs/memory/ARCHITECTURE.md, docs/memory/CONTRACTS.md, docs/memory/CONVENTIONS.md, docs/agents/be.md]
---

# Spec 016: Statements API

## Goal
List, read, close, settle and cancel customer and supplier statements in PostgreSQL, with the rules the mock store applies today plus one guard against closing from a stale screen. Paths, bodies, codes and messages are in `CONTRACTS.md` ("Statements"). Reuse from 014 and 015, do not redefine: `transaction`, `lockSalesAndStatements`, `fail` and the error table, the thrown refusal, the constraint map, the PK/BK code helper, `dbNumber`, and the `id` and `date` schemas.

## Acceptance criteria

### Read
- [ ] `GET /api/statements` returns every statement, all types and statuses, without lines, newest first (`closed_at`, then `statement_no`, both descending).
- [ ] `GET /api/statements/:id` returns one statement with its lines, ordered by `transaction_date`, then sale number and line position while the source line exists, then line id. A cancelled statement keeps its lines and amounts.
- [ ] On `GET`, `settle` and `cancel`, an unknown id or one that is not a uuid gives 404.
- [ ] `code` is `BK` plus `statement_no` padded to at least 4 digits.

### Close (`POST /api/statements`)
- [ ] CUSTOMER lines: every line of that customer's sales with `startDate <= saleDate <= endDate`. `quantity` = sold, `deadQuantity` = dead, `unitPrice` = the sale price, `amount` = `round((sold - dead) * price)`. Fully dead lines and lines priced 0 are included, so a total of 0 can be closed.
- [ ] SUPPLIER lines: every line of that supplier with dead quantity > 0 in the period, from any customer. `quantity` = dead, `deadQuantity` = 0, `unitPrice` = the request's `deadPrices` entry for that seafood, `amount` = `round(dead * price)`. Entries for a seafood with no line are ignored.
- [ ] `amount` rounds half up on exact `numeric`, per line. `totalAmount` is the sum of the lines.
- [ ] Party name, seafood names, dates, quantities and prices are stored as snapshots: renaming the party or the seafood later changes nothing in the statement.
- [ ] The same sale line can be in one active CUSTOMER and one active SUPPLIER statement.
- [ ] Body checks (400): unknown `type`; `startDate > endDate`; an unlisted field, such as `totalAmount`, `items`, or `deadPrices` on a CUSTOMER request; `deadPrices` missing on a SUPPLIER request; a seafood listed twice; a dead price that is not a safe integer > 0; `expectedTotal` missing or not a safe integer >= 0. An unknown party, or a supplier id sent as CUSTOMER, is also 400. An inactive party is accepted, as today.
- [ ] Refusals, all 409, checked in this order; each saves nothing:
  1. `PERIOD_OVERLAP`: a CLOSED or SETTLED statement of the same type and party shares at least one day. The message names the one with the earliest `start_date`: `Kỳ bảng kê trùng với BK0002 (06/11/2026 – 06/12/2026)`. Adjacent periods, CANCELLED statements, other parties and the other type are fine.
  2. `STATEMENT_EMPTY`: no line in the period.
  3. `DEAD_PRICE_MISSING`: a SUPPLIER line's seafood has no price in `deadPrices`.
  4. `STATEMENT_CHANGED`: the computed total differs from `expectedTotal`.
- [ ] Compare the total exactly, before any cast to `bigint` or `Number`, so a total too large to store gives `STATEMENT_CHANGED`, not 500.
- [ ] The database constraint `statements_no_overlap` maps to `PERIOD_OVERLAP` with its fallback message, not 500.

### Settle and cancel
- [ ] `settle`: CLOSED becomes SETTLED with `settled_at` and `updated_at` set. Its sales stay locked.
- [ ] `cancel`: CLOSED becomes CANCELLED and every line gets `released_at`, in one transaction. The period can then be closed again, and a sale with no other active statement is unlocked. A sale also held by the other type stays locked.
- [ ] Either one on a SETTLED or CANCELLED statement gives 409 `STATEMENT_NOT_CLOSED` with its own message and changes nothing.

### Shared
- [ ] `POST`, `settle` and `cancel` run in `transaction` and call `lockSalesAndStatements(client)` as the first query after `BEGIN`, before any read.
- [ ] After a close through the API, 015's rules apply: `isLocked` is true, `PUT` and `DELETE` give `SALE_LOCKED`, and a new sale of that customer in the period gives `PERIOD_CLOSED`.
- [ ] Without a session every new route gives 401.

## Decisions (Opus's call, override if wrong)
- **Stale screen: the client sends `expectedTotal`, the total the user confirmed.** Under the lock, the server computes its own total and refuses when they differ. The client's number is only compared, never stored. Limit: changes that leave the total equal (a sale moved to another day of the period) go through. Mark it `shortcut:`. Sending all line ids would catch those too, but costs a large body and refuses note-only edits, because 015 changes line ids on every `PUT`.
- **No preview endpoint.** An active statement contains the dates of all its lines, and a locked sale cannot move. So in a period that overlaps no active statement, no line of that party is taken yet: the frontend can sum all matching lines of `GET /api/sales` after its overlap check, as today.
- **For the same reason, do not filter out lines already in a statement.** The overlap check covers it, and `statement_items_active_key` is the last guard.
- **The list has no filters and no paging.** History search, prefilled start date, overlap hint, partner pages and dashboard all use the full list in the browser. Mark it `shortcut:`.
- **No migration for line order.** `statement_items` has no position column. The order is stable while the statement is active, because its sales are locked. In a cancelled statement, lines of one day may change order after their sale is edited.
- **A settled statement cannot be cancelled**, as today.
- **A future `endDate` is accepted**, as today. See `Open questions`.

## Scope
- May edit:
  - `backend/statements.ts` (new)
  - `backend/shared.ts` (five error codes, one constraint)
  - `backend/app.ts` (routes)
  - `tests/be-016-*.test.mjs` (new)
- Must not touch: `backend/sales.ts`, `backend/migrations/`, other `backend/` files, `frontend/`, `docs/`, existing tests, `package.json`, `package-lock.json`.
- Out of scope: frontend wiring, dashboard endpoint, PDF or Excel export, partial payments, import and backup, audit log.

## Tests (written test-first by the area worker)
Worker commits `test(016)` red first; tests are read-only after that commit.
- `tests/be-016-statements.test.mjs`: set up as `tests/be-014-prices.test.mjs` does (time zone, `pg` parsers, migrations on PGlite, real session, real `transaction`). Create sales through the API and send requests one at a time, since PGlite has one connection.
- Amounts: 0.5 kg at 1 VND is 1; 1.005 kg at 1000 VND is 1005; two lines of 0.5 kg at 1 VND total 2, not 1.
- Stale screen: note the total, change a sale through the API, close with the old total, assert 409 and that no statement or line was saved, then close with the new total.
- Constraint fallback: use an app whose transaction rejects with `{ constraint: 'statements_no_overlap' }`.
- PGlite cannot show two writers waiting. Record the queries the transaction client receives and assert that the lock comes first for all three writes.
- Runner setup: none.

## Contract changes
- `GET`, `POST /api/statements`; `GET /api/statements/:id`; `POST /api/statements/:id/settle`; `POST /api/statements/:id/cancel`; codes `PERIOD_OVERLAP`, `STATEMENT_EMPTY`, `DEAD_PRICE_MISSING`, `STATEMENT_CHANGED`, `STATEMENT_NOT_CLOSED`.

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes
- Ask first (via `orca orchestration ask`): new dependencies, schema changes, edits outside scope, a test or contract that looks wrong
- Never: connect to Neon; read, copy or print `.env.local`; run `db:migrate`, `db:check`, `user:create`, `test:live`, `dev` or `start`; log an error object, message or request body; edit or delete tests after the red commit; write docs/memory or docs/specs; push or merge

## Open questions
- None for the worker.
- For the user, not blocking: the statement form defaults to the whole current month. Closing it on 22/12 also closes 23/12 to 31/12, so 015 then refuses that customer's new sales on those days. Default: the API accepts it, and the frontend wiring spec decides whether the form should end at today.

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
