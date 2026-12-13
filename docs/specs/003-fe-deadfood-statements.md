---
area: fe
depends_on: [001]
parallel_with: [002, 004]
reads: [docs/memory/CONVENTIONS.md, docs/product-brief.md, docs/erd.md, docs/agents/fe.md]
---

# Spec 003: Dead seafood traceability and periodic statements (UI prototype)

## Goal
Build PAGE 07 `/dead-seafood` (Phiếu cua chết) and PAGE 08 `/statements` (Bảng kê theo kỳ) from `docs/product-brief.md` as a clickable, responsive prototype on the mock store from spec 001. No backend. PDF and Excel export are visual only.

Read from the brief: sections 3 to 5 and 7 to 10, plus PAGE 07 and PAGE 08 in full. Data shapes follow `docs/erd.md`.

## Acceptance criteria
Dead seafood, tab 1 "Hàng chết từ khách"
- [ ] A row exists for every `sale_item` with `dead_quantity > 0`. Columns: customer, sale ID (links to the sale route registered by 001), sale date, supplier, seafood, dead qty, allocated qty, remaining qty, allocation state, checkbox. allocated = sum of its `seafood_dead_items.allocated_quantity`; remaining = dead - allocated.
- [ ] Allocation state is derived and never stored. It is one of `Chưa ghi nhận` (allocated 0), `Phân bổ một phần` (0 < allocated < dead) or `Đã phân bổ đủ` (allocated = dead). Each state shows as a badge with text and an icon, not colour alone.
- [ ] Filters: supplier, seafood, customer, sale date range, allocation state. Summary cards: total dead kg, allocated kg, unallocated kg, number of affected customers. All of them follow the active filters.
- [ ] A grouping control (none / supplier / customer / seafood) shows a group header with each group's dead kg subtotal. Every contributing sale row stays visible under its header.
- [ ] Rows that are fully allocated have their checkbox disabled. Choosing "Tạo phiếu từ đơn đã chọn" opens a dialog or sheet with: supplier, seafood, one editable allocation quantity per selected row (prefilled with its remaining qty), total allocated qty (auto-summed), record date (default today), compensation unit price (thousands VND/kg, entered on its own and never prefilled from the selling price), and total compensation.
- [ ] Saving is blocked, with inline Vietnamese errors, when: rows from different suppliers are selected; rows with different seafood are selected; a row's allocation is <= 0 or > its remaining qty; the unit price is missing or negative. The record's dead qty is the sum of the allocations, so "total = record qty" holds by construction.
- [ ] On save, one `seafood_dead` and N `seafood_dead_items` are added to the store, the tab 1 states update, and a success toast appears. A sale item cannot be over-allocated, even across several records.

Dead seafood, tab 2 "Phiếu cua chết của xưởng"
- [ ] Table columns: record ID, record date, supplier, seafood, dead qty, compensation unit price, compensation amount, linked orders (count), derived settlement state, actions. Expanding a row lists its linked customers, sale IDs, sale dates and allocated qty.
- [ ] Compensation amount = ROUND_HALF_UP(dead qty × unit price VND), computed per record.
- [ ] A record with no `seafood_dead_items` shows the badge `Phiếu thủ công (không liên kết)`.
- [ ] The derived settlement state is one of: `Chưa chốt` (no active statement item), `Đã chốt` (in a CLOSED statement) or `Đã thanh toán` (in a SETTLED statement).
- [ ] "Tạo phiếu thủ công" opens a form for supplier, record date, seafood, dead qty (> 0, up to 3 decimals) and compensation unit price. If a record already exists with the same supplier, seafood and record date, a warning is shown before saving. Saving stays allowed.
- [ ] Nowhere on the page is there an approval status (Pending, Approved or Rejected).

Statements, tab "Tạo bảng kê"
- [ ] The form has: type (Khách hàng / Xưởng), party combobox (customer or supplier, depending on type), start date, end date, and presets `Nửa đầu tháng` (1–15), `Nửa cuối tháng` (16–last day), `Cả tháng`, `15 ngày gần nhất` (today−14 to today) and `Tùy chọn`. Presets are computed from today in Asia/Ho_Chi_Minh.
- [ ] "Xem trước" renders `StatementPreview` without writing anything to the store.
- [ ] The customer preview has: name, period, and one line per unlocked `sale_item` of that customer's sales in the period, with columns sale date, seafood, sold qty, dead qty, net qty, unit price, line amount = ROUND_HALF_UP(net × price), and a total payable equal to the sum of the line amounts. No supplier name or column appears anywhere in the customer preview or its print view.
- [ ] The supplier preview has: name, period, and one line per unlocked `seafood_dead` of that supplier in the period (linked and manual), with columns record date, seafood, dead qty, compensation price, compensation amount, and a total. It has no purchase, debt or inventory figures. Each line can expand to show its linked customers and sales (internal traceability). The expansion is hidden when printing.
- [ ] A transaction is "locked" when a statement item with `released_at` = null references it and that item's statement is CLOSED or SETTLED. Locked transactions never appear in a new preview, so no transaction can be in two active statements.
- [ ] Unlocked transactions of the same party dated before the start date are listed separately as `Giao dịch kỳ trước chưa chốt`. They are included only after the admin ticks a checkbox and confirms in a `ConfirmDialog`.
- [ ] Closing a supplier statement when that supplier has tab 1 rows with remaining qty > 0 in the period shows those kg in the close confirmation, as a warning. Closing stays allowed.
- [ ] "Chốt bảng kê" (after `ConfirmDialog`) adds a `statements` row (status CLOSED, `party_name` snapshot, `closed_at`) and snapshot `statement_items`, then switches to the history tab. "Xuất PDF", "Xuất Excel" (`ExportMenu`, toast only) and "In" (`window.print()`) are available on the preview.

Statements, tab "Lịch sử chốt sổ"
- [ ] Columns: statement ID, type, party name (from the snapshot), period, total, closed date, state badge (`Đã chốt` / `Đã thanh toán` / `Đã hủy`), actions.
- [ ] Actions: view details (read-only snapshot, not editable), download PDF/Excel (toast), mark settled (CLOSED only, sets `settled_at`, after a confirm), and cancel (CLOSED only, after a confirm). Cancelling sets `released_at` on its items, which makes those transactions eligible again. SETTLED and CANCELLED statements cannot be cancelled. There is no partial payment.

Both pages
- [ ] Desktop at 1440px uses compact tables. Mobile at 390px replaces the wide tables with record cards, uses full-width inputs, keeps primary actions visible (sticky bottom bar), and has no horizontal scroll in forms. Quantity inputs use `inputmode="decimal"`.
- [ ] The empty state for filters with no rows and the validation states are designed. Everything works by keyboard, with a visible focus indicator.
- [ ] Number and date formats follow brief section 5 through `@/lib/format`: `3.605.000 ₫`, `1,250 kg`, `DD/MM/YYYY`.
- [ ] `npm test` and `npm run build` pass.

## Decisions (Opus's call, override if wrong)
- The pure logic lives in `pages/dead-seafood/allocation.ts` and `pages/statements/statement.ts`. Both are plain TS with relative `.ts` imports (`../../lib/calc.ts`) so that `node --test` can import them. Why: unit tests without a bundler.
- Quantity comparisons use integer grams (`Math.round(kg*1000)`), unless `calc.ts` already provides this. Why: avoids float errors in `remaining`.
- Record qty = sum of allocations, so it is never entered separately for linked records. Why: the "total = record qty" constraint then holds by construction.
- The duplicate-manual warning matches same supplier + seafood + record date, and it warns without blocking. Why: the brief says "potentially duplicated", which means a warning.
- Late-entered transactions are all unlocked transactions of the party dated before the start date. Why: the ERD has no entry timestamp to tell "late" apart from "old".
- The unallocated warning on supplier close is a warning, not a block. Why: the brief says "Provide warnings".
- Writes go through the setters of `useStore()` if 001 exposes them. Otherwise the page keeps local `useState` seeded from the store and reports the gap. Why: the scope forbids editing `mock/`.
- `AllocationTable` lives in `pages/dead-seafood/AllocationTable.tsx` and `StatementPreview` in `pages/statements/StatementPreview.tsx`. Why: the agreed layout puts them in this spec's folders.
- Print uses `window.print()` with `print:hidden` on the chrome and the traceability rows. Export is toast only. Why: export is visual only.
- Tabs are local state, not URL state. Why: nothing needs deep links to a tab.

## Scope
- May edit: `frontend/src/pages/dead-seafood/`, `frontend/src/pages/statements/`, `tests/fe-003-*`
- Must not touch: router, layout, `frontend/src/components/`, `frontend/src/lib/`, `frontend/src/mock/`, `package.json`, configs, `backend/`, `docs/`

## Tests (written test-first by the area worker)
Worker commits `test(003)` red first; tests are read-only after that commit.
- `tests/fe-003-allocation.test.mjs` covers: derived states (0, partial, full); rejecting a mixed supplier, mixed seafood, over-remaining or <= 0 allocation; over-allocation across two records; ROUND_HALF_UP compensation (for example 1,255 kg × 175.500 = 220.253 ₫, half-up at .5); the duplicate-manual match.
- `tests/fe-003-statements.test.mjs` covers: preset ranges (1–15, 16–28 in February 2027, 16–31, last 15 days); customer lines and total (net × price, rounded per line); customer lines carrying no supplier field; supplier lines including manual records; locked items being excluded while CANCELLED/released items are included again; late items detected before the start date; cancel allowed only from CLOSED.
- Runner: the existing `node --test tests/*.test.mjs`. No setup needed.

## Contract changes
- none (mock data only)

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, Vietnamese UI text, reuse the shared components and `@/lib/format` / `calc` from 001, smallest diff that passes
- Ask first (via `orca orchestration ask`): new dependencies, edits outside scope (for example a missing shared component or a missing store setter. Work around it locally first and report it), a test or contract that looks wrong
- Never: edit or delete tests after the red commit, write docs/memory or docs/specs, commit secrets, push or merge, add approval statuses or a stored allocation/seafood_dead status, show supplier data on the customer statement, add partial payments

## Open questions
- Should over-allocation and closing with unallocated dead seafood be hard blocks? Default: over-allocation is blocked and the unallocated warning only warns.
- Should a statement ID have a human code (for example `BK-2026-001`)? Default: show the mock id. New local statements get `BK-<yyyy>-<seq>`.

## Commands
- Test: `npm test`
- Build: `npm run build`
- Run: `npm run dev:web -- --host 127.0.0.1 --port 5901 --strictPort`

## Playwright
Use `playwright-cli` at viewports 1440x900 and 390x844. Screenshots go to `artifacts/screenshots/003/`.
1. `http://127.0.0.1:5901/dead-seafood`, tab 1: tick 2 rows from the same supplier and seafood, then click "Tạo phiếu từ đơn đã chọn". Lower one allocation, enter price 120, and save. Expected: a toast, one row now `Phân bổ một phần`, and the new record in tab 2 with its expanded links visible. Also tick rows from 2 suppliers. Expected: an inline error, and save is disabled. Screenshots `dead-seafood-1440.png` and `dead-seafood-390.png`.
2. `http://127.0.0.1:5901/statements`: choose Khách hàng, pick a customer, choose preset `Cả tháng`, and click "Xem trước". Expected: lines, a total, and no supplier name. Then "Chốt bảng kê" and confirm. Expected: the statement appears in "Lịch sử chốt sổ" as `Đã chốt`. Mark it settled. Expected: `Đã thanh toán`, and cancel is no longer available. Screenshots `statements-1440.png` and `statements-390.png`.

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths (if UI)
- Open issues / assumptions, including any gap found in 001 (missing shared component, store setter or route)

## Failure semantics
Non-zero test exit or a test changed after the red commit = Task failed (not a deliverable).
