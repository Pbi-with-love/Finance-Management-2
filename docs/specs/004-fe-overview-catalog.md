---
area: fe
depends_on: [001]
parallel_with: [002, 003]
reads: [docs/memory/CONVENTIONS.md, docs/specs/001-fe-foundation.md, docs/erd.md, docs/product-brief.md]
---

# Spec 004: FE overview and catalog (dashboard, partners, seafood, backup)

## Goal
Build a clickable, responsive UI prototype on mock data for PAGE 02 (dashboard), PAGE 03 (customers and suppliers, with both detail views), PAGE 04 (seafood catalog) and PAGE 09 (backup and data) from `docs/product-brief.md`. This spec builds on the shell, shared components, `lib/` and `mock/` that 001 provides. There is no backend. Import, export and restore are visual only, but every state they have must be reachable by clicking.

## Acceptance criteria
Product-brief sections: read `## 5`, `## 7` to `## 10`, `PAGE 02`, `PAGE 03`, `PAGE 04` and `PAGE 09` only. All UI text is in Vietnamese. Money, quantities and dates use 001's `lib/format.ts` (for example `3.605.000 ₫`, `21,6 kg`, `13/12/2026`).

Pure logic (`frontend/src/pages/dashboard/metrics.ts`, unit-tested):
- [ ] `lineNet(item)` = `Math.round((sold_quantity - dead_quantity) * unit_price)`. Use 001's `calc.ts` helper if it has one.
- [ ] `netSales(data, range)` sums `lineNet` over the sale items whose sale's `sale_date` falls inside the inclusive range. `dailyNetSales(data, range)` returns one entry per day in the range, with 0 for days that have no sales.
- [ ] `deadCompensation(data, range)` = the sum of `round(dead_quantity * unit_price)` over the `seafood_dead` records in the range.
- [ ] `unallocated(saleItem)` = `max(0, dead_quantity - Σ allocated_quantity of its seafood_dead_items)`, rounded to 3 decimals. `unallocatedBySupplier(data)` groups that value by `sale_item.supplier_id` and leaves out suppliers whose total is 0.
- [ ] `outstandingByCustomer(data)` = the sum of `total_amount` over CUSTOMER statements with status `CLOSED`. SETTLED and CANCELLED statements are excluded.
- [ ] `customerStats` gives the sales count and the last `sale_date`. `supplierStats` gives the number of distinct customers (through sales and sale_items), the recorded dead quantity (Σ `seafood_dead.dead_quantity`) and the unallocated quantity.
- [ ] `normalizeName(s)` trims, collapses runs of whitespace, applies NFC and lowercases. It keeps diacritics. `isDuplicateName(name, list, exceptId?)` uses it.

Dashboard `/dashboard`:
- [ ] The header shows the title "Tổng quan", the business date, a period selector (Hôm nay / 7 ngày / 30 ngày / Tháng này / Tùy chọn via DateRangePicker; the default is 7 ngày) and a primary button "Tạo phiếu khách" that goes to `/sales/create`.
- [ ] There are 4 summary cards: net sales (period), dead compensation (period), unallocated dead quantity in kg (current), and outstanding closed customer statements (current). The outstanding card says in text that the amount is "chưa thu" and not cash received, and shows the settled total as a separate secondary line. Nothing about profit, inventory, purchase cost or stock appears.
- [ ] Sections: a daily net-sales trend (bars, each with an `aria-label` giving the date and amount), recent customer sales (5), recent dead-seafood records (5), the top 5 customers by outstanding balance (each links to its detail page), suppliers with unallocated dead seafood (each links to its detail page), and active seafood with no general price on the business date.
- [ ] Quick actions: Tạo phiếu khách `/sales/create`, Cập nhật bảng giá `/prices`, Tạo phiếu cua chết `/dead-seafood`, Xem bảng kê `/statements`.

Partners `/partners`:
- [ ] The title is "Khách & xưởng", with tabs "Khách hàng" and "Xưởng". Each tab has a SearchInput (it filters by `normalizeName` contains) and an active/inactive filter.
- [ ] Customer table: name, number of sales, outstanding closed-statement amount, status (a text badge, not color alone), last transaction date, and row actions (Xem chi tiết, Sửa, Ngừng hoạt động / Kích hoạt lại).
- [ ] Supplier table: name, customers served, recorded dead kg, unallocated dead kg, status, and the same row actions.
- [ ] The Add/Edit dialog has a single name field. Empty or duplicate names (per `isDuplicateName`) show an inline Vietnamese error and block saving. A successful save shows a toast and updates the list. The customer form has no supplier field.
- [ ] Deactivation goes through ConfirmDialog. No delete action exists anywhere.
- [ ] Below 768px, the tables render as record cards with the same data and actions.

Customer detail `/partners/customers/:id`:
- [ ] Shows the customer info, the outstanding balance, sales history (with a DateRangePicker filter; rows link to `/sales`), customer-specific daily prices, and statement history with status badges (links to `/statements`). A back link returns to `/partners`. An unknown id shows an ErrorState "Không tìm thấy khách hàng" with that back link.

Supplier detail `/partners/suppliers/:id`:
- [ ] Shows the supplier info, the customers who bought this supplier's seafood (they link to their detail pages), related sale items, dead-seafood records, unallocated dead seafood per sale item, and supplier statement history. An unknown id shows the same kind of ErrorState.

Seafood `/seafood`:
- [ ] The title is "Danh mục hải sản", with search, a category filter (Tất cả / Cua / Tôm / Khác), an active filter and a "Thêm hải sản" button.
- [ ] Table: name, category label, unit "kg", status badge, last updated (`updated_at`, DD/MM/YYYY), and actions (Sửa, Ngừng hoạt động / Kích hoạt lại).
- [ ] The Add/Edit dialog has name and category only, with the same validation as partners. It has no price, stock or inventory fields.

Backup `/backup`:
- [ ] The title is "Sao lưu & dữ liệu". There are three visually separate sections: Sao lưu, Nhập dữ liệu cũ, and Khôi phục (the last one has a restrained destructive style and sits at the bottom).
- [ ] Sao lưu: "Xuất toàn bộ dữ liệu", "Tạo bản sao lưu" and "Tải JSON" each go through a loading state and then a success toast. "Tạo bản sao lưu" also adds a row to the backup history table and updates "Lần sao lưu gần nhất". A note says that backups never contain passwords, API keys or secrets.
- [ ] Nhập dữ liệu cũ: a 6-step stepper (Tải tệp → Kiểm tra cấu trúc → Xem trước → Bản ghi lỗi/trùng → Xác nhận → Kết quả). The step-1 dropzone accepts a dropped or chosen file; a name not ending in `.json` gives a validation error. It also has two demo buttons, "Dùng tệp mẫu hợp lệ" and "Dùng tệp mẫu lỗi"; the second shows a schema-error state with a retry. The preview shows counts (new / duplicate / invalid) for Khách hàng, Xưởng, Hải sản, Bảng giá, Phiếu khách, Phiếu cua chết and Bảng kê. Duplicates are labelled "Bỏ qua, không ghi đè". The result step shows the imported and skipped counts. Every step can go back or be cancelled.
- [ ] Khôi phục: the button opens a dialog that explains the consequences. The confirm button stays disabled until a "Sao lưu dữ liệu hiện tại" step is done (simulated), a file has passed simulated validation, and the user types `KHÔI PHỤC`. It then shows progress and success.

States (dashboard, partners, seafood):
- [ ] `?state=loading|empty|error` renders LoadingSkeleton / EmptyState / ErrorState with a retry. Use 001's global demo-state mechanism instead if it has one.
- [ ] Everything is keyboard-reachable with visible focus. There is no horizontal page scroll at 390px.

## Decisions (Opus's call, override if wrong)
- Pure derivations live in one file, `pages/dashboard/metrics.ts`, which partners and seafood also import. They share it but may not edit `lib/`, and the file stays testable under `node --test` (relative `.ts` imports, `import type` only, no enums).
- "Net sales" = (sold − dead) × unit_price, rounded per line, because the brief says to round financial amounts per transaction line and dead quantity reduces what the customer pays.
- `unit_price` is in full VND per kg, matching the ERD's bigint. Entering prices in thousands is the 002 form's job.
- Unallocated and outstanding values are current snapshots that ignore the period. They are backlogs, not flows, and the card labels say "hiện tại".
- Names are normalized without stripping diacritics. "Cua y" and "Cua ý" can be different products.
- Partners and seafood are never deleted, only deactivated. This is the simplest way to meet "no permanent deletion of referenced records".
- The trend chart is plain divs or SVG, not a chart library. There is no new dependency and it shows one meaningful series.
- Demo states use a `?state=` query param. It is the cheapest way to make loading, empty and error demonstrable and checkable in Playwright.
- Import has demo-file buttons next to the real dropzone, so flows are clickable without a file. The counts are static mock numbers.
- Backup actions are simulated with a short timeout (~800 ms) and toasts. No real file is written, matching "visual only".
- Mutations (add, edit, toggle active, backup history) use `useStore()` setters if 001 exposes them. Otherwise the page keeps local state seeded from the store; report this in worker_done.
- Detail routes use whatever file 001's router imports. If all three partner routes point at `partners/index.tsx`, branch on `useParams()` there.
- Links to pages owned by 002 and 003 use the brief's routes (`/sales`, `/sales/create`, `/prices`, `/dead-seafood`, `/statements`). No deep ids, since their detail routes are not agreed.
- The business date comes from the store or mock if 001 provides one. Otherwise use today in Asia/Ho_Chi_Minh.

## Scope
- May edit: `frontend/src/pages/dashboard/`, `frontend/src/pages/partners/`, `frontend/src/pages/seafood/`, `frontend/src/pages/backup/`, `tests/fe-004-*`. Screenshots go to `artifacts/screenshots/004/` (gitignored).
- Must not touch: the router, layout, `frontend/src/components/`, `frontend/src/lib/`, `frontend/src/mock/`, other `pages/` folders, `package.json`, configs, `backend/`, `docs/`. If 001 is missing something you need, work around it inside your folders and list it in worker_done.

## Tests (written test-first by the area worker)
Worker commits `test(004)` red first; tests are read-only after that commit.
- `tests/fe-004-metrics.test.mjs`: imports `../frontend/src/pages/dashboard/metrics.ts` and uses small inline fixtures. It covers every function under "Pure logic", including these edge cases: a range boundary day is included, a sale item with dead = sold has net 0, an allocation that exceeds dead quantity clamps to 0, float quantities come out to 3 decimals (for example 0,1 + 0,2), CANCELLED and SETTLED are excluded from outstanding, a duplicate name that differs only in case or spacing is caught, and a diacritic variant is not counted as a duplicate.
- Runner setup: none (`npm test` already runs `tests/*.test.mjs`). UI is verified by the Playwright flows below, not by unit tests.

## Contract changes
- none (FE-only prototype on mock data)

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes, and reuse 001's shared components (PageHeader, DataTable, FilterBar, SearchInput, DateRangePicker, EmptyState, LoadingSkeleton, ErrorState, ConfirmDialog, toasts) instead of building your own.
- Ask first (via `orca orchestration ask`): new dependencies, edits outside scope, a test that looks wrong.
- Never: edit or delete tests after the red commit, write docs/memory or docs/specs, add a delete action, add price, stock or profit fields, commit secrets, push or merge.

## Open questions
- Should the outstanding and unallocated cards follow the selected period? Default: no, they show current totals.
- "Seafood missing a daily price" and "customer-specific daily prices" depend on 001's mock having a daily-price collection, which the ERD does not define. Default: use it if present. If it is missing, show a local placeholder and report it as a 001 gap.

## Commands
- Test: `npm test && npm run build`
- Run: `npm run dev:web -- --host 127.0.0.1 --port 5901 --strictPort` (check first with `lsof -nP -iTCP:5901 -sTCP:LISTEN`)

## Playwright
Run each flow at 1440x900 and at 390x844 (`playwright-cli resize`). Screenshots go to `artifacts/screenshots/004/<flow>-<width>.png`. Base URL: `http://127.0.0.1:5901`.
1. `/dashboard` -> switch the period to 30 ngày -> the net-sales card and trend change; click a top-outstanding customer -> it lands on that customer's detail page.
2. `/partners` -> type part of a customer name in search -> the list filters; open "Thêm khách hàng", submit an existing name -> duplicate error; submit a new name -> toast and a new row (a card at 390).
3. `/partners` -> Xưởng tab -> Ngừng hoạt động on a supplier -> confirm -> the badge reads "Ngừng hoạt động"; Xem chi tiết -> the supplier detail shows its customers, dead records and unallocated sections.
4. `/partners/customers/<first mock id>` -> the sales history, prices, statements and outstanding sections render; `/partners/customers/does-not-exist` -> ErrorState.
5. `/seafood` -> filter Cua -> only crab rows; edit "Cua y" to "cua gạch" -> duplicate error; `/seafood?state=empty` -> EmptyState.
6. `/backup` -> Tạo bản sao lưu -> loading, then a new history row; Dùng tệp mẫu lỗi -> schema error; Dùng tệp mẫu hợp lệ -> step through to Kết quả; Khôi phục -> confirm stays disabled until the backup step is done, validation has passed and `KHÔI PHỤC` is typed.

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths (12: 6 flows × 2 widths)
- Open issues / assumptions, including every 001 gap you worked around

## Failure semantics
Non-zero test exit or a test changed after the red commit = Task failed (not a deliverable).
