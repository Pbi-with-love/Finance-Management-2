---
area: fe
depends_on: []
parallel_with: []
reads: [docs/memory/CONVENTIONS.md, docs/product-brief.md, docs/erd.md]
---

# Spec 001: FE foundation (design system, shell, shared components, mock store, routing, login)

## Goal
Lay the base of a clickable, responsive UI prototype of the Seafood Management System (`docs/product-brief.md`, data model `docs/erd.md`): tokens, app shell, shared components, formatting/calculation, an in-memory Vietnamese mock store, every route (stub pages) and the working login page (PAGE 01). Specs 002-004 build pages on top of this and never edit router, layout, shared, lib, mock, package.json or configs, so every interface below is frozen once this spec merges.

FE only: no backend, no API calls, no real auth, no `CONTRACTS.md` change. Ignore Prisma, server and TanStack Query parts of the brief.

## Acceptance criteria

### Setup
- [ ] Dependencies installed (and saved in `package.json`/lockfile): `react-router`, `radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge`, `tw-animate-css`, `lucide-react`, `cmdk`, `sonner`, `react-day-picker`, `date-fns`, `react-hook-form`, `zod`, `@hookform/resolvers`, `recharts`, `@fontsource/be-vietnam-pro`. These are pre-approved; nothing else without asking.
- [ ] `tsconfig.json` (root) is the frontend config: `noEmit`, `moduleResolution: bundler`, `jsx: react-jsx`, `allowImportingTsExtensions`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `paths: {"@/*": ["./frontend/src/*"]}`, include `frontend`. New `tsconfig.node.json` keeps today's emitting options (NodeNext, `outDir: dist`, `rootDir: .`, `rewriteRelativeImportExtensions`) for `backend`, `neon.ts`, `vite.config.ts`.
- [ ] `build` script = `tsc -p tsconfig.node.json && tsc && vite build`; it exits 0 and emits `dist/backend/server.js` and `dist/frontend/index.html`.
- [ ] `vite.config.ts`: alias `@` -> `frontend/src`; `server: { host: '127.0.0.1', port: 5901, strictPort: true }`; keep the `/api` proxy and build outDir.
- [ ] `components.json` at the root so `npx shadcn@latest add` works (style new-york, baseColor slate, cssVariables, css `frontend/style.css`, aliases under `@/components`, `@/lib/utils`).
- [ ] shadcn ui components present in `frontend/src/components/ui/`: alert, alert-dialog, avatar, badge, button, calendar, card, chart, checkbox, collapsible, command, dialog, dropdown-menu, form, input, label, popover, progress, radio-group, scroll-area, select, separator, sheet, skeleton, sonner, switch, table, tabs, textarea, toggle-group, tooltip. `frontend/src/lib/utils.ts` has `cn`.
- [ ] Existing `npm test` (tests/app.test.mjs) and `npm run build` still pass.

### Design tokens and typography (brief sections 3-4)
- [ ] `frontend/style.css` maps the brief palette to shadcn CSS variables plus extra tokens, exposed to Tailwind via `@theme inline`: `--primary #0F766E`, `--primary-hover #115E59`, `--accent-brand #14B8A6` (also `--ring`), `--primary-light #CCFBF1`, `--sidebar #0F172A`, `--sidebar-hover #1E293B`, `--sidebar-active #134E4A`, `--background #F8FAFC`, `--card #FFFFFF`, `--border #E2E8F0`, `--input #CBD5E1`, `--foreground #0F172A`, `--muted-foreground #64748B`, `--subtle-foreground #94A3B8`, `success/warning/destructive/info` and their `-bg` pairs from brief section 4. Light theme only.
- [ ] Font Be Vietnam Pro (400/500/600 from `@fontsource/be-vietnam-pro`) on `body`; base 14px. Radius: inputs/buttons 8px, cards 12px. Every money/quantity/price cell uses `tabular-nums`.
- [ ] Type scale documented as utility classes in `style.css` (`.text-page-title` 26px/600, `.text-section-title` 18px/600, `.text-card-title` 15px/500, `.text-metric` 28px/600, captions `text-xs`) and used by PageHeader/FinancialSummary.

### App shell (brief section 6)
- [ ] `frontend/src/app/layout/AppLayout.tsx`: desktop (>= `lg`) fixed `AppSidebar` 240px, collapsible to 72px (icons + tooltips), `AppHeader` 64px, content padding `px-4 md:px-6 lg:px-8`, `<Outlet/>`, sonner `<Toaster/>`.
- [ ] Sidebar: logo + "Hải Sản SMS", nav groups exactly as brief section 6 (Tổng quan: Dashboard; Quản lý danh mục: Khách & xưởng, Danh mục hải sản; Giao dịch: Bảng giá hằng ngày, Phiếu khách, Phiếu cua chết; Tài chính: Bảng kê theo kỳ; Hệ thống: Sao lưu & dữ liệu), active item highlighted (also matches nested routes), bottom: admin profile, Đăng xuất (-> `logout()` then `/login`), collapse toggle.
- [ ] Header: hamburger (< `lg`) opening the same nav in a left `Sheet`; `Breadcrumbs` built from route `handle.crumb`; business date "Thứ Bảy, 13/12/2026" (Asia/Ho_Chi_Minh); profile dropdown (Đăng xuất).
- [ ] Mobile (< `lg`): fixed bottom bar with 4 quick links: Tạo phiếu (`/sales/create`), Bảng giá (`/prices`), Cua chết (`/dead-seafood`), Bảng kê (`/statements`); content gets bottom padding so nothing hides behind it. The bar is hidden on `/sales/create` (spec 002 owns its own sticky action bar there).
- [ ] No horizontal page scroll at 390px on any route.

### Routing (frozen)
- [ ] `frontend/main.tsx` renders `<StoreProvider><RouterProvider router={router}/></StoreProvider>`; the old database-status page is removed. `frontend/index.html` title "Hải Sản SMS".
- [ ] `frontend/src/app/router.tsx` (`createBrowserRouter` from `react-router`) registers, with `handle.crumb`:

| Route | Component file (default export) | Crumb |
|---|---|---|
| `/` | redirect to `/dashboard` | |
| `/login` (outside AppLayout) | `pages/login/index.tsx` | |
| `/dashboard` | `pages/dashboard/index.tsx` | Tổng quan |
| `/partners` | `pages/partners/index.tsx` | Khách & xưởng |
| `/partners/customers/:id` | `pages/partners/customer-detail.tsx` | Chi tiết khách hàng |
| `/partners/suppliers/:id` | `pages/partners/supplier-detail.tsx` | Chi tiết xưởng |
| `/seafood` | `pages/seafood/index.tsx` | Danh mục hải sản |
| `/prices` | `pages/prices/index.tsx` | Bảng giá hằng ngày |
| `/sales` | `pages/sales/index.tsx` | Phiếu khách |
| `/sales/create` | `pages/sales/create.tsx` | Tạo phiếu khách |
| `/sales/:id` | `pages/sales/detail.tsx` | Chi tiết phiếu |
| `/dead-seafood` | `pages/dead-seafood/index.tsx` | Phiếu cua chết |
| `/statements` | `pages/statements/index.tsx` | Bảng kê theo kỳ |
| `/backup` | `pages/backup/index.tsx` | Sao lưu & dữ liệu |
| `*` | inline NotFound (EmptyState + link to `/dashboard`) | Không tìm thấy |

  Detail/create crumbs nest under their list crumb (e.g. Phiếu khách / Tạo phiếu khách).
- [ ] Every non-login page file is a stub: `PageHeader` with the brief's Vietnamese title + `EmptyState` "Trang đang được thiết kế". Specs 002-004 replace stub bodies only.

### Login (PAGE 01)
- [ ] Centered card on `bg-background`: logo, "Hải Sản SMS", subtitle "Hệ thống quản lý nội bộ", fields "Tên đăng nhập" and "Mật khẩu" with show/hide toggle (aria-label "Hiện mật khẩu"/"Ẩn mật khẩu"), button "Đăng nhập", muted hint "Bản mẫu: admin / admin123". No registration, social login or marketing.
- [ ] Empty field -> inline error under the field ("Vui lòng nhập tên đăng nhập" / "Vui lòng nhập mật khẩu"), via react-hook-form + zod.
- [ ] Submit shows loading state (button disabled, spinner, "Đang đăng nhập…") for the ~600ms `login()` delay.
- [ ] Wrong credentials -> destructive alert "Tên đăng nhập hoặc mật khẩu không đúng" (icon + text, not color only); password field cleared and focused.
- [ ] `/login?expired=1` -> warning alert "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
- [ ] `admin` / `admin123` -> navigate to `/dashboard`; header shows "Quản trị viên".

### Shared components (`frontend/src/components/shared/<Name>.tsx`, named exports, frozen props)
All keyboard accessible, visible focus ring (`--ring`), labels/aria on icon buttons, Vietnamese text. Dates are `YYYY-MM-DD` strings, money is integer VND, quantities are kg numbers.
- [ ] `AppSidebar`, `AppHeader`, `Breadcrumbs` — used by AppLayout (no props needed by pages).
- [ ] `PageHeader({ title, description?, actions?: ReactNode, children? })` — actions wrap below the title on mobile, full-width buttons.
- [ ] `DataTable<T>({ columns: { key: string; header: ReactNode; cell: (row: T) => ReactNode; align?: 'left' | 'right'; className?: string }[]; rows: T[]; getRowId: (row: T) => string; onRowClick?: (row: T) => void; mobileCard?: (row: T) => ReactNode; renderExpanded?: (row: T) => ReactNode; selectedIds?: string[]; onSelectedIdsChange?: (ids: string[]) => void; isRowSelectable?: (row: T) => boolean; pageSize?: number /* default 20 */; empty?: ReactNode; loading?: boolean })` — client-side pagination via `Pagination` when rows > pageSize; below `md` renders `mobileCard` per row when given, else the table in a horizontal scroll container; checkbox column when `onSelectedIdsChange` is set; expand toggle button when `renderExpanded` is set; `loading` -> `LoadingSkeleton variant="table"`; zero rows -> `empty` or a default `EmptyState`.
- [ ] `FilterBar({ children, onReset? })` — wrapping row of filters; full-width stacked on mobile; "Xóa lọc" button when `onReset`.
- [ ] `SearchInput({ value, onChange: (v: string) => void, placeholder? })` — search icon, clear button.
- [ ] `CustomerCombobox`, `SupplierCombobox`, `SeafoodCombobox` — `({ value: string | null; onChange: (id: string | null) => void; includeInactive?: boolean; placeholder?: string; invalid?: boolean; id?: string; disabled?: boolean })`, data from `useStore()`, searchable (cmdk, accent-insensitive match: "cua gach" finds "Cua gạch"), inactive hidden unless `includeInactive`. `SeafoodCombobox` adds `allowCreate?: boolean`: when no match, item "Thêm hải sản “<text>”" opens a small dialog (name prefilled, category select) that calls `addSeafood` and selects the new id.
- [ ] `DatePicker({ value: string | null; onChange: (d: string | null) => void; placeholder?; invalid?; id?; disabled? })` — popover calendar (vi locale, week starts Monday), shows DD/MM/YYYY.
- [ ] `DateRangePicker({ value: { from: string; to: string } | null; onChange; presets?: boolean })` — presets (when `presets`): Hôm nay, 7 ngày qua, 15 ngày qua, Nửa đầu tháng (1-15), Nửa cuối tháng (16-end), Cả tháng, Tháng trước; all relative to `todayBusinessDate()`.
- [ ] `CurrencyInput({ value: number | null /* VND */; onChange: (vnd: number | null) => void; unit?: 'thousand' | 'vnd' /* default 'thousand' */; invalid?; ...rest input props incl. ref, onKeyDown })` — `thousand`: user types "175,5", value 175500, suffix "nghìn ₫/kg"; `vnd`: plain grouped VND with "₫" suffix. `inputMode="decimal"`, right-aligned, tabular-nums, parses with `parsePriceThousands`/`parseDecimal`; invalid text keeps the text and reports `null`.
- [ ] `QuantityInput({ value: number | null; onChange: (kg: number | null) => void; invalid?; ...rest input props incl. ref })` — suffix "kg", max 3 decimals, `inputMode="decimal"`.
- [ ] `FinancialSummary({ items: { label: string; value: ReactNode; hint?: string; tone?: 'default' | 'success' | 'warning' | 'error' | 'info' }[]; layout?: 'grid' | 'stack' })` — `grid`: 1/2/4 columns of compact metric cards (`.text-metric`); `stack`: label/value rows for summary panels.
- [ ] `StatusBadge({ tone: 'neutral' | 'success' | 'warning' | 'error' | 'info'; icon?: LucideIcon; children })` — semantic bg/fg pair, always text (never color only).
- [ ] `EmptyState({ icon?: LucideIcon; title; description?; action?: ReactNode })`, `LoadingSkeleton({ variant: 'table' | 'cards' | 'form'; rows?: number })`, `ErrorState({ title?; description?; onRetry? })` — default text "Không tải được dữ liệu" / "Kiểm tra kết nối mạng rồi thử lại", button "Thử lại".
- [ ] `ConfirmDialog({ open; onOpenChange; title; description?: ReactNode; confirmLabel?: string; tone?: 'default' | 'destructive'; onConfirm: () => void })` (alert-dialog, "Hủy" cancel).
- [ ] `DeleteDialog({ open; onOpenChange; itemName: string; onConfirm; blockedReason?: string })` — with `blockedReason`, explains why and shows only "Đóng".
- [ ] `ExportMenu({ fileName: string; onPrint?: () => void })` — dropdown "Xuất PDF", "Xuất Excel", "In"; PDF/Excel show `toast.success("Đã xuất <fileName>.pdf|.xlsx (bản mẫu)")`; In calls `onPrint ?? window.print`.
- [ ] `Pagination({ page: number /* 1-based */; pageCount: number; onPageChange })` — "Trang x / y", prev/next, hidden when pageCount <= 1.
- [ ] Toasts: pages import `toast` from `sonner` directly; no wrapper.

### Interaction states
- [ ] `useDemoState(): 'ready' | 'loading' | 'empty' | 'error'` exported from `frontend/src/mock/store.tsx`, read from the `?demo=` query param (default `ready`), so any page can show its loading/empty/error/network-failure state in the prototype. Store mutators are synchronous (except `login`).
- [ ] Shared inputs/buttons show hover, focus-visible, disabled and `invalid` (destructive border + `aria-invalid`) states.

### Formatting and calculation (pure, unit tested)
`frontend/src/lib/format.ts` and `frontend/src/lib/calc.ts` import only each other and `../mock/types.ts` with relative `.ts` paths (`import type` for types), so `node --test` loads them.
- [ ] `format.ts`: `formatVnd(n)` -> `"3.605.000 ₫"` (regular space, `"-175.000 ₫"` negative, `"0 ₫"`); `formatDecimal(n)` -> vi grouping, 0-3 fraction digits, no trailing zeros (`1234.5` -> `"1.234,5"`); `formatQuantity(kg)` -> `formatDecimal + " kg"`; `formatPriceThousands(vnd)` -> `175500` -> `"175,5"`; `parseDecimal(text, maxFraction = 3)` -> number | null (accepts `,` or `.` as decimal separator, trims, rejects empty, negative, non-numeric, more than maxFraction digits); `parsePriceThousands(text)` -> integer VND | null (`"175,5"` -> 175500); `formatDate("2026-12-13")` -> `"13/12/2026"`; `formatDateLong` -> `"Thứ Bảy, 13/12/2026"`; `todayBusinessDate(now = new Date())` -> `YYYY-MM-DD` in Asia/Ho_Chi_Minh; `addDays(date, n)`; `labels` object: category (CRAB "Cua", SHRIMP "Tôm", OTHER "Khác"), statementStatus (CLOSED "Đã chốt", SETTLED "Đã thanh toán", CANCELLED "Đã hủy"), statementType (CUSTOMER "Khách hàng", SUPPLIER "Xưởng"), allocation (NONE "Không có hàng chết", UNRECORDED "Chưa phân bổ", PARTIAL "Phân bổ một phần", FULL "Đã phân bổ đủ"), settlement (OPEN "Chưa chốt", CLOSED "Đã chốt", SETTLED "Đã thanh toán"), priceSource (CUSTOMER "Giá riêng khách", GENERAL "Giá chung", MANUAL "Nhập tay"), manual dead record "Thủ công (không liên kết)".
- [ ] `calc.ts`:
  - `netQuantity(sold, dead)` -> rounded to 3 decimals (`netQuantity(0.3, 0.1) === 0.2`).
  - `lineAmount(kg, unitPriceVnd)` -> integer, ROUND_HALF_UP, computed on integer grams (`Math.round(kg*1000) * price`, then half-up divide by 1000) so floats never drift. Used for sale lines and dead compensation.
  - `findDailyPrice(prices, { seafoodId, customerId, date })` -> `{ unitPrice, source: 'CUSTOMER' | 'GENERAL' } | null`; customer price for that exact date first, then general price for that exact date; never an earlier date.
  - `previousDailyPrice(prices, { seafoodId, customerId /* null = general */, before })` -> latest `DailyPrice` strictly before `before` in that same scope, or null.
  - `allocatedQuantity(saleItemId, deadItems)`, `allocationState(deadQuantity, allocated)` -> `'NONE'` (dead 0) | `'UNRECORDED'` (0 allocated) | `'PARTIAL'` | `'FULL'`.
  - `activeStatementFor(db, { saleItemId } | { seafoodDeadId })` -> Statement | null (item with `releasedAt === null` in a statement whose status is not CANCELLED).
  - `saleSettlementState(db, saleId)` / `deadSettlementState(db, seafoodDeadId)` -> `'OPEN' | 'CLOSED' | 'SETTLED'` (any item in a SETTLED statement and all items covered -> SETTLED; any covered -> CLOSED; else OPEN).
  - `buildStatementLines(db, { type, partyId, startDate, endDate })` -> `{ lines: Omit<StatementItem, 'id' | 'statementId' | 'releasedAt'>[]; total }`: CUSTOMER = that customer's sale items with sale date in range and no active statement (quantity = sold, deadQuantity, unitPrice, amount = `lineAmount(net, unitPrice)`); SUPPLIER = that supplier's dead records in range with no active statement (deadQuantity 0, amount = `lineAmount(deadQuantity, unitPrice)`). Sorted by date. Used by `closeStatement` and by spec 003 preview.

### Mock data and store
- [ ] `frontend/src/mock/types.ts`: camelCase types following `docs/erd.md`: `Customer`, `Supplier`, `Seafood` (`category: 'CRAB' | 'SHRIMP' | 'OTHER'`), `Sale` (`note: string | null`), `SaleItem`, `SeafoodDead` (`note`), `SeafoodDeadItem`, `Statement` (`customerId`/`supplierId` nullable, `partyName`, `status`, `closedAt`, `settledAt`), `StatementItem` (`saleItemId`/`seafoodDeadId` nullable, snapshots, `releasedAt`), plus `DailyPrice { seafoodId; customerId: string | null; priceDate; unitPrice; updatedAt }`, `BackupRecord { id; createdAt; kind: 'MANUAL' | 'AUTO'; sizeKb }`, and `Db` (one array per entity: `customers, suppliers, seafood, dailyPrices, sales, saleItems, seafoodDead, seafoodDeadItems, statements, statementItems, backups`). Union string types only (no `enum`).
- [ ] `frontend/src/mock/data.ts`: pure module (relative `.ts` imports only, no React, no `@/`), `export function createSeedDb(today: string): Db`, deterministic (no `Math.random`), dates relative to `today` over the last 45 days. Content: 8 customers (realistic Vietnamese names such as "Nhà hàng Biển Xanh", "Chị Lan chợ Bến Thành", 1 inactive), 4 suppliers ("Xưởng Cà Mau", "Xưởng Năm Căn", ..., 1 inactive), 8 seafood (Cua gạch, Cua đơn, Cua y, Cua thịt, Tôm, Tôm xấu, Ghẹ, Ốc hương; 1 inactive), general prices for every day (prices 120-450 nghìn/kg drifting day to day) except 2 seafood missing today, a few customer-specific prices, ~40 sales with 1-4 items across suppliers (some with dead quantity), ~6 dead records (fully allocated, partially allocated, 1 manual unlinked), statements: customer CLOSED, customer SETTLED, supplier CLOSED, 1 CANCELLED (items released), 2 backups. Invariants hold: dead <= sold, allocations <= dead per sale item and sum to the record quantity for linked records, supplier/seafood of allocations match their record, no transaction in two active statements, statement totals equal the sum of their items.
- [ ] Readable ids, shown as-is in the UI: customers `KH001`, suppliers `XU001`, seafood `HS001`, sales `PK0001`, sale items `PK0001-1`, dead records `CC0001`, dead items `CC0001-1`, statements `BK0001`, backups `SL0001`. The store generates the next number for new records.
- [ ] `frontend/src/mock/store.tsx`: `StoreProvider` (state seeded with `createSeedDb(todayBusinessDate())`, in memory, reset on reload) and `useStore()` returning `Db & { session: { username: string } | null }` plus these mutators (throw `Error` with a Vietnamese message on rule violations; pages show it):
  - `login(username, password): Promise<boolean>` (~600ms; true only for admin/admin123), `logout()`.
  - `addCustomer(name)`, `updateCustomer(id, { name })`, `setCustomerActive(id, active)`; same trio for suppliers (`addSupplier` ...) ; `addSeafood({ name, category })`, `updateSeafood(id, { name, category })`, `setSeafoodActive(id, active)`. Names unique after trim + case-insensitive compare ("Tên đã tồn tại"). Each add returns the new record.
  - `saveDailyPrices(entries: { seafoodId; customerId: string | null; priceDate; unitPrice }[])` upserts by (seafoodId, customerId, priceDate) and stamps `updatedAt`; `removeDailyPrice(seafoodId, customerId, priceDate)`.
  - `createSale(input: SaleInput): Sale`, `updateSale(id, input)`, `deleteSale(id)` where `SaleInput = { customerId; saleDate; note: string | null; items: { supplierId; seafoodId; soldQuantity; deadQuantity; unitPrice }[] }`. Rejects empty items, dead > sold, negative values; update/delete rejected when an item is allocated or in an active statement. Unit prices are stored as given (never recalculated from daily prices).
  - `createSeafoodDead(input: { supplierId; seafoodId; recordDate; deadQuantity; unitPrice; note: string | null; allocations: { saleItemId; allocatedQuantity }[] }): SeafoodDead` — rejects over-allocation, mismatched supplier/seafood, allocation sum != deadQuantity (when allocations non-empty); `deleteSeafoodDead(id)` rejected when in an active statement.
  - `closeStatement({ type, partyId, startDate, endDate }): Statement` (snapshot from `buildStatementLines`, rejects zero lines), `settleStatement(id)` (CLOSED -> SETTLED), `cancelStatement(id)` (CLOSED -> CANCELLED, sets `releasedAt` on its items).
  - `createBackup(): BackupRecord`, `exportData(): Db`, `importData(data: Partial<Db>): { added: Record<keyof Db, number>; skipped: Record<keyof Db, number> }` (adds only ids not present, never overwrites), `restoreData(data: Db)` (replace all).

### Tests
- [ ] `tests/fe-001-format.test.mjs`, `tests/fe-001-calc.test.mjs`, `tests/fe-001-mock.test.mjs` pass under `npm test`, covering at least: `formatVnd` 175000/3605000/125450000/0; `formatQuantity` 21.6/0.325/1.25/1234.5; `formatDate`; `parsePriceThousands` "175", "175,5", "175.5", "430", "", "abc", "-1"; `parseDecimal("0,325")` and `"1,2345"` -> null; `todayBusinessDate(new Date('2026-12-13T18:30:00Z')) === '2026-12-14'`; `lineAmount(21.6, 175000) === 3780000`, `lineAmount(0.325, 175500) === 57038`, `lineAmount(0.001, 500) === 1`, `lineAmount(netQuantity(0.3, 0.1), 175000) === 35000`; `findDailyPrice` customer beats general, general fallback, other customer's price ignored, yesterday-only -> null; `previousDailyPrice`; `allocationState` four cases; `buildStatementLines` excludes items in an active statement and re-includes items released by a cancelled one; `createSeedDb('2026-12-13')` satisfies every invariant listed under mock data and is deterministic (two calls deep-equal).

## Decisions (Opus's call, override if wrong)
- Root `tsconfig.json` becomes the frontend (bundler, noEmit) config and backend emit moves to `tsconfig.node.json` — shadcn CLI reads root `tsconfig.json` for aliases, and NodeNext cannot resolve extension-less `@/` imports.
- Readable sequential ids (`PK0001`) instead of UUIDs — the brief shows "Sale ID" in tables; UUIDs are unreadable in a prototype.
- No route guard; login only sets `session` — every route stays directly reachable for review and the Playwright sweep.
- Mock data relative to today's business date — dashboard and "today's prices" look alive on any day; tests pin `today`.
- Store in React context, in memory, synchronous mutators that throw on rule violations — smallest model that still lets pages show validation errors; persistence is not asked for.
- Loading/empty/error states shown via `?demo=` query param — no network exists, so this is the cheapest way to make the states clickable.
- Quantities: `.` accepted as decimal separator too (mobile keypads), so "1.250" means 1,25 kg — quantities above 1.000 kg are unrealistic per line.
- `formatQuantity` drops trailing zeros ("1,25 kg") — one consistent rule; the brief's "1,250 kg" is read as input precision.
- Money in VND formatted with a regular space before "₫" — easier to test and copy than Intl's non-breaking space.
- Desktop/mobile switch at `lg` (1024px): 768px tablets get the drawer + bottom bar — a 240px sidebar leaves too little table width at 768.
- Added `DatePicker` and `StatusBadge` to the brief's component list — every page spec needs a single date and derived-state badges; one shared version keeps them consistent.
- Skipped: Cài đặt page, global search, Voice Input placeholder, TanStack Query, dark mode — optional or future in the brief.
- `buildStatementLines` and derived states live in `calc.ts` (001) — the store needs them for `closeStatement`, and 003 cannot edit lib.
- Bottom quick-action bar hidden on `/sales/create` — avoids two stacked sticky bars with spec 002's mobile action area.

## Scope
- May edit: `frontend/` (all of it), `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, new `tsconfig.node.json`, new `components.json`, `tests/fe-001-*.test.mjs`.
- Must not touch: `backend/`, `neon.ts`, `docs/`, `tests/app.test.mjs`, `tests/live.mjs`, `.claude/`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`.

## Tests (written test-first by the area worker)
Worker commits `test(001)` red first; tests are read-only after that commit.
- `tests/fe-001-format.test.mjs`, `tests/fe-001-calc.test.mjs`, `tests/fe-001-mock.test.mjs` (import `../frontend/src/lib/*.ts` and `../frontend/src/mock/data.ts` directly; `node:test` + `node:assert/strict`).
- Runner setup: none (Node 24 strips types; existing `npm test` glob picks the files up).

## Contract changes
- none

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes, keep every prop signature and export name above exactly (specs 002-004 code against them in parallel).
- Ask first (via `orca orchestration ask`): dependencies beyond the pre-approved list, edits outside scope, changing a frozen interface, a test or contract that looks wrong.
- Never: edit or delete tests after the red commit, write docs/memory or docs/specs, commit secrets, push or merge, call any API, implement page content for pages 02-09.

## Open questions
- Login credentials `admin` / `admin123` shown as a hint on the page — fine for an internal prototype; default: keep the hint.
- Should the mock store persist to `localStorage` across reloads? Default: no, in memory only (as instructed).

## Commands
- Test: `npm ci && npm test && npm run build`
- Run: `npm run dev:web` (Vite on `http://127.0.0.1:5901`; check first with `lsof -nP -iTCP:5901 -sTCP:LISTEN`)

## Playwright
UI flows to verify with `playwright-cli` against `http://127.0.0.1:5901`. Screenshots go to `artifacts/screenshots/001/`.
1. Viewport 1440x900 and 390x844: visit every route in the routing table (use `/partners/customers/KH001`, `/partners/suppliers/XU001`, `/sales/PK0001`, and `/nope` for NotFound) -> page renders its title/crumb, no console errors, `document.documentElement.scrollWidth <= innerWidth` -> screenshot `<route>-<width>.png`.
2. 1440: `/login` -> submit empty -> both inline errors; `admin` / `wrong` -> loading then "Tên đăng nhập hoặc mật khẩu không đúng"; toggle show password -> input type text; `admin` / `admin123` -> URL `/dashboard`, header shows "Quản trị viên".
3. 1440: `/login?expired=1` -> session-expired alert visible.
4. 1440: `/sales` -> sidebar "Phiếu khách" active; collapse toggle -> sidebar 72px with icon tooltips; breadcrumb on `/sales/create` reads "Phiếu khách / Tạo phiếu khách".
5. 390: `/dashboard` -> hamburger opens drawer -> tap "Danh mục hải sản" -> URL `/seafood`, drawer closed; bottom bar visible with 4 links; on `/sales/create` bottom bar hidden.
6. 1440: `/dashboard?demo=loading`, `?demo=empty`, `?demo=error` -> stub page still renders (pages own their states; this checks the hook does not crash) -> screenshot of a page using `LoadingSkeleton`, `EmptyState`, `ErrorState` (a temporary demo inside the dashboard stub is fine and is replaced by spec 004).
7. Logout from the profile menu -> URL `/login`.

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths
- Open issues / assumptions

## Failure semantics
Non-zero test exit or a test changed after the red commit = Task failed (not a deliverable).
