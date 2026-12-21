# SUPER PROMPT — SEAFOOD MANAGEMENT SYSTEM

## 1. Role and Objective

Act as a Senior Product Designer, UI/UX Architect, and Design System Specialist with extensive experience designing enterprise SaaS applications, financial management platforms, and business administration systems.

Design a complete, modern, responsive, production-ready web application named **Seafood Management System (SMS)**.

The application is an internal business management platform for a seafood distributor who purchases seafood from multiple suppliers and resells it to customers.

The primary objectives are to simplify daily sales data entry, manage fluctuating seafood prices, track dead seafood, trace dead seafood back to customer orders, and generate accurate financial statements for periodic settlements.

This is NOT an e-commerce website, seafood marketplace, inventory management system, or consumer-facing online store.

Prioritize:

- Operational efficiency.
- Fast daily data entry.
- Financial accuracy.
- Clear information hierarchy.
- Minimal cognitive load.
- Mobile usability.
- Consistent and reusable components.
- Scalability and maintainability.
- Professional business aesthetics.

---

## 2. Technical Context

Design the application for the following technology stack:

- Frontend: React and TypeScript.
- Styling: Tailwind CSS.
- Component library: shadcn/ui.
- Icons: Lucide React.
- Routing: React Router.
- Server state: TanStack Query.
- Form management: React Hook Form and Zod.
- Backend: Node.js and Express.
- Database: PostgreSQL.
- ORM: Prisma.

Use reusable, modular, and accessible UI components.

Do not implement unnecessary business features outside the defined scope.

---

## 3. Visual Design Direction

Create a premium modern SaaS interface inspired by contemporary financial management and business administration platforms.

The visual identity should combine the freshness of the seafood industry with the reliability of financial software.

Design style:

- Modern.
- Minimalist.
- Professional.
- Clean.
- Calm.
- Data-focused.
- Highly functional.

Avoid:

- Decorative seafood photographs.
- Cartoon fish illustrations.
- Excessive gradients.
- Glassmorphism.
- Excessive shadows.
- Oversized cards.
- Unnecessary animations.
- Excessive rounded corners.
- Cluttered interfaces.
- Unnecessary dashboard metrics.

Use subtle borders, controlled whitespace, clear typography, and consistent spacing.

---

## 4. Design System

### Primary Color Palette

- Primary: #0F766E — Ocean Teal.
- Primary Hover: #115E59.
- Primary Accent: #14B8A6.
- Primary Light: #CCFBF1.
- Sidebar: #0F172A — Deep Ocean.
- Sidebar Hover: #1E293B.
- Sidebar Active: #134E4A.
- Background: #F8FAFC.
- Surface: #FFFFFF.
- Border: #E2E8F0.
- Input Border: #CBD5E1.

### Typography Colors

- Primary Text: #0F172A.
- Secondary Text: #64748B.
- Muted Text: #94A3B8.
- Inverse Text: #FFFFFF.

### Semantic Colors

- Success: #16A34A.
- Success Background: #DCFCE7.
- Warning: #D97706.
- Warning Background: #FEF3C7.
- Error: #DC2626.
- Error Background: #FEE2E2.
- Information: #2563EB.
- Information Background: #DBEAFE.

Use semantic colors only when they communicate meaningful information.

### Typography

Use Be Vietnam Pro or Inter with full Vietnamese language support.

Typography hierarchy:

- Page title: 24–28px, semibold.
- Section title: 18–20px, semibold.
- Card title: 15–16px, medium.
- Body text: 14px.
- Table content: 13–14px.
- Captions: 12px.
- Financial metrics: 26–32px, semibold.

Use tabular numbers for financial amounts, quantities, and prices.

### Layout and Spacing

Use a consistent 4px or 8px spacing system.

- Sidebar width: approximately 240px.
- Collapsed sidebar width: approximately 72px.
- Top header height: approximately 64px.
- Desktop page padding: 24–32px.
- Mobile page padding: 16px.
- Card border radius: 12px.
- Input border radius: 8px.
- Button border radius: 8px.

Prefer compact, readable layouts suitable for repeated daily use.

---

## 5. Localization and Financial Formatting

The application's primary display language is Vietnamese.

Use Vietnamese labels, realistic Vietnamese customer names, and realistic Vietnamese seafood names throughout the interface.

Examples:

- Khách hàng.
- Xưởng.
- Hải sản.
- Bảng giá.
- Phiếu khách.
- Phiếu cua chết.
- Bảng kê theo kỳ.
- Chốt sổ.
- Đã thanh toán.
- Chưa phân bổ.

Currency: Vietnamese Dong (VND).

Display financial amounts using Vietnamese formatting:

- 175.000 ₫.
- 3.605.000 ₫.
- 125.450.000 ₫.

Allow administrators to enter unit prices in thousands of VND per kilogram.

Examples:

- 175 represents 175.000 VND/kg.
- 430 represents 430.000 VND/kg.
- 175,5 represents 175.500 VND/kg.

Use kilograms as the measurement unit.

Support up to three decimal places for quantities.

Examples:

- 21,6 kg.
- 0,325 kg.
- 1,250 kg.

Display dates in DD/MM/YYYY format.

Use Asia/Ho_Chi_Minh as the proposed business timezone.

---

## 6. Application Shell and Navigation

Design a consistent application shell across all pages.

### Desktop Sidebar

Include the application logo, product name, navigation groups, and account controls.

Navigation:

**Tổng quan**
- Dashboard.

**Quản lý danh mục**
- Khách & xưởng.
- Danh mục hải sản.

**Giao dịch**
- Bảng giá hằng ngày.
- Phiếu khách.
- Phiếu cua chết.

**Tài chính**
- Bảng kê theo kỳ.

**Hệ thống**
- Sao lưu & dữ liệu.
- Cài đặt, if required.

At the bottom:

- Admin profile.
- Logout.
- Collapse sidebar control.

### Top Header

Include:

- Breadcrumb navigation.
- Current page title when appropriate.
- Current business date.
- Admin profile menu.
- Optional global search.

### Mobile Navigation

Use a responsive drawer or compact mobile navigation.

Keep the most frequently used actions easy to access:

- Create customer sale.
- Update daily prices.
- Record dead seafood.
- View statements.

Ensure primary buttons remain accessible without horizontal scrolling.

---

# PAGE 01 — Authentication

Route: /login

Design a minimal and professional login page.

Include:

- Application logo.
- Application name.
- Username or email input.
- Password input.
- Show/hide password.
- Sign-in button.
- Loading state.
- Invalid credentials state.
- Session expiration state.

Use a centered login card with subtle branding.

This is an internal admin application.

Do not include customer registration, supplier registration, social media login, marketing banners, or unnecessary onboarding content.

---

# PAGE 02 — Dashboard

Route: /dashboard

Design a compact operational dashboard that provides actionable business information.

Include a page header:

- Title: Tổng quan.
- Business date.
- Date-range selector.
- Primary action: Tạo phiếu khách.

### Summary Cards

Display:

1. Total net sales for the selected period.
2. Total dead seafood compensation recorded for suppliers.
3. Unallocated dead seafood quantity.
4. Outstanding amounts from closed customer statements.

Clearly distinguish unsettled statement balances from actual cash received.

Do not display profit, inventory value, purchase costs, or stock quantities because these features are outside the current business scope.

### Main Sections

Include:

- Daily net sales trend.
- Recent customer sales.
- Recent dead seafood records.
- Customers with the largest outstanding statement balances.
- Suppliers with unallocated dead seafood.
- Seafood types missing a daily selling price.

### Quick Actions

Provide:

- Tạo phiếu khách.
- Cập nhật bảng giá.
- Tạo phiếu cua chết.
- Xem bảng kê.

Use charts only when they communicate meaningful operational information.

---

# PAGE 03 — Customer and Supplier Management

Route: /partners

Vietnamese page title: Khách & xưởng.

Use two tabs:

- Khách hàng.
- Xưởng.

### Customer Management

Display a searchable customer table with:

- Customer name.
- Number of sales records.
- Outstanding closed-statement amount.
- Active or inactive state.
- Last transaction date.
- Row actions.

Actions:

- View details.
- Edit customer.
- Deactivate or reactivate customer.

Create an Add Customer dialog containing:

- Customer name.

Important business constraint:

A customer may have one optional default supplier (changed by the user, 2026-12-22).

It only prefills the supplier on a new sale to save typing. A sale may still have items from several suppliers.

### Customer Detail View

Include:

- Customer information.
- Sales history.
- Customer-specific daily prices.
- Statement history.
- Outstanding statement balances.

Provide date filters and quick navigation to related records.

### Supplier Management

Display a searchable supplier table with:

- Supplier name.
- Number of customers served through sales.
- Recorded dead seafood quantity.
- Unallocated dead seafood quantity.
- Active or inactive state.
- Row actions.

Actions:

- View details.
- Edit supplier.
- Deactivate or reactivate supplier.

### Supplier Detail View

Include:

- Supplier information.
- Customers who purchased seafood originating from the supplier.
- Related sales items.
- Dead seafood records.
- Unallocated dead seafood.
- Supplier statement history.

Customers and suppliers must be connected indirectly through sales and sale items.

Do not allow permanent deletion of records referenced by existing transactions.

---

# PAGE 04 — Seafood Catalog

Route: /seafood

Vietnamese page title: Danh mục hải sản.

Design a catalog management page.

Include:

- Search input.
- Category filter.
- Active/inactive filter.
- Add Seafood button.

Seafood table columns:

- Seafood name.
- Category.
- Unit.
- Active state.
- Last updated.
- Actions.

Example seafood:

- Cua gạch.
- Cua đơn.
- Cua y.
- Cua thịt.
- Tôm.
- Tôm xấu.

Categories:

- CRAB.
- SHRIMP.
- OTHER.

Measurement unit: kg.

Create and edit dialogs should include:

- Seafood name.
- Category.

Do not include a fixed selling price, purchase price, inventory quantity, or stock level.

Daily prices are managed separately.

Support quick creation of new seafood types from transaction forms.

---

# PAGE 05 — Daily Pricing Management

Route: /prices

Vietnamese page title: Bảng giá hằng ngày.

This is one of the most important screens.

Design it specifically for rapid daily price updates.

### Page Header

Include:

- Selected price date.
- Previous-day navigation.
- Next-day navigation.
- Today shortcut.
- Copy Previous Prices button.
- Save All Prices button.

### Pricing Tabs

- Giá bán chung.
- Giá riêng khách hàng.

### General Daily Pricing Table

Display:

- Seafood name.
- Category.
- Previous available price.
- Current daily price.
- Price difference.
- Last updated.

Use inline editable numeric inputs.

Allow the administrator to update multiple prices without opening individual dialogs.

Support keyboard-friendly navigation using Tab and Enter.

Visually distinguish:

- Changed prices.
- Unchanged prices.
- Missing prices.
- Unsaved changes.

### Copy Pricing Workflow

Allow the administrator to:

1. Select the source date.
2. Select the destination date.
3. Copy existing prices.
4. Modify only the prices that changed.
5. Review and save the complete pricing table.

If the destination date already contains prices, preserve existing values by default and request explicit confirmation before overwriting.

### Customer-Specific Pricing

Allow the administrator to select a customer and manage exceptional prices for individual seafood types.

Show:

- General daily price.
- Customer-specific price.
- Effective suggested price.
- Price difference.

Allow customer-specific prices to be removed so that general prices apply again.

### Pricing Rules

Price priority:

1. Manually entered transaction price.
2. Customer-specific daily price.
3. General daily price.

If no applicable price exists, require manual entry.

Never silently apply yesterday's price.

Changing the daily price table must not change previously saved sales records.

Include:

- Unsaved changes warning.
- Bulk save confirmation.
- Price history view.
- Missing price indicators.
- Validation errors.

Do not include supplier-specific purchase prices or dead seafood compensation prices in this page.

---

# PAGE 06 — Customer Sales Management

Route: /sales

Vietnamese page title: Phiếu khách.

### Sales List

Include:

- Create Sale button.
- Customer filter.
- Supplier filter.
- Seafood filter.
- Date range.
- Settlement filter.
- Search.

Table columns:

- Sale ID.
- Sale date.
- Customer.
- Number of seafood items.
- Total sold quantity.
- Total dead quantity.
- Net payable amount.
- Derived settlement state.
- Actions.

Actions:

- View.
- Edit.
- Delete, when permitted.

### Create Sale Page

Route: /sales/create

Design a fast, keyboard-friendly sales entry form.

Header fields:

- Customer.
- Sale date.
- Optional note.

Prefill the supplier from the customer's default supplier when there is one. It stays editable.

### Dynamic Seafood Items

Each sale item contains:

- Seafood selector.
- Supplier selector.
- Sold quantity in kg.
- Dead quantity in kg.
- Net billable quantity.
- Suggested selling price.
- Actual selling price.
- Line amount.
- Remove item button.

Provide:

- Add seafood item.
- Duplicate item, if useful.
- Apply selected supplier to multiple items.

Allow different suppliers for different sale items.

Never include purchase price in the sales form.

### Automatic Pricing

When customer, sale date, and seafood are selected, retrieve the appropriate daily price.

Show whether the proposed price comes from:

- General daily pricing.
- Customer-specific pricing.
- Manual override.

Allow administrators to edit the actual selling price.

Changing the supplier must not change the suggested price under the current pricing model.

### Calculation

Net quantity = Sold quantity - Dead quantity.

Line amount = ROUND_HALF_UP(Net quantity × Unit price in VND).

Sale total = Sum of rounded line amounts.

Display all calculated values immediately.

Backend remains authoritative for financial calculations.

### Summary Section

Include:

- Total sold quantity.
- Total dead quantity.
- Total billable quantity.
- Total customer payable amount.

Use a sticky summary panel on desktop and a compact sticky bottom action area on mobile.

Provide:

- Save Sale.
- Save and Create Another.
- Cancel.

### Validation

Prevent:

- Empty sales.
- Missing suppliers.
- Missing seafood.
- Negative quantities.
- Dead quantity greater than sold quantity.
- Invalid prices.

Show inline field errors instead of relying exclusively on toast notifications.

---

# PAGE 07 — Dead Seafood Management

> **Superseded (user, 2026-12-20, spec 007).** Allocation, dead records, the tab "Hàng chết từ khách", both create dialogs and all allocation or settlement states are removed. Dead quantity is entered on the sale; `/dead-seafood` is only a tree (supplier, sale date, customer) where the user types prices and creates a supplier statement. Ignore this page's description below and every mention of allocated, unallocated or "Chưa phân bổ" elsewhere in this brief. See `docs/feedback/2026-12-20-remove-allocation.md`.

Route: /dead-seafood

Vietnamese page title: Phiếu cua chết.

This page must support detailed traceability of dead seafood originating from multiple customers and customer orders.

Use two main tabs:

1. Hàng chết từ khách.
2. Phiếu cua chết của xưởng.

### Tab 1 — Dead Seafood from Customers

Automatically derive dead seafood information from sale items.

Include filters:

- Supplier.
- Seafood type.
- Customer.
- Sale date range.
- Allocation state.

Summary metrics:

- Total dead quantity reported by customers.
- Total allocated quantity.
- Total unallocated quantity.
- Number of affected customers.

Display a detailed table containing:

- Customer name.
- Original sale ID.
- Original sale date.
- Supplier.
- Seafood type.
- Dead quantity.
- Allocated quantity.
- Remaining quantity.
- Allocation state.
- View original sale action.
- Selection checkbox.

Support grouping by:

- Supplier.
- Customer.
- Seafood type.

Example:

Supplier A has 20 kg of dead seafood.

- Customer B: 5 kg.
- Customer C: 8 kg.
- Customer D: 7 kg.

The administrator must be able to identify exactly which sales contributed to the total.

### Create Dead Seafood Record from Sales

Allow administrators to select one or multiple eligible sales items.

Selection constraints:

- All selected items must belong to the same supplier.
- All selected items must reference the same seafood type.
- Allocated quantity must not exceed the remaining dead quantity.
- Total allocated quantity must equal the dead seafood record quantity.

Allow partial allocation when necessary.

Automatically calculate the selected quantity.

The administrator enters:

- Record date.
- Compensation unit price.

Display:

- Supplier.
- Seafood type.
- Selected customer orders.
- Total allocated quantity.
- Compensation price.
- Total supplier compensation.

Compensation amount = ROUND_HALF_UP(Dead quantity × Compensation unit price).

The compensation price is independent of the customer selling price.

### Tab 2 — Supplier Dead Seafood Records

Display recorded dead seafood transactions.

Table columns:

- Record ID.
- Record date.
- Supplier.
- Seafood type.
- Dead quantity.
- Compensation unit price.
- Compensation amount.
- Linked customer orders.
- Derived settlement state.
- Actions.

Allow the administrator to expand a record and inspect its linked customers and original sales.

### Manual Record Creation

Support manual dead seafood records with:

- Supplier.
- Record date.
- Seafood type.
- Dead quantity.
- Compensation unit price.

Clearly identify records without linked sales as manual or unlinked records.

Do not require a separate source database field.

### Important Design Constraints

Do not create an approval workflow.

Do not introduce Pending, Approved, or Rejected statuses for individual dead seafood records.

Do not store an independent seafood_dead status.

Allocation states and settlement states are derived from related data.

Clearly distinguish:

- Unrecorded.
- Partially allocated.
- Fully allocated.
- Unlinked manual record.

Display warnings for potentially duplicated manual records.

Prevent over-allocation and duplicate financial recording.

---

# PAGE 08 — Periodic Statements and Settlement

Route: /statements

Vietnamese page title: Bảng kê theo kỳ.

Design a financial reporting and settlement workspace.

### Main Tabs

- Tạo bảng kê.
- Lịch sử chốt sổ.

### Statement Generation

Allow the administrator to select:

- Statement type: Customer or Supplier.
- Customer or supplier.
- Start date.
- End date.

Provide convenient date presets:

- First half of the month.
- Second half of the month.
- Full month.
- Last 15 days.
- Custom date range.

### Customer Statement

Display:

- Customer name.
- Statement period.
- Sale date.
- Seafood name.
- Sold quantity.
- Dead quantity.
- Net quantity.
- Selling unit price.
- Line amount.
- Total payable amount.

Do not expose internal supplier information in customer-facing exports.

### Supplier Statement

Display:

- Supplier name.
- Statement period.
- Dead seafood record date.
- Seafood type.
- Dead quantity.
- Compensation unit price.
- Compensation amount.
- Total supplier compensation.

Do not display total purchase debt, purchase costs, or inventory costs.

### Internal Traceability

Allow the administrator to inspect related customers and sales for each supplier dead seafood record.

Provide warnings for unallocated dead seafood before closing supplier statements.

### Statement Actions

Include:

- Preview Statement.
- Close Statement.
- Export PDF.
- Export Excel.
- Print.

Previewing a statement does not persist a database record.

Closing a statement creates an immutable financial snapshot.

### Statement History

Display:

- Statement ID.
- Statement type.
- Customer or supplier name.
- Period.
- Total amount.
- Closed date.
- Settlement state.
- Actions.

Statement states:

- CLOSED.
- SETTLED.
- CANCELLED.

Actions:

- View details.
- Download PDF.
- Download Excel.
- Mark as settled.
- Cancel eligible statement.

Do not allow direct modification of financial data in closed statements.

Prevent a transaction from being included in multiple active closed statements.

Support late-entered transactions from previous periods with explicit administrator confirmation.

### Settlement Detail

For customer statements, settlement means the customer has fully paid.

For supplier statements, settlement means the dead seafood compensation has been fully processed.

Do not introduce partial payment functionality in the MVP.

---

# PAGE 09 — Backup and Data Management

Route: /backup

Vietnamese page title: Sao lưu & dữ liệu.

Design a secure and straightforward data management screen.

### Backup Section

Display:

- Export all business data.
- Create backup.
- Download JSON backup.
- Backup history, if supported.
- Last successful backup, if supported.

### Legacy Data Import

Provide a drag-and-drop upload area for JSON files exported from the previous HTML application.

Use a multi-step import workflow:

1. Upload file.
2. Validate schema.
3. Preview records.
4. Identify invalid or duplicate records.
5. Confirm import.
6. Display import result.

Show counts for:

- Customers.
- Suppliers.
- Seafood types.
- Daily prices.
- Sales.
- Dead seafood records.
- Statements.

Do not automatically overwrite existing records.

### Restore Section

Separate destructive restore operations from regular import.

Require:

- Explicit confirmation.
- Backup of existing data.
- Clear explanation of consequences.
- Validation before execution.

Use a restrained destructive-action design.

Never expose passwords, API keys, or authentication secrets in business backups.

---

## 7. Global Component Requirements

Create a reusable component library containing:

- AppSidebar.
- AppHeader.
- Breadcrumbs.
- PageHeader.
- DataTable.
- FilterBar.
- SearchInput.
- CustomerCombobox.
- SupplierCombobox.
- SeafoodCombobox.
- DateRangePicker.
- CurrencyInput.
- QuantityInput.
- EditablePriceTable.
- DynamicSaleItems.
- AllocationTable.
- FinancialSummary.
- EmptyState.
- LoadingSkeleton.
- ErrorState.
- ConfirmDialog.
- DeleteDialog.
- StatementPreview.
- ExportMenu.
- Pagination.
- Toast notifications.

Use consistent interaction patterns across every page.

All table actions and form controls must be accessible using a keyboard.

---

## 8. Interaction States

Design the following states for every relevant page:

- Default state.
- Loading state.
- Empty state.
- Error state.
- Validation state.
- Disabled state.
- Hover state.
- Focus state.
- Unsaved changes state.
- Successful submission.
- Network failure.
- Confirmation dialogs.

Do not rely solely on color to communicate information.

Provide accessible contrast, clear focus indicators, descriptive field labels, and meaningful error messages.

---

## 9. Responsive Design

Generate designs for:

- Desktop: 1440px.
- Tablet: 768px.
- Mobile: 390px.

On desktop, prioritize compact tables and efficient keyboard-based data entry.

On mobile:

- Convert wide transaction tables into structured record cards where appropriate.
- Use full-width inputs.
- Keep primary actions visible.
- Provide searchable selectors.
- Use suitable numeric keyboards.
- Avoid horizontal scrolling in transaction forms.
- Preserve access to detailed financial information.

Design mobile forms specifically for frequent business use, rather than simply shrinking desktop layouts.

---

## 10. Business Constraints

Strictly follow these requirements:

- A customer's default supplier is optional and only prefills new sales.
- Supplier selection belongs to individual sale items.
- Daily selling prices fluctuate.
- Support general daily prices and customer-specific exceptions.
- Preserve actual selling prices in saved transactions.
- Never recalculate historical sales using current prices.
- Sales forms do not contain purchase prices.
- Dead seafood compensation prices are entered independently.
- Dead seafood must be traceable to customers and original sales.
- Manual dead seafood records remain supported.
- Prevent duplicate allocation.
- Do not introduce individual dead seafood approval statuses.
- Statement closing and financial settlement are separate operations.
- Preserve closed statement snapshots.
- All financial values use VND.
- Quantities use kilograms.
- Round financial amounts to the nearest VND per transaction line.
- Do not introduce inventory, purchasing, profit calculation, or unrelated ERP features.

---

## 11. Future AI Integration

Prepare the design architecture for optional AI voice-assisted data entry.

Reserve a reusable Voice Input component for:

- Sales creation.
- Daily pricing.
- Dead seafood recording.

The future workflow should be:

1. Administrator records Vietnamese speech.
2. Speech is converted to text.
3. AI extracts structured transaction information.
4. Existing form fields are populated.
5. Administrator reviews and corrects the data.
6. Administrator explicitly confirms the transaction.
7. Backend validates and saves the data.

Do not design AI as an autonomous financial decision maker.

Voice-assisted data entry is a future enhancement, not a required working feature in the current MVP.

---

## 12. Expected Deliverables

Generate a complete and consistent product design including:

1. Design tokens and visual identity.
2. Typography and spacing guidelines.
3. Reusable UI component library.
4. Desktop application shell.
5. Mobile navigation system.
6. Authentication page.
7. Dashboard.
8. Customer and supplier management.
9. Seafood catalog.
10. Daily pricing management.
11. Customer sales list and creation form.
12. Dead seafood traceability and allocation workflow.
13. Periodic statements and settlement history.
14. Backup and restore interface.
15. Loading, empty, error, and confirmation states.
16. Responsive desktop, tablet, and mobile layouts.
17. Interactive navigation and form prototypes.

Use realistic Vietnamese business data instead of lorem ipsum.

Ensure every page belongs to the same coherent visual design system.

The final result should look like a polished, practical, production-ready SaaS platform designed for daily seafood distribution operations.

Prioritize usability and business efficiency over decorative visual complexity.
