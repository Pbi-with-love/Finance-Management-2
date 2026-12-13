---
area: fe
depends_on: [001]
parallel_with: [003, 004]
reads: [docs/memory/CONVENTIONS.md, docs/specs/001-fe-foundation.md, docs/product-brief.md, docs/erd.md, docs/agents/fe.md]
---

# Spec 002: FE daily pricing and customer sales (prototype)

## Goal
Replace the stub bodies of `/prices` (PAGE 05, Bảng giá hằng ngày) and of `/sales`, `/sales/create` and `/sales/:id` (PAGE 06, Phiếu khách) from `docs/product-brief.md` with a clickable, responsive UI prototype built on 001's mock store, shared components and lib. There is no backend and no login. Read only brief sections 3-6, PAGE 05, PAGE 06 and 7-10, plus 001's frozen interfaces (`docs/specs/001-fe-foundation.md`).

## Acceptance criteria
Pricing (`frontend/src/pages/prices/index.tsx`)
- [ ] `PageHeader` title "Bảng giá hằng ngày". Its actions hold a `DatePicker` for the selected date (default `todayBusinessDate()`), previous and next day buttons (`addDays`), "Hôm nay", "Sao chép giá" and "Lưu tất cả". Below that are the shadcn `Tabs` "Giá bán chung" and "Giá riêng khách hàng".
- [ ] General tab (`pages/prices/EditablePriceTable.tsx`): one row per active seafood with:
  - name and category (`labels.category`);
  - the previous available price (`previousDailyPrice(dailyPrices, { seafoodId, customerId: null, before: date })`, shown with `formatVnd` and `formatDate`, or "—");
  - the current price as a `CurrencyInput` (unit `thousand`);
  - the difference (`formatVnd` plus an up, down or equal Lucide icon);
  - "Cập nhật" (the saved row's `updatedAt`, as date and time).
  Tab moves to the next input. Enter commits the value and focuses the same input on the next row.
- [ ] Row states can be told apart without relying on color, using `StatusBadge` text plus an icon:
  - changed vs previous price: "Đổi giá";
  - unchanged: "Giữ giá";
  - missing, with no saved price and no draft for the date: "Chưa có giá";
  - unsaved draft: "Chưa lưu";
  - invalid, when `CurrencyInput` reports `null` for text that is not empty: an inline error "Giá không hợp lệ" with `invalid`, which also blocks saving.
- [ ] The header shows the unsaved count. "Lưu tất cả" opens a `ConfirmDialog` with the number of rows. On confirm it calls `saveDailyPrices(drafts)` and `toast.success`, then clears the drafts. Changing the date or tab with drafts asks via `ConfirmDialog`. Leaving the route asks via React Router `useBlocker` (001's router is a data router), and `beforeunload` warns as well.
- [ ] The "Sao chép giá" `Dialog` has two `DatePicker`s: source (default the selected date − 1) and destination (default the selected date). It runs `copyPrices` and loads the result as drafts on the destination date, then switches to it. Existing destination prices are kept unless the user ticks "Ghi đè N giá đã có", which asks for a second `ConfirmDialog`. Nothing is saved until "Lưu tất cả".
- [ ] Customer tab: a `CustomerCombobox`. Per seafood it shows:
  - the general price for the date;
  - a `CurrencyInput` for the customer price;
  - the effective suggested price (`findDailyPrice` with the draft applied, plus a `labels.priceSource` badge, or "Chưa có giá");
  - the difference against the general price.
  A row button "Xóa giá riêng" calls `removeDailyPrice(seafoodId, customerId, date)` after a `ConfirmDialog`, and the general price applies again. Drafts and the save confirmation work the same as on the general tab.
- [ ] Price history: a per-row icon button opens a `Dialog` listing that seafood's general prices for the 14 days up to the selected date (`formatDate`, `formatVnd`, and "Chưa có giá" for gaps).
- [ ] An earlier price is never put into the current input. The previous price is shown for reference only.
- [ ] `?demo=loading|empty|error` (`useDemoState`) shows `LoadingSkeleton variant="table"`, `EmptyState` or `ErrorState`.

Sales list (`frontend/src/pages/sales/index.tsx`)
- [ ] `PageHeader` "Phiếu khách", with a "Tạo phiếu" action linking to `/sales/create`.
- [ ] `FilterBar` with `onReset`. It holds:
  - `CustomerCombobox`, `SupplierCombobox` (matches sales with any item from that supplier) and `SeafoodCombobox` (any item with that seafood), each with `includeInactive`;
  - `DateRangePicker` with `presets`;
  - a settlement `Select` over `labels.settlement`;
  - `SearchInput` on the sale id or customer name.
  Filters combine with AND. Sales are sorted by date, newest first.
- [ ] `DataTable` columns: Mã phiếu (`id`), Ngày (`formatDate`), Khách hàng, Số dòng, Tổng bán (`formatQuantity`), Tổng chết, Thành tiền (the sum of `lineAmount(netQuantity(...), unitPrice)`), Trạng thái (`StatusBadge` from `saleSettlementState`) and Thao tác (Xem, Sửa, Xóa as icon buttons with `aria-label`).
- [ ] Sửa and Xóa are disabled when `saleLockReason` returns a reason, and a `Tooltip` shows it. Xóa opens `DeleteDialog` (`itemName` = the sale id), which calls `deleteSale` and `toast.success`. At 390px a `mobileCard` shows the same data and actions. Zero results show `EmptyState` with a "Xóa lọc" action.

Create and edit sale (`pages/sales/create.tsx`, `pages/sales/detail.tsx`, shared form `pages/sales/SaleForm.tsx`, rows `pages/sales/DynamicSaleItems.tsx`)
- [ ] Header fields: `CustomerCombobox`, `DatePicker` (default today) and an optional note (`Textarea`). Nothing pre-fills a supplier.
- [ ] `DynamicSaleItems` rows hold:
  - a select checkbox;
  - `SeafoodCombobox` and `SupplierCombobox`;
  - `QuantityInput` for sold and for dead;
  - net kg (read-only, `netQuantity`);
  - the suggested price with a `labels.priceSource` badge;
  - the actual price (`CurrencyInput`, prefilled from the suggestion and editable);
  - the line amount;
  - Duplicate and Remove icon buttons.
  Below the rows sit "Thêm hải sản" and "Áp dụng xưởng cho dòng đã chọn" (a `SupplierCombobox` plus a button that sets `supplierId` on the checked rows). At 390px each row becomes a stacked card with full-width inputs and no horizontal scroll.
- [ ] Suggestion: `findDailyPrice(dailyPrices, { seafoodId, customerId, date: saleDate })`. The source is `CUSTOMER` or `GENERAL`, and becomes `MANUAL` once the user edits the price. Changing the supplier never touches the price. Changing the customer or date re-suggests only rows whose source is not `MANUAL`. With no suggestion, the price stays empty and required, with the hint "Chưa có giá, nhập tay".
- [ ] Totals update as the user types, through `saleTotals`. A `FinancialSummary layout="stack"` shows Tổng bán, Tổng chết, Tổng tính tiền (kg) and Khách phải trả. At ≥ `lg` it is a sticky right column. Below `lg` it is a compact sticky bottom bar with the total and the primary action. No purchase price appears anywhere.
- [ ] `validateSale` errors show inline under each field (`invalid` on the inputs). Saving is blocked until it returns `{}`. A store `Error` thrown by `createSale` or `updateSale` shows as a form-level `Alert`.
- [ ] Actions on create: "Lưu phiếu" (`createSale`, toast, navigate to `/sales/<id>`), "Lưu và tạo phiếu mới" (`createSale`, toast, reset the form, keep the customer and date), and "Hủy" (asks with `ConfirmDialog` if dirty, then goes to `/sales`). `useBlocker` guards a dirty form.
- [ ] `/sales/:id` opens in read-only detail: header, the items table (mobile cards), the `FinancialSummary` and a settlement `StatusBadge`.
  - "Sửa" switches to `SaleForm` prefilled from the sale. Every row starts as `MANUAL`, so the saved prices are kept. "Lưu" calls `updateSale` and returns to read-only.
  - When `saleLockReason` returns a reason, an `Alert` banner shows it and there is no Sửa or Xóa.
  - An unknown id shows `ErrorState` with a link back to `/sales`.
  - The mobile bottom nav is visible on this route, so the edit-mode sticky bar sits above it (`bottom-16 lg:bottom-0`).
- [ ] Saved sales keep their own `unitPrice`. Later changes to daily prices never alter them.

All screens
- [ ] They work at 1440px, 768px and 390px with no horizontal page scroll at 390px. Every control is reachable by keyboard with a label (`Label htmlFor` or `aria-label`). UI text is in Vietnamese.
- [ ] `npm test` and `npm run build` pass.

## Decisions (Opus's call, override if wrong)
- Files follow 001's router: `pages/prices/index.tsx`, `pages/sales/index.tsx`, `pages/sales/create.tsx` and `pages/sales/detail.tsx` (default exports). New local modules sit next to them.
- Edit happens in place on `/sales/:id` with a mode toggle, because 001 owns the router and has no edit route. `SaleForm.tsx` is shared by create and detail.
- Settlement uses 001's `saleSettlementState` and `labels.settlement`. Sale "locked" mirrors the store rules for `updateSale` and `deleteSale` (any item allocated, or in an active statement), so the UI disables actions before the store throws.
- Copy covers general and customer rows of the source date and keeps existing destination values by default, as the brief says.
- Price drafts live in page state keyed by `seafoodId|customerId`, and the store is written only on "Lưu tất cả".
- Totals reuse `netQuantity` and `lineAmount` from `lib/calc.ts`. Quantities are summed in integer grams.

## Scope
- May edit: `frontend/src/pages/prices/`, `frontend/src/pages/sales/`, `tests/fe-002-*`
- Must not touch: `frontend/src/app/`, `frontend/src/components/`, `frontend/src/lib/`, `frontend/src/mock/`, `frontend/style.css`, `frontend/main.tsx`, `package.json`, `vite.config.ts`, `tsconfig*.json`, `backend/`, `docs/`

## Tests (written test-first by the area worker)
Worker commits `test(002)` red first; tests are read-only after that commit. The logic modules use relative `.ts` imports only (`../../lib/calc.ts`, `import type` from `../../mock/types.ts`), so `node --test` loads them. Tests seed data with `createSeedDb('2026-12-13')` from `frontend/src/mock/data.ts` or with literals.
- `tests/fe-002-prices.test.mjs` tests `pages/prices/copyPrices.ts`, which exports `copyPrices(prices: DailyPrice[], sourceDate, destDate, overwrite: boolean): { result: Omit<DailyPrice, 'updatedAt'>[]; conflicts: number }`. It returns only destination-date rows. Cases:
  - an empty destination gets every source row, general and customer, with `priceDate = destDate`;
  - existing destination prices are kept when `overwrite=false`, and `conflicts` counts them;
  - `overwrite=true` replaces them;
  - destination rows with no source counterpart are kept;
  - the input array is not mutated.
- `tests/fe-002-sales.test.mjs` tests `pages/sales/saleLogic.ts`, which exports:
  - `saleTotals(items: { soldQuantity: number; deadQuantity: number; unitPrice: number | null }[]) => { sold, dead, net, amount }`. Cases: `0.1 + 0.2` sold gives `0.3`; one line of `0.325 kg × 175500` gives `57038`; the amount is the sum of the rounded lines; a null price counts as 0.
  - `validateSale({ customerId: string | null, saleDate: string | null, items: { seafoodId: string | null; supplierId: string | null; soldQuantity: number | null; deadQuantity: number | null; unitPrice: number | null }[] }) => Record<string, string>`. Keys are `customerId`, `saleDate`, `items` and `items.<i>.<field>`. The messages are Vietnamese, and `{}` means valid. There is one case each for: no items; missing customer, date, seafood, supplier or price; sold ≤ 0; negative dead; dead > sold; negative price. Plus one valid sale. A null dead counts as 0.
  - `saleLockReason(db: Pick<Db, 'saleItems' | 'seafoodDeadItems' | 'statements' | 'statementItems'>, saleId) => string | null`. It returns "Phiếu đã chốt bảng kê" when any item has `activeStatementFor`, "Phiếu đã có hàng chết được phân bổ" when any item has `allocatedQuantity > 0`, else `null`. Tested on the seed: a sale in the CLOSED customer statement, a sale with an allocated item, an open sale, and a sale whose items were released by the CANCELLED statement.
- Runner: the existing `npm test` (`node --test tests/*.test.mjs`). No setup is needed.

## Contract changes
- none (FE-only prototype on mock data).

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes. Use 001's shared components, `lib` and store exactly as frozen. Design with `ui-ux-pro-max` per `docs/agents/fe.md`.
- Ask first (via `orca orchestration ask`): new dependencies, schema changes, edits outside scope, a test or contract that looks wrong, a 001 interface that does not do what this spec says
- Never: edit or delete tests after the red commit, write docs/memory or docs/specs, commit secrets, push or merge. Never show purchase prices or dead-seafood compensation prices on these pages, never auto-fill a price from an earlier date, and never add a login.

## Open questions
- A sale whose items are only partly in a statement shows "Đã chốt" (001's `saleSettlementState`). Default: no "partial" state.

## Commands
- Test: `npm test && npm run build`
- Run: `npm run dev:web` (Vite is pinned to `127.0.0.1:5901`, strictPort)

## Playwright
UI flows to verify with `playwright-cli` at 1440x900 and 390x844 (each flow at both sizes). Screenshots go to `artifacts/screenshots/002/<flow>-<width>.png`.
1. `http://127.0.0.1:5901/prices` -> the two seafood with no price today show "Chưa có giá" -> type a price in two rows and press Enter -> both show "Chưa lưu" and the header count is 2 -> "Lưu tất cả", confirm -> success toast and the badges are gone. Then "Sao chép giá" from yesterday onto today -> the saved values are kept -> the "Giá riêng khách hàng" tab, pick a customer, set one price, save, then "Xóa giá riêng" it.
2. `http://127.0.0.1:5901/sales` -> filter by a customer and "Chưa chốt" -> the rows (cards at 390px) match -> on a sale in a closed statement, Sửa and Xóa are disabled with a tooltip.
3. `http://127.0.0.1:5901/sales/create` -> "Lưu phiếu" when empty shows inline errors -> pick a customer and two items with different suppliers -> the suggested price and its source badge appear -> set dead > sold, see the inline error, fix it -> the totals update -> "Lưu phiếu" goes to `/sales/<new id>`.
4. `http://127.0.0.1:5901/sales/<id from flow 3>` -> read-only detail -> "Sửa", change a quantity, "Lưu" -> the total updates. Then `/sales/PK9999` shows `ErrorState`.

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths (if UI)
- Open issues / assumptions

## Failure semantics
Non-zero test exit or a test changed after the red commit = Task failed (not a deliverable).
