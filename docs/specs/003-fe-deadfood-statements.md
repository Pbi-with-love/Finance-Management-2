---
area: fe
depends_on: [001]
parallel_with: [002, 004]
reads: [docs/memory/CONVENTIONS.md, docs/memory/ARCHITECTURE.md, docs/product-brief.md, docs/erd.md, docs/agents/fe.md]
---

# Spec 003: Dead seafood traceability and periodic statements (UI prototype)

## Goal
Replace the 001 stubs `frontend/src/pages/dead-seafood/index.tsx` (`/dead-seafood`, Phiếu cua chết) and `frontend/src/pages/statements/index.tsx` (`/statements`, Bảng kê theo kỳ) with PAGE 07 and PAGE 08 of `docs/product-brief.md`. Both are clickable, responsive prototypes built on the 001 mock store. There is no backend and no login. PDF and Excel export are visual only.

Read from the brief: sections 3-5 and 7-10, plus PAGE 07 and PAGE 08 in full.

## What 001 already provides (use as-is, do not re-implement)
- Store: `useStore()` from `@/mock/store` returns every `Db` array: `sales, saleItems, seafoodDead, seafoodDeadItems, statements, statementItems, customers, suppliers, seafood`. It also returns the mutators listed below. Each one throws `Error` with a Vietnamese message, which the page shows with `toast.error(e.message)`.
  - `createSeafoodDead(input: SeafoodDeadInput): SeafoodDead`, where `SeafoodDeadInput = { supplierId; seafoodId; recordDate; deadQuantity; unitPrice; note: string | null; allocations: { saleItemId; allocatedQuantity }[] }`. It already rejects over-allocation, a supplier/seafood mismatch, and an allocation sum different from `deadQuantity`.
  - `closeStatement({ type, partyId, startDate, endDate }): Statement`. It builds lines via `buildStatementLines`, snapshots `partyName`, and gives the statement an id `BK0001`…. It throws when there are no lines.
  - `settleStatement(id)` and `cancelStatement(id)`. Both work only from `CLOSED`. Cancel sets `releasedAt` on that statement's items.
  - `useDemoState(): 'ready' | 'loading' | 'empty' | 'error'` reads `?demo=`.
- `@/lib/calc` (relative path `../../lib/calc.ts` from pure files) provides:
  - `lineAmount(kg, unitPriceVnd)`: ROUND_HALF_UP, computed on grams.
  - `netQuantity`.
  - `allocatedQuantity(saleItemId, deadItems)`.
  - `allocationState(dead, allocated) -> 'NONE' | 'UNRECORDED' | 'PARTIAL' | 'FULL'`.
  - `activeStatementFor(db, { saleItemId } | { seafoodDeadId })`.
  - `deadSettlementState(db, seafoodDeadId) -> 'OPEN' | 'CLOSED' | 'SETTLED'`.
  - `buildStatementLines(db, { type, partyId, startDate, endDate }) -> { lines: DraftStatementLine[]; total }`. It already excludes transactions locked in an active statement and re-includes released ones.
- `@/lib/format` provides `formatVnd`, `formatQuantity`, `formatPriceThousands`, `formatDate`, `todayBusinessDate`, `addDays`, and `labels.allocation / settlement / statementStatus / statementType / manualDeadRecord`. Every badge text comes from `labels`.
- Shared components in `@/components/shared/*`, with their props frozen:
  - `PageHeader`, `FilterBar`, `DataTable`. `DataTable` supports `selectedIds`, `onSelectedIdsChange`, `isRowSelectable`, `renderExpanded`, `mobileCard`, `empty` and `loading`.
  - `StatusBadge({ tone, icon, children })`, `FinancialSummary({ items })`, `ConfirmDialog`.
  - `SupplierCombobox`, `CustomerCombobox`, `SeafoodCombobox`.
  - `DatePicker`, and `DateRangePicker({ value: { from, to } | null, onChange, presets })`. `presets` includes Nửa đầu tháng, Nửa cuối tháng, Cả tháng, 15 ngày qua, and custom via the calendar.
  - `CurrencyInput({ value, onChange, unit: 'thousand' })`, `QuantityInput`.
  - `ExportMenu({ fileName, onPrint? })`. PDF and Excel show a toast. In calls `window.print`.
  - `EmptyState`, `ErrorState`, `LoadingSkeleton`.
- Toasts: `import { toast } from 'sonner'`.
- Routes: `/sales/:id` is the sale detail.

## Acceptance criteria
Dead seafood, tab 1 "Hàng chết từ khách"
- [ ] There is one row per `saleItem` whose `allocationState` is not `NONE`. Columns: customer, sale ID (a link to `/sales/:id`), sale date, supplier, seafood, dead qty, allocated qty (`allocatedQuantity`), remaining qty, allocation state, and a selection checkbox (via `DataTable` selection).
- [ ] The allocation state is shown as `StatusBadge` with `labels.allocation[state]`, an icon, and a distinct tone, so it never relies on colour alone. It is never stored.
- [ ] Filters in `FilterBar`: supplier, seafood, customer, sale date range (`DateRangePicker`), and allocation state. A `FinancialSummary` shows total dead kg, allocated kg, unallocated kg, and the number of affected customers. All of them follow the active filters.
- [ ] A grouping control offers none, supplier, customer or seafood. Each group gets a header with its dead kg subtotal and its own `DataTable`. All the group tables share the page's `selectedIds`. Every contributing sale row stays visible under its group.
- [ ] Rows in state `FULL` are not selectable (`isRowSelectable`). "Tạo phiếu từ đơn đã chọn" opens a dialog (`Sheet` on mobile) showing:
  - supplier and seafood;
  - an `AllocationTable`: one row per selected sale item with customer, sale ID, date, remaining, and an editable `QuantityInput` prefilled with the remaining qty;
  - the total allocated qty (summed automatically);
  - the record date (`DatePicker`, default `todayBusinessDate()`);
  - the compensation unit price (`CurrencyInput unit="thousand"`, always empty at first and never taken from the selling price);
  - the total compensation = `lineAmount(total, unitPrice)`.
- [ ] Save is disabled and inline Vietnamese errors are shown when `validateAllocation` reports any of:
  - mixed suppliers;
  - mixed seafood;
  - an allocation <= 0 or > remaining;
  - a missing or negative price.

  The record's `deadQuantity` is the sum of the allocations.
- [ ] Save calls `createSeafoodDead`, shows `toast.success`, clears the selection, and the tab 1 states update. An error thrown by the store goes to `toast.error`.

Dead seafood, tab 2 "Phiếu cua chết của xưởng"
- [ ] Columns:
  - record ID (`CC0001`…), record date, supplier, seafood, dead qty;
  - compensation unit price (`formatPriceThousands` + " nghìn/kg");
  - compensation amount (`lineAmount(deadQuantity, unitPrice)`);
  - linked orders (count);
  - settlement state (`StatusBadge` with `labels.settlement[deadSettlementState(...)]`);
  - actions: delete via `DeleteDialog` → `deleteSeafoodDead`. A record in an active statement shows `blockedReason`.

  `renderExpanded` lists each linked customer, sale ID link, sale date and allocated qty.
- [ ] A record with no `seafoodDeadItems` shows `StatusBadge` with `labels.manualDeadRecord`.
- [ ] "Tạo phiếu thủ công" opens a form with supplier, record date, seafood, dead qty (> 0, up to 3 decimals) and compensation price. When `findDuplicateManual` finds a record with the same supplier, seafood and record date, a warning `Alert` lists those IDs. Saving is still allowed, and calls `createSeafoodDead` with `allocations: []`.
- [ ] There is no approval status (Pending/Approved/Rejected) anywhere.

Statements, tab "Tạo bảng kê"
- [ ] The form has: a type toggle (`labels.statementType`), a party (`CustomerCombobox` or `SupplierCombobox`, depending on type; changing the type clears the party), and a period (`DateRangePicker presets`, default Cả tháng of the current month).
- [ ] "Xem trước" renders `StatementPreview` from `buildStatementLines(...)`. Nothing is written to the store.
- [ ] The customer preview shows the party, the period, and rows with sale date, seafood, sold qty, dead qty, net qty (`netQuantity`), unit price, and amount, plus a total payable. No supplier name or column appears in the customer preview or its print view.
- [ ] The supplier preview shows the party, the period, and rows with record date, seafood, dead qty, compensation price, and amount, plus a total. It has no purchase, debt or inventory figures. Each row expands to show its linked customers and sales (internal traceability). That expansion carries `print:hidden`.
- [ ] Late-entered transactions are `lateLines(db, params)`: the same party's unlocked transactions dated before the start date. They are listed in a collapsible `Giao dịch kỳ trước chưa chốt` with their count. To include them, the admin ticks a checkbox and confirms in a `ConfirmDialog`. Close is then called with `startDate` set to the earliest late date, and the preview shows this widened period.
- [ ] When "Chốt bảng kê" is clicked, a `ConfirmDialog` opens. For a supplier, it also shows `unallocatedKg(db, supplierId, start, end)` as a warning when that value is > 0. This is a warning only. Confirming calls `closeStatement`, shows `toast.success` with the new `BK…` id, and switches to the history tab.
- [ ] The preview has `ExportMenu` with `fileName` = `bang-ke-<partyName>-<start>-<end>`.

Statements, tab "Lịch sử chốt sổ"
- [ ] `DataTable` columns: ID, type, `partyName`, period, total, closed date, state (`StatusBadge` with `labels.statementStatus`), and actions. Filters: type and state.
- [ ] Actions:
  - View details opens a read-only `StatementPreview` of the snapshot `statementItems`, with no inputs.
  - `ExportMenu`.
  - Mark settled (`CLOSED` only) opens a `ConfirmDialog` and then calls `settleStatement`.
  - Cancel (`CLOSED` only) opens a destructive `ConfirmDialog` and then calls `cancelStatement`.

  SETTLED and CANCELLED statements show no settle or cancel action. There is no partial payment.

Both pages
- [ ] `?demo=loading|empty|error` renders `LoadingSkeleton` / `EmptyState` / `ErrorState` (via `useDemoState`).
- [ ] At 1440 px, tables are compact. At 390 px:
  - `DataTable mobileCard` record cards are used;
  - inputs are full width;
  - primary actions sit in a sticky bar placed above the 001 mobile bottom nav;
  - forms never scroll horizontally.
- [ ] Every action works from the keyboard, with a visible focus indicator.
- [ ] `npm test` and `npm run build` pass.

## Decisions (Opus's call, override if wrong)
- Pure logic lives in `pages/dead-seafood/allocation.ts` and `pages/statements/statement.ts`. Each imports only the relative `../../lib/calc.ts` and `../../mock/types.ts`, so `node --test` can import them. Why: unit tests run without a bundler.
- `allocation.ts` exports:
  - `deadRows(db)` → rows `{ saleItem, sale, allocated, remaining, state }` for state not `NONE`;
  - `validateAllocation(rows, quantities: Record<saleItemId, number>, unitPrice)` → `{ form: string[]; byRow: Record<string, string> }`;
  - `findDuplicateManual(seafoodDead, { supplierId, seafoodId, recordDate })` → `SeafoodDead[]`.

  Why: inline errors appear before the store throws. Over-allocation itself is enforced by the store.
- `statement.ts` exports:
  - `lateLines(db, params)` = `buildStatementLines` over `startDate '0000-01-01'`..`addDays(start, -1)`;
  - `unallocatedKg(db, supplierId, start, end)` = sum of `remaining` for that supplier's sale items with a sale date in range.

  Why: both reuse the 001 logic and add no new rules.
- Late items are included by widening `startDate` to the earliest late date. Why: `closeStatement` takes only a date range and `mock/` is out of scope. Every item between that date and the start is by definition a late item, so the result is identical.
- The unallocated warning on supplier close only warns and never blocks. Why: the user confirmed this.
- The duplicate-manual warning matches same supplier + seafood + record date and does not block. Why: the brief says "potentially duplicated".
- Date presets come from `DateRangePicker presets`. No preset function of our own. Why: 001 already ships Nửa đầu/Nửa cuối/Cả tháng/15 ngày qua.
- `AllocationTable` lives in `pages/dead-seafood/AllocationTable.tsx` and `StatementPreview` in `pages/statements/StatementPreview.tsx`. `StatementPreview` takes the props `{ type: StatementType; partyName: string; startDate: string; endDate: string; lines: DraftStatementLine[]; total: number; renderTrace?: (line) => ReactNode }`. Snapshot `StatementItem`s satisfy `DraftStatementLine`. Why: one component serves both preview and history.
- Tabs are local state (`Tabs`), not URL state. Why: no deep link to a tab is needed.

## Scope
- May edit: `frontend/src/pages/dead-seafood/`, `frontend/src/pages/statements/`, `tests/fe-003-*`
- Must not touch: `frontend/src/app/`, `frontend/src/components/`, `frontend/src/lib/`, `frontend/src/mock/`, `package.json`, configs, `backend/`, `docs/`

## Tests (written test-first by the area worker)
Worker commits `test(003)` red first; tests are read-only after that commit. Fixtures are small hand-built `Db` objects, or `createSeedDb('2026-12-13')` from `../frontend/src/mock/data.ts`.
- `tests/fe-003-allocation.test.mjs`:
  - `deadRows` gives the remaining qty and states UNRECORDED/PARTIAL/FULL, and leaves out NONE rows;
  - `validateAllocation` rejects mixed suppliers, mixed seafood, 0, over-remaining (after an earlier record), and a missing price, and accepts a valid partial allocation;
  - `findDuplicateManual` matches same supplier+seafood+date and ignores a different date.
- `tests/fe-003-statements.test.mjs`:
  - `lateLines` returns only unlocked transactions dated before the start, and ignores those in an active statement;
  - a cancelled statement's items show up again;
  - `unallocatedKg` sums only that supplier's remaining in range;
  - customer lines from `buildStatementLines` have no supplier key.
- Runner: the existing `node --test tests/*.test.mjs`.

## Contract changes
- none (mock data only)

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, Vietnamese UI text, use the 001 store mutators, `calc`, `format`, `labels` and shared components instead of re-implementing them, smallest diff that passes
- Ask first (via `orca orchestration ask`): new dependencies, edits outside scope, a test that looks wrong
- Never: edit or delete tests after the red commit, write docs/memory or docs/specs, push or merge, add approval statuses or a stored allocation/settlement status, show supplier data on a customer statement, add partial payments, add any login

## Open questions
- Late items widen the stored period of the statement (see Decisions). Keeping the chosen period and still including the late items needs a `closeStatement` option in 001's store. Default: widen, and record it as a follow-up.

## Commands
- Test: `npm test`
- Build: `npm run build`
- Run: `npm run dev:web` (Vite on `http://127.0.0.1:5901` per `vite.config.ts`; check with `lsof -nP -iTCP:5901 -sTCP:LISTEN` first)

## Playwright
Use `playwright-cli` at 1440x900 and 390x844. Screenshots go to `artifacts/screenshots/003/`.
1. `/dead-seafood`, tab 1:
   - Tick 2 rows with the same supplier and seafood that both have remaining > 0. Click "Tạo phiếu từ đơn đã chọn", lower one allocation, enter price 120, save. Expect: a toast, that row now shows `Phân bổ một phần`, and the new `CC…` record appears in tab 2 with its linked sales visible when expanded.
   - Tick rows from 2 suppliers. Expect: an inline error, and Save disabled.
   - Screenshots: `dead-seafood-1440.png`, `dead-seafood-390.png`.
2. `/statements`:
   - Choose Khách hàng, pick a customer, Cả tháng, Xem trước. Expect: rows and a total, with no supplier name.
   - Chốt bảng kê, then confirm. Expect: the new `BK…` row in Lịch sử chốt sổ as `Đã chốt`.
   - Mark it settled. Expect: `Đã thanh toán`, and no cancel action.
   - Switch to Xưởng with a supplier that has unallocated dead kg in the period, then Chốt bảng kê. Expect: the warning in the confirm dialog.
   - Screenshots: `statements-1440.png`, `statements-390.png`.
3. `/statements?demo=error`. Expect: `ErrorState`.

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths
- Open issues / assumptions, including any 001 gap found

## Failure semantics
Non-zero test exit or a test changed after the red commit = Task failed (not a deliverable).
