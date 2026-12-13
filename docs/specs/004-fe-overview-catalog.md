---
area: fe
depends_on: [001]
parallel_with: [002, 003]
reads: [docs/memory/CONVENTIONS.md, docs/memory/ARCHITECTURE.md, docs/specs/001-fe-foundation.md, docs/product-brief.md]
---

# Spec 004: FE overview and catalog (dashboard, partners, seafood, backup)

## Goal
Replace the 001 stub bodies with a clickable, responsive UI prototype on the mock store for PAGE 02 (dashboard), PAGE 03 (customers and suppliers, with both detail views), PAGE 04 (seafood catalog) and PAGE 09 (backup and data) of `docs/product-brief.md`. There is no backend and no login. Import, export and restore are visual only, but every state they have must be reachable by clicking.

## Acceptance criteria
Product-brief sections: read `## 5`, `## 7` to `## 10`, `PAGE 02`, `PAGE 03`, `PAGE 04` and `PAGE 09` only.
- All UI text is in Vietnamese.
- Format money, quantities and dates with `frontend/src/lib/format.ts`: `formatVnd`, `formatQuantity`, `formatDate`, `formatDateLong`. Category, statement-status, allocation and settlement labels come from `labels.*`.
- The business date is `todayBusinessDate()` (the seed is `createSeedDb(today)`, so it is relative to today).
- Data and mutators come from `useStore()` in `@/mock/store`: `customers`, `suppliers`, `seafood`, `dailyPrices`, `sales`, `saleItems`, `seafoodDead`, `seafoodDeadItems`, `statements`, `backups`, `addCustomer`, `updateCustomer`, `setCustomerActive`, `addSupplier`, `updateSupplier`, `setSupplierActive`, `addSeafood`, `updateSeafood`, `setSeafoodActive` and `createBackup`.

Pure logic: `frontend/src/pages/dashboard/metrics.ts`, unit-tested. It is plain TS with `import type` from `../../mock/types.ts` and value imports from `../../lib/calc.ts`. A range is `{ from: string; to: string }` (ISO dates, inclusive). Every function takes the store's `Db` (or a `Pick<Db, ...>`):
- [ ] `netSales(db, range)` = Σ `lineAmount(netQuantity(soldQuantity, deadQuantity), unitPrice)` over the sale items whose sale's `saleDate` is in the range.
- [ ] `dailyNetSales(db, range)` returns `{ date, amount }[]`, with one entry per day from `from` to `to` (use `addDays`) and 0 for days that have no sales.
- [ ] `deadCompensation(db, range)` = Σ `lineAmount(deadQuantity, unitPrice)` over the `seafoodDead` records whose `recordDate` is in the range.
- [ ] `unallocated(saleItem, seafoodDeadItems)` = `max(0, netQuantity(deadQuantity, allocatedQuantity(saleItem.id, seafoodDeadItems)))`.
- [ ] `unallocatedBySupplier(db)` returns `Map<supplierId, kg>` and leaves out suppliers whose total is 0. `totalUnallocated(db)` is its sum, rounded to 3 decimals.
- [ ] `outstandingByCustomer(db)` returns `Map<customerId, VND>` = Σ `totalAmount` over `type === 'CUSTOMER'` statements with status `CLOSED`. `settledTotal(db, range)` = Σ `totalAmount` over CUSTOMER statements with status SETTLED whose `settledAt` date is in the range.
- [ ] `customerStats(db, customerId)` returns `{ salesCount, lastSaleDate: string | null }`. `supplierStats(db, supplierId)` returns `{ customersServed, deadRecorded, unallocated }`. `customersServed` counts distinct `sale.customerId` over the supplier's sale items. `deadRecorded` = Σ `seafoodDead.deadQuantity`.
- [ ] `missingPrices(db, date)` returns the active seafood for which `findDailyPrice(dailyPrices, { seafoodId, customerId: null, date })` is `null`.

Dashboard (`pages/dashboard/index.tsx`, `/dashboard`):
- [ ] `PageHeader title="Tổng quan"`. Its `actions` hold the business date (`formatDateLong`), `<DateRangePicker presets value onChange>` (the default is the "7 ngày qua" range `{ from: addDays(today, -6), to: today }`) and a primary button "Tạo phiếu khách" that links to `/sales/create`.
- [ ] Four summary cards (`FinancialSummary` or `ui/card`):
  - net sales for the period;
  - dead compensation for the period;
  - unallocated dead kg (current);
  - outstanding closed customer statements (current). This card says in text "chưa thu" (not cash received) and has a separate secondary line, `settledTotal`, labelled "Đã thanh toán trong kỳ".
  - Nothing about profit, inventory, purchase cost or stock appears.
- [ ] Sections:
  - a daily net-sales trend built on `ui/chart` (recharts), with an sr-only list of the date and amount for each day;
  - recent customer sales (5, each links to `/sales/:id`);
  - recent dead-seafood records (5, links to `/dead-seafood`);
  - the top 5 customers by outstanding balance (each links to `/partners/customers/:id`);
  - suppliers with unallocated dead seafood (each links to `/partners/suppliers/:id`);
  - active seafood missing today's general price (links to `/prices`).
- [ ] Quick actions: Tạo phiếu khách `/sales/create`, Cập nhật bảng giá `/prices`, Tạo phiếu cua chết `/dead-seafood`, Xem bảng kê `/statements`.

Partners (`pages/partners/index.tsx`, `/partners`):
- [ ] `PageHeader title="Khách & xưởng"`, with `ui/tabs` "Khách hàng" and "Xưởng". Each tab has a `FilterBar` holding a `SearchInput` (a case-insensitive name `includes` match) and an active filter (Tất cả / Đang hoạt động / Ngừng hoạt động). The header action is "Thêm khách hàng" or "Thêm xưởng".
- [ ] The customer `DataTable` has these columns: name, sales count, outstanding closed-statement amount, a `StatusBadge` (`success` "Đang hoạt động" / `neutral` "Ngừng hoạt động"), last transaction date ("—" when there is none) and a row-actions dropdown (Xem chi tiết, Sửa, Ngừng hoạt động / Kích hoạt lại).
- [ ] The supplier `DataTable` has these columns: name, customers served, recorded dead kg, unallocated dead kg, status and the same actions.
- [ ] Both tables pass `mobileCard` so they render as record cards below `md`, and `onRowClick` opens the detail page.
- [ ] The Add/Edit `ui/dialog` has one name field. On submit it calls `addCustomer` / `updateCustomer` / `addSupplier` / `updateSupplier`. It catches any thrown `Error` and shows `error.message` inline under the field (for example "Tên đã tồn tại"), keeping the dialog open. On success it shows `toast.success`. The customer form has no supplier field.
- [ ] Deactivating goes through `ConfirmDialog` (`tone="destructive"`) and then `setCustomerActive` / `setSupplierActive`. Reactivating needs no confirmation. No delete action exists anywhere.

Customer detail (`pages/partners/customer-detail.tsx`, `/partners/customers/:id` via `useParams`):
- [ ] Shows the customer info (name, status, `createdAt`) with Sửa and Ngừng hoạt động / Kích hoạt lại, plus the outstanding balance.
- [ ] Sales history is filtered by a `DateRangePicker presets`. Its rows show the date, the amount and a settlement badge (`saleSettlementState`, `labels.settlement`) and link to `/sales/:id`.
- [ ] Customer-specific daily prices: the `dailyPrices` with this `customerId` inside the same range, each shown next to the general price for that date and seafood.
- [ ] Statement history: the period, the total and a `labels.statementStatus` badge, linking to `/statements`.
- [ ] An unknown id shows `ErrorState title="Không tìm thấy khách hàng"` with a link back to `/partners`.

Supplier detail (`pages/partners/supplier-detail.tsx`, `/partners/suppliers/:id`):
- [ ] Shows the supplier info and actions, plus:
  - the customers served (each links to their detail page);
  - related sale items (date, customer, seafood, sold and dead kg, an `allocationState` badge), with the same range filter;
  - dead-seafood records (a record with no `seafoodDeadItems` shows `labels.manualDeadRecord`);
  - unallocated dead seafood for each sale item;
  - supplier statement history.
- [ ] An unknown id shows `ErrorState title="Không tìm thấy xưởng"`.

Seafood (`pages/seafood/index.tsx`, `/seafood`):
- [ ] `PageHeader title="Danh mục hải sản"` with the action "Thêm hải sản". A `FilterBar` holds search, a category filter (Tất cả plus `labels.category`) and an active filter.
- [ ] The `DataTable` (with `mobileCard`) has these columns: name, `labels.category[category]`, unit "kg", status badge, last updated (`formatDate(updatedAt.slice(0, 10))`) and actions (Sửa, Ngừng hoạt động / Kích hoạt lại, the same confirmation rule as partners).
- [ ] The Add/Edit dialog has a name field and a category `ui/select`, and calls `addSeafood` / `updateSeafood` with the same inline-error handling. It has no price, stock or inventory fields.

Backup (`pages/backup/index.tsx`, `/backup`):
- [ ] `PageHeader title="Sao lưu & dữ liệu"`. Three visually separate sections, in this order: Sao lưu, Nhập dữ liệu cũ and Khôi phục. Khôi phục has a restrained destructive style.
- [ ] Sao lưu:
  - "Tạo bản sao lưu" shows a spinner for about 800 ms, then calls `createBackup()` and shows `toast.success`.
  - The backup-history table comes from `backups` (date, `kind`, `sizeKb`), newest first. "Lần sao lưu gần nhất" is the newest entry's `createdAt`.
  - "Xuất toàn bộ dữ liệu" and "Tải JSON" are visual only: a spinner, then a toast. Nothing is downloaded.
  - A note says that backups never contain passwords, API keys or secrets.
- [ ] Nhập dữ liệu cũ:
  - A 6-step stepper: Tải tệp → Kiểm tra cấu trúc → Xem trước → Bản ghi lỗi/trùng → Xác nhận → Kết quả.
  - Step 1 is a dropzone that also has a file input. A file name that does not end in `.json` gives an inline validation error. It also has the demo buttons "Dùng tệp mẫu hợp lệ" and "Dùng tệp mẫu lỗi"; the second leads to a schema-error state with "Thử lại".
  - The preview shows static mock counts (new / duplicate / invalid) for Khách hàng, Xưởng, Hải sản, Bảng giá, Phiếu khách, Phiếu cua chết and Bảng kê. Duplicates are labelled "Bỏ qua, không ghi đè".
  - The result step shows the imported and skipped counts.
  - Every step has Quay lại / Hủy.
  - It does not call `importData`.
- [ ] Khôi phục:
  - A button opens a `ui/dialog` that explains the consequences.
  - The confirm button stays disabled until all three are true: the "Sao lưu dữ liệu hiện tại" step is done (it calls `createBackup()`), a sample file has passed simulated validation, and the user has typed `KHÔI PHỤC`.
  - It then shows progress (`ui/progress`) and a success state.
  - It does not call `restoreData`.

States and accessibility:
- [ ] Dashboard, partners, both detail pages and seafood read `useDemoState()`. `?demo=loading` renders `LoadingSkeleton` (`variant` `cards` or `table`), `?demo=empty` renders `EmptyState`, and `?demo=error` renders `ErrorState` with `onRetry` that navigates to the same path without the param.
- [ ] Every control is keyboard-reachable with visible focus. There is no horizontal page scroll at 390px.

## Decisions (Opus's call, override if wrong)
- All derivations live in `pages/dashboard/metrics.ts`, which partners also imports. They are shared across this spec's folders without touching `lib/`, and the file can be tested under `node --test`.
- Net sales = `lineAmount(netQuantity(sold, dead), unitPrice)`. This reuses 001's per-line rounding, and dead quantity reduces what the customer pays.
- The unallocated and outstanding values are current snapshots that ignore the period. They are backlogs, not flows, and the card labels say "hiện tại".
- Name validation is the store's (it throws `'Tên đã tồn tại'` and the empty-name messages). The page shows `error.message`, so there is no second validator.
- Partners and seafood are never deleted, only deactivated. This is the simplest way to meet "no permanent deletion of referenced records".
- The trend chart uses 001's `ui/chart` (recharts is already installed), with an sr-only text list for screen readers.
- Backup history is real (`createBackup` and `backups`), because 001 provides it. Export, download, import and restore stay visual, as agreed, and restore never calls `restoreData`, so the demo data is never wiped.
- Import uses static counts and demo-file buttons. The legacy HTML-app JSON format is unknown, so parsing it would be invented.
- Links into 002 and 003 use the routes in `app/router.tsx`: `/sales/:id`, `/sales/create`, `/prices`, `/dead-seafood` and `/statements`. Statements have no detail route.

## Scope
- May edit: `frontend/src/pages/dashboard/`, `frontend/src/pages/partners/`, `frontend/src/pages/seafood/`, `frontend/src/pages/backup/` and `tests/fe-004-*`. Screenshots go to `artifacts/screenshots/004/` (gitignored).
- Must not touch: `frontend/src/app/`, `frontend/src/components/`, `frontend/src/lib/`, `frontend/src/mock/`, other `pages/` folders, `package.json`, configs, `backend/` and `docs/`.

## Tests (written test-first by the area worker)
Worker commits `test(004)` red first; tests are read-only after that commit.
- `tests/fe-004-metrics.test.mjs` imports `../frontend/src/pages/dashboard/metrics.ts`. It uses small inline fixtures for the edge cases, plus `createSeedDb(today)` from `../frontend/src/mock/data.ts` for the seed check. It covers every function under "Pure logic":
  - a range boundary day is included;
  - a sale item with dead = sold nets 0;
  - an allocation of more than the dead quantity clamps to 0;
  - quantities like 0,1 + 0,2 come out to 3 decimals;
  - CANCELLED and SETTLED statements are excluded from outstanding;
  - `dailyNetSales` fills days that have no sales with 0;
  - `missingPrices(seed, today)` returns exactly HS006 and HS007, and not the inactive HS008.
- Runner setup: none. `npm test` already runs `tests/*.test.mjs`. UI is verified by the Playwright flows below.

## Contract changes
- none (FE-only prototype on the mock store)

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, keep the diff as small as passes, reuse 001's shared components and store mutators instead of building your own, and import `toast` from `sonner` directly.
- Ask first (via `orca orchestration ask`): new dependencies, edits outside scope, a test or a 001 interface that looks wrong.
- Never: edit or delete tests after the red commit, write docs/memory or docs/specs, add a delete action, add price, stock or profit fields, call `restoreData`/`importData`, add login, commit secrets, push or merge.

## Open questions
- Should the outstanding and unallocated cards follow the selected period? Default: no, they show current totals.

## Commands
- Test: `npm test && npm run build`
- Run: `npm run dev:web` (Vite is pinned to `127.0.0.1:5901` with `strictPort`; check first with `lsof -nP -iTCP:5901 -sTCP:LISTEN`)

## Playwright
Run each flow at 1440x900 and at 390x844 (`playwright-cli resize`). Screenshots go to `artifacts/screenshots/004/<flow>-<width>.png`. Base URL: `http://127.0.0.1:5901`.
1. `/dashboard` -> pick the preset "Cả tháng" -> the net-sales card and trend change; click the top outstanding customer -> `/partners/customers/<id>`.
2. `/partners` -> type "biển" in search -> only "Nhà hàng Biển Xanh" remains; click "Thêm khách hàng" and submit "nhà hàng biển xanh" -> the inline error "Tên đã tồn tại"; submit a new name -> a toast and a new row (a card at 390).
3. `/partners` -> Xưởng tab -> Ngừng hoạt động on "Xưởng Cà Mau" -> confirm -> the badge reads "Ngừng hoạt động"; Xem chi tiết -> the supplier detail shows its customers, sale items, dead records and unallocated sections.
4. `/partners/customers/KH001` -> the sales history, customer prices, statements and outstanding sections render; `/partners/customers/KH999` -> ErrorState.
5. `/seafood` -> category Cua -> only the 4 crab rows; edit "Cua y" to "cua gạch" -> the inline error "Tên đã tồn tại"; `/seafood?demo=empty` -> EmptyState.
6. `/backup` -> Tạo bản sao lưu -> a spinner, then a new history row at the top; Dùng tệp mẫu lỗi -> a schema error; Dùng tệp mẫu hợp lệ -> step through to Kết quả; Khôi phục -> confirm stays disabled until the backup step is done, validation has passed and `KHÔI PHỤC` is typed.

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths (12: 6 flows × 2 widths)
- Open issues / assumptions

## Failure semantics
Non-zero test exit or a test changed after the red commit = Task failed (not a deliverable).
