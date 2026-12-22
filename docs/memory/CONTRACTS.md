# FE ↔ BE contracts
The only place FE and BE meet. Owner: Opus via spec-writer (written in the spec's commit, before dispatch). Workers read only; a change needed → `orca orchestration ask`.

Format per endpoint:

### METHOD /path
- Request: <body / params>
- Response: <status + body>
- Errors: <status + body>
- Status: requested (by <fe|be>, spec NNN) | agreed (spec NNN) | implemented (spec NNN)

The post-merge hook lists every entry not yet `implemented` after each merge.

## Auth (spec 017)

### Rules for every /api route
- Every route needs the session cookie, except `GET /api/health`, `POST /api/auth/login` and `POST /api/auth/logout`. The browser sends the cookie by itself on same-origin requests; JavaScript cannot read it.
- Errors: `{ "error": { "code", "message" } }`, with `message` in Vietnamese and ready to show. Shared codes:

| Status | Code | Message |
|---|---|---|
| 400 | `INVALID_INPUT` | Dữ liệu không hợp lệ |
| 401 | `UNAUTHENTICATED` (no cookie) | Vui lòng đăng nhập |
| 401 | `SESSION_EXPIRED` (cookie sent, session no longer valid) | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| 403 | `CROSS_SITE` (write sent from another site) | Yêu cầu bị từ chối |
| 404 | `NOT_FOUND` | Không tìm thấy |
| 500 | `INTERNAL` | Lỗi máy chủ. Vui lòng thử lại. |
- Status: implemented (spec 017)

### POST /api/auth/login
- Request: `{ "username": string, "password": string }`, both required, at most 200 characters each. Case and outer spaces of the username are ignored.
- Response: 200 `{ "user": { "id": uuid, "username": string } }` and `Set-Cookie`. The session lasts 7 days.
- Errors: 400; 401 `INVALID_CREDENTIALS` "Sai tên đăng nhập hoặc mật khẩu" (unknown user or wrong password); 403; 429 `TOO_MANY_ATTEMPTS` "Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau." with `Retry-After` in seconds; 500
- Status: implemented (spec 017)

### POST /api/auth/logout
- Request: no body
- Response: 204, also without a session. Clears the cookie.
- Errors: 403; 500 (still logged in, retry)
- Status: implemented (spec 017)

### GET /api/auth/me
- Request: none
- Response: 200 `{ "user": { "id": uuid, "username": string } }`
- Errors: 401 `UNAUTHENTICATED` or `SESSION_EXPIRED`; 500
- Status: implemented (spec 017)

## Catalog and daily prices (spec 014)
The shared rules and codes above apply (session, 400, 401, 403, 404, 500). Ids are uuid, `createdAt` and `updatedAt` are ISO timestamps, dates are `YYYY-MM-DD` from `2000-01-01` on. An unknown field in a body gives 400. One more shared code: 409 `NAME_TAKEN` "Tên đã tồn tại".

- `Customer`: `{ id, name, isActive, defaultSupplierId: uuid | null, createdAt, updatedAt }`
- `Supplier`: `{ id, name, isActive, createdAt, updatedAt }`
- `Seafood`: `{ id, name, category: "CRAB" | "SHRIMP" | "OTHER", isActive, createdAt, updatedAt }`
- `DailyPrice`: `{ seafoodId, customerId: uuid | null, priceDate, unitPrice, updatedAt }`. `customerId: null` is the general price; `unitPrice` is integer VND >= 0.
- `name`: stored trimmed and in NFC, 1 to 120 characters, unique per resource ignoring case.

### GET /api/customers
- Request: none
- Response: 200 `{ "items": Customer[] }`, active and inactive, oldest first, no paging
- Errors: 401; 500
- Status: implemented (spec 014)

### POST /api/customers
- Request: `{ name, defaultSupplierId?: uuid | null }`
- Response: 201 `{ "item": Customer }`, active
- Errors: 400 (also an unknown `defaultSupplierId`); 401; 403; 409 `NAME_TAKEN`; 500
- Status: implemented (spec 014)

### PATCH /api/customers/:id
- Request: at least one of `name`, `isActive`, `defaultSupplierId` (`null` clears it); fields not sent stay unchanged
- Response: 200 `{ "item": Customer }`
- Errors: 400 (also an unknown `defaultSupplierId`); 401; 403; 404 (unknown id or not a uuid); 409 `NAME_TAKEN`; 500
- Status: implemented (spec 014)

### GET /api/suppliers
- Request: none
- Response: 200 `{ "items": Supplier[] }`, active and inactive, oldest first, no paging
- Errors: 401; 500
- Status: implemented (spec 014)

### POST /api/suppliers
- Request: `{ name }`
- Response: 201 `{ "item": Supplier }`, active
- Errors: 400; 401; 403; 409 `NAME_TAKEN`; 500
- Status: implemented (spec 014)

### PATCH /api/suppliers/:id
- Request: at least one of `name`, `isActive`; fields not sent stay unchanged
- Response: 200 `{ "item": Supplier }`
- Errors: 400; 401; 403; 404 (unknown id or not a uuid); 409 `NAME_TAKEN`; 500
- Status: implemented (spec 014)

### GET /api/seafood
- Request: none
- Response: 200 `{ "items": Seafood[] }`, active and inactive, oldest first, no paging
- Errors: 401; 500
- Status: implemented (spec 014)

### POST /api/seafood
- Request: `{ name, category }`
- Response: 201 `{ "item": Seafood }`, active
- Errors: 400; 401; 403; 409 `NAME_TAKEN`; 500
- Status: implemented (spec 014)

### PATCH /api/seafood/:id
- Request: at least one of `name`, `isActive`, `category`; fields not sent stay unchanged
- Response: 200 `{ "item": Seafood }`
- Errors: 400; 401; 403; 404 (unknown id or not a uuid); 409 `NAME_TAKEN`; 500
- Status: implemented (spec 014)

### GET /api/daily-prices
- Request: `?from=YYYY-MM-DD&to=YYYY-MM-DD`, both required and inclusive, `from <= to`, no maximum range
- Response: 200 `{ "items": DailyPrice[] }`, by date, general and customer prices together
- Errors: 400; 401; 500
- Status: implemented (spec 014)

### PUT /api/daily-prices
- Request: `{ "upserts": { seafoodId, customerId, priceDate, unitPrice }[], "removals": { seafoodId, customerId, priceDate }[] }`. Both lists are required and may be empty, but together hold 1 to 5000 rows. `customerId` is required (`null` for the general price). Each day, seafood and customer at most once across both lists. Body up to 1 MB.
- Response: 200 `{ "items": DailyPrice[] }`, the saved `upserts`. All or nothing. Removing a price that does not exist is not an error.
- Errors: 400 (also an unknown seafood or customer in `upserts`); 401; 403; 500
- Status: implemented (spec 014)

## Sales (spec 015)
The shared rules and codes above apply (session, 400, 401, 403, 404, 500), as do the id, date and unknown-field rules of "Catalog and daily prices". Three more codes, all 409 with a message ready to show:

| Code | Message |
|---|---|
| `SALE_CHANGED` (spec 020) | Phiếu đã được người khác sửa. Vui lòng tải lại. |
| `SALE_LOCKED` | `PUT`: Không thể sửa phiếu đã chốt bảng kê. `DELETE`: Không thể xóa phiếu đã chốt bảng kê (both without a final period) |
| `PERIOD_CLOSED` | Customer period: Ngày 05/12/2026 đã nằm trong bảng kê BK0001. Vui lòng chọn ngày thuộc kỳ sau. Supplier period (text changed by spec 019): Ngày 10/12/2026 đã nằm trong bảng kê BK0002 (Xưởng Đạt). Vui lòng chọn ngày thuộc kỳ sau của xưởng. If both apply, the customer one is sent. |

- `Sale`: `{ id, code, customerId, saleDate, note: string | null, isLocked, totalAmount, items: SaleItem[], createdAt, updatedAt }`. `code` (`PK0044`) is for display; paths use `id`. `isLocked`: a line is in a closed or settled statement, so the sale cannot be edited or deleted.
- `SaleItem`: `{ id, supplierId, seafoodId, soldQuantity, deadQuantity, unitPrice, amount }`, in entry order. Quantities are kg with at most 3 decimals; `unitPrice`, `amount` and `totalAmount` are integer VND. Line ids change on every `PUT`.
- `SaleInput`: `{ customerId, saleDate, note: string | null, items: { supplierId, seafoodId, soldQuantity, deadQuantity, unitPrice }[] }`, every field required, at least one item. `soldQuantity` > 0, `0 <= deadQuantity <= soldQuantity`, `unitPrice` >= 0. The server computes the amounts. Body up to 100 kB.
- Version (spec 020): `PUT` and `DELETE` must send the `updatedAt` of the sale the user opened, exactly as received (`2026-12-22T10:00:00.123Z`). If the sale was saved since then, the answer is `SALE_CHANGED` and nothing is written. Every `PUT` returns a new `updatedAt`; use that one for the next save. Refusals come in this order: 404, `SALE_LOCKED`, 400, `SALE_CHANGED`, `PERIOD_CLOSED` (400 for an unknown customer, supplier or seafood comes last).

### GET /api/sales
- Request: `?from&to&customerId&supplierId`, all optional; dates inclusive, `from <= to`. `supplierId` keeps sales with at least one line of that supplier and returns all their lines.
- Response: 200 `{ "items": Sale[] }`, newest first (date, then code), no paging
- Errors: 400; 401; 500
- Status: implemented (spec 015)

### GET /api/sales/:id
- Request: none
- Response: 200 `{ "item": Sale }`
- Errors: 401; 404 (unknown id or not a uuid); 500
- Status: implemented (spec 015)

### POST /api/sales
- Request: `SaleInput`
- Response: 201 `{ "item": Sale }`
- Errors: 400 (also an unknown customer, supplier or seafood); 401; 403; 409 `PERIOD_CLOSED` (the date is inside a closed or settled statement of that customer, or of the supplier of a line with `deadQuantity` > 0); 500
- Status: implemented (spec 015)

### PUT /api/sales/:id
- Request: `SaleInput & { updatedAt }`, `updatedAt` required; replaces the whole sale, items included
- Response: 200 `{ "item": Sale }`
- Errors: 400 (as `POST`, also a missing or malformed `updatedAt`); 401; 403; 404; 409 `SALE_LOCKED`; 409 `SALE_CHANGED`; 409 `PERIOD_CLOSED` (customer: only when the date or customer changes; supplier: only when the date changes or the total `deadQuantity` of a supplier and seafood goes up); 500
- Status: agreed (spec 020: `updatedAt` and `SALE_CHANGED`; the rest is live since spec 015)

### DELETE /api/sales/:id
- Request: `?updatedAt=<version>`, required; no body
- Response: 204
- Errors: 400 (missing or malformed `updatedAt`, unknown parameter); 401; 403; 404; 409 `SALE_LOCKED`; 409 `SALE_CHANGED`; 500
- Status: agreed (spec 020: `updatedAt` and `SALE_CHANGED`; the rest is live since spec 015)

## Statements (spec 016)
The shared rules and codes above apply (session, 400, 401, 403, 404, 500), as do the id, date and unknown-field rules of "Catalog and daily prices". More codes, all 409 with a message ready to show:

| Code | Message |
|---|---|
| `PERIOD_OVERLAP` | Kỳ bảng kê trùng với BK0002 (06/11/2026 – 06/12/2026). Fallback without details: Kỳ bảng kê trùng với bảng kê khác của đối tác này |
| `STATEMENT_EMPTY` | Không có giao dịch chưa chốt trong khoảng thời gian đã chọn |
| `DEAD_PRICE_MISSING` | Chưa nhập đủ giá cua chết |
| `STATEMENT_CHANGED` | Phiếu bán trong kỳ đã thay đổi. Vui lòng tải lại và kiểm tra trước khi chốt. |
| `STATEMENT_NOT_CLOSED` | `settle`: Chỉ có thể thanh toán bảng kê đang ở trạng thái Đã chốt. `cancel`: Chỉ có thể hủy chốt bảng kê đang ở trạng thái Đã chốt (both without a final period) |

- `Statement`: `{ id, code, type: "CUSTOMER" | "SUPPLIER", customerId: uuid | null, supplierId: uuid | null, partyName, startDate, endDate, totalAmount, status: "CLOSED" | "SETTLED" | "CANCELLED", closedAt, settledAt: timestamp | null, createdAt, updatedAt }`. `code` (`BK0001`) is for display; paths use `id`. The id of the other party type is `null`.
- `StatementItem`: `{ id, saleItemId: uuid | null, transactionDate, seafoodName, quantity, deadQuantity, unitPrice, amount }`. CUSTOMER: `quantity` is sold kg and `amount` is (`quantity` - `deadQuantity`) x `unitPrice`. SUPPLIER: `quantity` is dead kg, `deadQuantity` is 0 and `unitPrice` is the dead price. `saleItemId` can be `null` only in a cancelled statement.
- No preview endpoint: if the period overlaps no closed or settled statement of the party, the lines are all lines of `GET /api/sales` in the period (CUSTOMER: that customer's; SUPPLIER: that supplier's with `deadQuantity` > 0). Round each line, then sum.

### GET /api/statements
- Request: none
- Response: 200 `{ "items": Statement[] }`, all types and statuses, without lines, last closed first, no paging
- Errors: 401; 500
- Status: implemented (spec 016)

### GET /api/statements/:id
- Request: none
- Response: 200 `{ "item": Statement & { items: StatementItem[] } }`, lines by date
- Errors: 401; 404 (unknown id or not a uuid); 500
- Status: implemented (spec 016)

### POST /api/statements
- Request: `{ type: "CUSTOMER", partyId, startDate, endDate, expectedTotal }` or `{ type: "SUPPLIER", partyId, startDate, endDate, expectedTotal, deadPrices: { seafoodId, unitPrice }[] }`, every field required, `startDate <= endDate`. `deadPrices` holds integer VND/kg > 0, each seafood at most once; prices for seafood without lines are ignored. `expectedTotal` is the total the user confirmed (integer VND >= 0). The server picks the lines, computes the total and only compares it with `expectedTotal`.
- Response: 201 `{ "item": Statement }`, status `CLOSED`; its sales are now locked
- Errors: 400 (also an unknown party); 401; 403; 409 `PERIOD_OVERLAP`, `STATEMENT_EMPTY`, `DEAD_PRICE_MISSING` or `STATEMENT_CHANGED` (nothing saved; on `STATEMENT_CHANGED`, reload the sales and let the user confirm again); 500
- Status: implemented (spec 016)

### POST /api/statements/:id/settle
- Request: no body
- Response: 200 `{ "item": Statement }`, status `SETTLED`
- Errors: 401; 403; 404; 409 `STATEMENT_NOT_CLOSED`; 500
- Status: implemented (spec 016)

### POST /api/statements/:id/cancel
- Request: no body
- Response: 200 `{ "item": Statement }`, status `CANCELLED`; its lines are released and its period is free again
- Errors: 401; 403; 404; 409 `STATEMENT_NOT_CLOSED`; 500
- Status: implemented (spec 016)
