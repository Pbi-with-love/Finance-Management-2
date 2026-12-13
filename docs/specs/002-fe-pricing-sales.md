---
area: fe
depends_on: [001]
parallel_with: [003, 004]
reads: [docs/memory/CONVENTIONS.md, docs/product-brief.md, docs/erd.md, docs/agents/fe.md]
---

# Spec 002: FE daily pricing and customer sales (prototype)

## Goal
Build PAGE 05 (`/prices`, Bảng giá hằng ngày) and PAGE 06 (`/sales`, `/sales/create`, `/sales/:id`, Phiếu khách) of `docs/product-brief.md` as a clickable, responsive UI prototype on the mock store from spec 001. No backend. Read only the brief sections 3-6, PAGE 05, PAGE 06, and 7-10.

## Acceptance criteria
Pricing (`/prices`)
- [ ] Header: selected date (DD/MM/YYYY), previous day, next day, "Hôm nay", "Sao chép giá" and "Lưu tất cả" buttons. Tabs: "Giá bán chung" and "Giá riêng khách hàng".
- [ ] General tab (`EditablePriceTable`): one row per active seafood with name, category, previous available price (the latest general price before the selected date, with its date), current price input, difference (₫ and an up/down/equal icon), and last updated. Prices are typed in thousands (`175,5` → 175.500 ₫). Tab moves to the next input, and Enter commits the value and moves to the next row.
- [ ] Row states can be told apart without relying on color: changed, unchanged, missing (no price for the date, with the "Chưa có giá" badge), unsaved (a dot plus "Chưa lưu"), and invalid (inline error for a negative value or one that cannot be parsed, which also blocks saving).
- [ ] The unsaved count shows in the header. "Lưu tất cả" opens a ConfirmDialog with the number of changed rows, then writes the changes to the store, shows a success toast and clears the unsaved state. Changing the date or tab with unsaved edits asks for confirmation first, and `beforeunload` warns as well.
- [ ] Copy dialog: source date (defaults to the previous day) and destination date (defaults to the selected date). Copying fills the destination as unsaved drafts and switches to that date. Prices already on the destination are kept unless the user ticks "Ghi đè N giá đã có", which asks for a second confirmation. No price is saved until "Lưu tất cả".
- [ ] Customer tab: a CustomerCombobox. Per seafood it shows the general price, the customer price input, the effective suggested price (the customer price, else the general one, else "Chưa có giá"), and the difference against the general price. A per-row "Xóa giá riêng" button removes the customer price, and the general price applies again.
- [ ] Price history: a per-row history action opens a dialog listing that seafood's general prices for the last 14 days that have a price.
- [ ] Yesterday's price is never applied silently. The previous price is shown for reference only.

Sales list (`/sales`)
- [ ] "Tạo phiếu" button. FilterBar with customer, supplier, seafood, date range, settlement state (Chưa chốt / Đã chốt / Đã thanh toán), and a search on sale ID or customer name. Filters combine with AND.
- [ ] Columns: sale ID, date, customer, number of items, total sold kg, total dead kg, net payable ₫, settlement state badge (text plus icon), and actions (Xem, Sửa, Xóa). Sửa and Xóa are disabled, with a tooltip giving the reason, when the sale is locked: any of its items is in a non-released item of a CLOSED or SETTLED statement, or (for Xóa) has a dead allocation. Xóa goes through DeleteDialog.
- [ ] At 390px the table becomes record cards with the same data and actions. Empty and no-results states use EmptyState.

Create and edit sale (`/sales/create`, `/sales/:id`)
- [ ] Header fields: customer, sale date (default today), optional note. Nothing pre-fills a supplier from the customer.
- [ ] `DynamicSaleItems`: each row has a seafood, a supplier, sold kg, dead kg, net kg (read-only), the suggested price with its source badge ("Giá chung", "Giá riêng KH" or "Nhập tay"), the actual price (prefilled from the suggestion and editable, entered in thousands), the line amount, and remove and duplicate buttons. Plus "Thêm hải sản" and "Áp dụng xưởng cho các dòng đã chọn" (a row checkbox plus a SupplierCombobox).
- [ ] The suggestion comes from the `lib/calc.ts` priority lookup for (customer, sale date, seafood). Changing the supplier never changes the suggestion or the price. Changing the customer or date re-suggests only for rows whose price the user has not edited. With no price, the price field is empty and required, with the hint "Chưa có giá, nhập tay".
- [ ] All values recompute as the user types: net = sold − dead, line amount = ROUND_HALF_UP(net × price) through `lib/calc.ts`, total = the sum of rounded line amounts. FinancialSummary shows total sold, total dead, total billable kg and the total payable. It is sticky on the right at 1440px and a compact sticky bottom bar at 390px. No purchase price appears anywhere.
- [ ] Validation (`validateSale`) shows inline errors under each field for: no items, missing customer, date, seafood, supplier or price, sold ≤ 0, negative dead, dead > sold, and a negative or unparseable price. Saving is blocked until it passes.
- [ ] Actions are "Lưu phiếu" (save to the store, toast, go to `/sales/:id`), "Lưu và tạo phiếu mới" (save, toast, reset the form), and "Hủy" (confirms first if the form is dirty, then goes to `/sales`).
- [ ] `/sales/:id` opens in read-only detail: header, items, summary, settlement badge. "Sửa" switches the same form into edit mode, and "Lưu" updates the sale in place. Locked sales show a banner and no Sửa. An unknown id shows ErrorState with a link back to `/sales`.
- [ ] Saved sales keep their own `unitPrice`. Later edits to the price table do not change existing sales.

All screens
- [ ] They work at 1440px, 768px and 390px with no horizontal page scroll on 390px forms. Inputs are full width on mobile and use `inputMode="decimal"`. Every control is reachable by keyboard and has a visible focus ring and a label. UI text is in Vietnamese.
- [ ] `npm test` and `npm run build` pass.

## Decisions (Opus's call, override if wrong)
- `EditablePriceTable.tsx` lives in `pages/prices/` and `DynamicSaleItems.tsx` in `pages/sales/` (agreed layout; 001 owns `components/shared`).
- The pure logic sits next to the pages so it can be unit tested: `pages/prices/copyPrices.ts` and `pages/sales/saleLogic.ts`. These use relative `.ts` imports only (Node runs them through type stripping, the same way `tests/app.test.mjs` imports backend `.ts`).
- Copy covers general and customer-specific rows of the source date. It keeps existing values by default, as the brief says.
- "Last updated" shows the date of the latest saved price for that row, because the agreed `DailyPrice` type has no timestamp. This is reported as a gap and not added to the types.
- Settlement state is derived per sale, ignoring CANCELLED statements and released items: every item in a SETTLED statement gives Đã thanh toán, any item in a CLOSED or SETTLED one gives Đã chốt, otherwise Chưa chốt. Locked means any item sits in CLOSED or SETTLED.
- Edit happens in place on `/sales/:id` (a mode toggle), so no new route is needed. 001 owns the router.
- Routing: use whatever module 001 maps `/sales/create` and `/sales/:id` to. If all three routes point to `pages/sales/index.tsx`, it switches on `useParams` and `useLocation`. If 001 points them at files under `pages/sales/`, fill those files.
- Mock writes go through `useStore()` mutators. If 001's store has no mutator for daily prices or sales, keep a small module-level overlay inside the page folder, so a saved sale still opens on `/sales/:id`, and report the missing mutator.
- If a shared component or `lib` helper is missing (for example a parser for prices typed in thousands), write a local one in the page folder and report it. Never edit outside scope.
- Leave guard: a confirm on in-page navigation plus `beforeunload`. Use React Router `useBlocker` only if 001 built a data router.
- Quantities are summed in integer grams (`Math.round(kg*1000)`) to avoid float drift.

## Scope
- May edit: `frontend/src/pages/prices/`, `frontend/src/pages/sales/`, `tests/fe-002-*`
- Must not touch: `frontend/src/components/`, `frontend/src/lib/`, `frontend/src/mock/`, the router or layout, `package.json`, `vite.config.ts`, `tsconfig.json`, `backend/`, `docs/`

## Tests (written test-first by the area worker)
Worker commits `test(002)` red first; tests are read-only after that commit.
- `tests/fe-002-prices.test.mjs` covers `copyPrices(prices, sourceDate, destDate, overwrite) => { result: DailyPrice[], conflicts: number }`, which returns only destination-date rows. Cases: an empty destination gets every source row (general and customer) with `priceDate = destDate`; existing destination prices are kept when `overwrite=false` and `conflicts` counts them; `overwrite=true` replaces them; the input array is not mutated; an empty source gives the existing destination rows unchanged.
- `tests/fe-002-sales.test.mjs` covers four functions:
  - `saleTotals(items) => { sold, dead, net, amount }`. Items are `{ soldQuantity, deadQuantity, unitPrice }` with kg numbers and VND integers. Cases: three-decimal sums are exact (`0.1+0.2` gives `0.3`); `0.325 kg × 175500` gives a line of `57038` (half-up); the total is the sum of rounded lines; a null price counts as 0.
  - `validateSale({ customerId, saleDate, items })` returns a `Record<string, string>` with keys `customerId`, `saleDate`, `items` and `items.<i>.<field>`. An empty object means valid. There is one case for each rule in the validation criterion, plus one valid sale.
  - `settlementState(saleItemIds, statementItems, statements)` returns `'UNSETTLED' | 'CLOSED' | 'SETTLED'`. Cases: no links, CLOSED, all SETTLED, a mix of SETTLED and unlinked, a released item, and a CANCELLED statement.
  - `isSaleLocked(...)` uses the same arguments.
- Runner: the existing `npm test` (`node --test tests/*.test.mjs`). No setup is needed.

## Contract changes
- none (FE-only prototype on mock data).

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes. Reuse 001's shared components, `lib/format.ts` and `lib/calc.ts` before writing anything local. Design with `ui-ux-pro-max` per `docs/agents/fe.md`.
- Ask first (via `orca orchestration ask`): new dependencies, schema changes, edits outside scope, a test or contract that looks wrong
- Never: edit or delete tests after the red commit, write docs/memory or docs/specs, commit secrets, push or merge. Never show purchase prices or dead-seafood compensation prices on these pages, and never auto-fill a price from a previous day.

## Open questions
- The settlement filter has 3 states. A sale whose items are split across statements shows "Đã chốt". Default: no "partial" state.
- "Last updated" uses the price date because the type has no timestamp. Default: accept it. Otherwise 001 adds `updatedAt` to `DailyPrice`.

## Commands
- Test: `npm test && npm run build`
- Run: `npm run dev:web -- --host 127.0.0.1 --port 5901 --strictPort`

## Playwright
UI flows to verify with `playwright-cli` at 1440x900 and 390x844 (each flow at both sizes). Screenshots go to `artifacts/screenshots/002/<flow>-<width>.png`.
1. `http://127.0.0.1:5901/prices` -> type a new price in two rows, press Enter -> both rows are marked "Chưa lưu" and the header count is 2 -> "Lưu tất cả", confirm -> success toast and the marks are gone. Then "Sao chép giá" from the previous day onto a date that has prices -> the existing ones are kept -> the "Giá riêng khách hàng" tab, pick a customer, set and then remove one customer price.
2. `http://127.0.0.1:5901/sales` -> filter by a customer and "Chưa chốt" -> the rows (cards at 390px) match -> Sửa and Xóa are disabled on a locked sale.
3. `http://127.0.0.1:5901/sales/create` -> "Lưu phiếu" when empty shows inline errors -> pick a customer and two items with different suppliers -> the suggested price and its source badge appear -> set dead > sold, see the inline error, fix it -> the totals update -> "Lưu phiếu" goes to `/sales/:id`.
4. `http://127.0.0.1:5901/sales/<id from flow 3>` -> read-only detail -> "Sửa", change a quantity, "Lưu" -> the total updates. `/sales/unknown` shows ErrorState.

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths (if UI)
- Open issues / assumptions, including every 001 gap you worked around (missing store mutators, shared components, or lib helpers)

## Failure semantics
Non-zero test exit or a test changed after the red commit = Task failed (not a deliverable).
