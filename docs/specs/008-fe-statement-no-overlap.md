---
area: fe
depends_on: [007]
parallel_with: []
reads: [docs/memory/CONVENTIONS.md, docs/memory/GLOSSARY.md, docs/agents/fe.md, docs/feedback/2026-12-20-remove-allocation.md]
---

# Spec 008: Statement periods of one party may not overlap

## Goal
A new statement's period may not overlap any non-CANCELLED statement of the same type and the same party. Example: the user saw BK0002 (06/11–06/12/2026) and BK0006 (01/12–31/12/2026) for "Chị Lan chợ Bến Thành". The rule is checked once, in `store.closeStatement`, so the customer flow on `/statements` and the supplier flow on `/dead-seafood` both get it. Both UIs show the reason in Vietnamese, and the customer form pre-fills a start date that does not overlap.

This spec describes the code as it is after 007 is merged.

## Acceptance criteria

### lib (`frontend/src/lib/calc.ts`)
- [ ] `findOverlappingStatement(statements: Statement[], target: { type: StatementType; partyId: string; startDate: string; endDate: string }): Statement | null`
  - It returns the first statement, sorted by `startDate` then `id`, for which all of these hold:
    - `s.type === target.type`
    - `s.status !== 'CANCELLED'`
    - the party matches: `s.customerId === partyId` for CUSTOMER, `s.supplierId === partyId` for SUPPLIER
    - the periods intersect: `s.startDate <= target.endDate && target.startDate <= s.endDate`. Dates are ISO `YYYY-MM-DD` strings compared as strings. The bounds are inclusive, so sharing one day counts as an overlap.
  - Otherwise it returns `null`.
- [ ] `nextStatementStart(statements, { type, partyId }): string | null` returns `addDays(maxEndDate, 1)` (from `lib/format.ts`) over that party's non-CANCELLED statements of that type, or `null` if it has none.

### Store (`frontend/src/mock/store.tsx`)
- [ ] `closeStatement` calls `findOverlappingStatement(cur.statements, input)` after the party and date-range checks and before `buildStatementLines`. On a hit it throws:
  `Error(\`Kỳ bảng kê trùng với ${s.id} (${formatDate(s.startDate)} – ${formatDate(s.endDate)})\`)`
  Example: `Kỳ bảng kê trùng với BK0002 (06/11/2026 – 06/12/2026)`. Nothing is written.
- [ ] No other store action changes. Cancelling a statement frees its period, because CANCELLED statements are ignored.

### Customer create form (`frontend/src/pages/statements/index.tsx`, "Tạo bảng kê" tab)
- [ ] **Prefill.** When the customer changes, compute `next = nextStatementStart(store.statements, { type: 'CUSTOMER', partyId })`. If `next` is not null and `next > range.from`, set `range.from = next`, and set `range.to = max(range.to, next)`. Otherwise leave the range alone. The user can still edit both dates.
- [ ] **Inline reason.** While a customer and a range are chosen, compute `overlap = findOverlappingStatement(...)`. If it is not null:
  - Show the existing destructive `Alert` above the preview with the same text the store throws.
  - Disable the preview and "Chốt bảng kê" buttons.
- [ ] The existing `toast.error(e.message)` on confirm stays as the fallback.

### Dead-seafood tree (`frontend/src/pages/dead-seafood/{DeadTree.tsx,index.tsx}`)
- [ ] For each supplier node, when the filter has `from` and `to`, compute `findOverlappingStatement(store.statements, { type: 'SUPPLIER', partyId: supplierId, startDate: from, endDate: to })`.
- [ ] On a hit, the "Tạo bảng kê xưởng" button is disabled, and the muted hint (the one 007 shows when the button is disabled) reads the overlap text instead. When several reasons apply, the 007 hint ("Chọn khoảng ngày và nhập đủ giá để tạo bảng kê") wins, because the overlap check needs a range.
- [ ] The `ConfirmDialog` path keeps its `toast.error(message)` fallback.

### Seed (`frontend/src/mock/data.ts`)
- [ ] For `createSeedDb('2026-12-13')` and `createSeedDb('2026-12-19')`, no two non-CANCELLED statements with the same type and party overlap. The current seed (BK0001 −44..−24 and BK0005 −23..−12 for KH001, which are adjacent) already satisfies this. Edit `data.ts` only if 007's seed broke it. If you do edit it, keep fe-001-mock and every other existing test green without editing them.

## Decisions (Opus's call, override if wrong)
- **The rule is "the periods do not intersect", not "start after the latest end".** It is the same size and it handles an edge case the other rule gets wrong: after cancelling an old statement, the user can re-close that same period. The prefill still proposes the day after the latest end, so the common case matches the user's wording.
- **There is one choke point, `closeStatement`.** Both create flows already go through it. The UI checks reuse the same pure helper, so the message and the rule cannot drift.
- **Shared boundary days are an overlap.** A day that falls in two statements is exactly what confuses readers. The next period starts the day after.
- **CANCELLED statements are ignored.** Their items are already released, so the period is free again.
- **The tree does not prefill the range.** Its date filter is shared by every supplier node, so moving it for one supplier would change the others. It disables that supplier's button and shows the reason instead.
- **Existing saved data is not rewritten.** BK0006 most likely lives in the user's browser storage, not in the seed. The rule blocks only new statements. To clean it up, the user cancels it or resets the demo data.
- **The helper lives in `lib/calc.ts`.** It is next to `activeStatementFor`, and `node:test` can import it without React.
- **No glossary change.** "Statement" and "period" are already used as they are here.

## Scope
- May edit:
  - `frontend/src/lib/calc.ts`
  - `frontend/src/mock/store.tsx`
  - `frontend/src/mock/data.ts` (only if needed, see Seed)
  - `frontend/src/pages/statements/index.tsx`
  - `frontend/src/pages/dead-seafood/{index.tsx,DeadTree.tsx}`
  - `tests/fe-008-statement-no-overlap.test.mjs` (new)
- Must not touch:
  - `frontend/src/components/**`
  - `frontend/src/lib/format.ts` (use `addDays` and `formatDate` as they are)
  - `frontend/src/pages/dead-seafood/deadTree.ts`
  - other pages
  - existing tests
  - `package.json`
  - `backend/`, `docs/`

## Tests (written test-first by the area worker)
Worker commits `test(008)` red first; tests are read-only after that commit. No existing test changes.
- New `tests/fe-008-statement-no-overlap.test.mjs` (`node:test`, inline `Statement` fixtures, plus the seed):
  1. **Overlap.** The target intersects an existing CLOSED statement (partial overlap, containment, same single day): the helper returns that statement.
  2. **Adjacent.** Target `startDate` = existing `endDate` + 1 day: `null`. Target `endDate` = existing `startDate`: hit.
  3. **Cancelled ignored.** The same overlap against a CANCELLED statement: `null`. A SETTLED statement still counts.
  4. **Other party.** The same period for another customer (CUSTOMER) or another supplier (SUPPLIER): `null`.
  5. **Other type.** A CUSTOMER statement with `customerId: 'KH001'` does not block a SUPPLIER target with `partyId: 'XU001'` over the same dates, and the reverse.
  6. **Order.** With two overlapping statements, the one with the earlier `startDate` is returned.
  7. **`nextStatementStart`.**
     - It returns the day after the max `endDate` and ignores CANCELLED statements and other parties and types.
     - It returns `null` when the party has none.
     - It crosses month boundaries, e.g. `'2026-11-30'` gives `'2026-12-01'`.
  8. **Seed.** For `createSeedDb('2026-12-13')` and `createSeedDb('2026-12-19')`, for every non-CANCELLED statement `s`, `findOverlappingStatement(db.statements.filter(x => x.id !== s.id), { type: s.type, partyId: s.customerId ?? s.supplierId, startDate: s.startDate, endDate: s.endDate })` is `null`.
- Runner setup: none (`npm test` runs `tests/*.test.mjs`).

## Contract changes
- none (FE only, mock store)

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes, Vietnamese UI text, existing components only (`Alert`, `ConfirmDialog`, the existing date range picker).
- Ask first (via `orca orchestration ask`): new dependencies, edits outside `May edit`, a test that looks wrong.
- Never:
  - edit tests after the red commit, or edit existing tests
  - auto-cancel or rewrite existing statements
  - block statements of a different type or party
  - write `docs/memory` or `docs/specs`
  - commit secrets, push or merge

## Open questions
- None blocking. Defaults taken: intersection rule (allows refilling a cancelled gap); a shared boundary day counts as an overlap; existing overlapping data in the browser stays until the user cancels it.

## Commands
- Test: `npm test && npm run build`
- Run: `npm run dev:web` (Vite on `127.0.0.1:5901`). Check first with `lsof -nP -iTCP:5901 -sTCP:LISTEN`. In a fresh worktree, run `npm ci` first.

## Playwright
UI flows to verify with `playwright-cli` at 1440x900 and 390x844, after resetting the demo data. Screenshots go to `artifacts/screenshots/008/<flow>-<width>.png`.
1. **Customer prefill.**
   - Open `http://127.0.0.1:5901/statements` → "Tạo bảng kê" and pick the customer of BK0002 (KH002).
   - The start date is the day after BK0002's end date.
2. **Customer overlap.**
   - With KH002 selected, set the start date to BK0002's end date.
   - A red alert reads "Kỳ bảng kê trùng với BK0002 (…)", and the preview and close buttons are disabled.
   - Move the start date to the next day: the alert goes away and closing works.
3. **Supplier overlap.**
   - Open `/dead-seafood`, set a date range covering BK0003's period, and enter every price for XU001.
   - XU001's "Tạo bảng kê xưởng" is disabled and the hint reads "Kỳ bảng kê trùng với BK0003 (…)".
   - Set the range to start after BK0003's end: the button is enabled.
4. **Cancelled frees the period.**
   - Cancel the statement created in flow 2 from the history tab.
   - Re-closing the same period for KH002 succeeds.

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths (if UI)
- Open issues / assumptions

## Failure semantics
Non-zero test exit or a test changed after the red commit = Task failed (not a deliverable).
