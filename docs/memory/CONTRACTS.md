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
- Status: agreed (spec 014)

### POST /api/customers
- Request: `{ name, defaultSupplierId?: uuid | null }`
- Response: 201 `{ "item": Customer }`, active
- Errors: 400 (also an unknown `defaultSupplierId`); 401; 403; 409 `NAME_TAKEN`; 500
- Status: agreed (spec 014)

### PATCH /api/customers/:id
- Request: at least one of `name`, `isActive`, `defaultSupplierId` (`null` clears it); fields not sent stay unchanged
- Response: 200 `{ "item": Customer }`
- Errors: 400 (also an unknown `defaultSupplierId`); 401; 403; 404 (unknown id or not a uuid); 409 `NAME_TAKEN`; 500
- Status: agreed (spec 014)

### GET /api/suppliers
- Request: none
- Response: 200 `{ "items": Supplier[] }`, active and inactive, oldest first, no paging
- Errors: 401; 500
- Status: agreed (spec 014)

### POST /api/suppliers
- Request: `{ name }`
- Response: 201 `{ "item": Supplier }`, active
- Errors: 400; 401; 403; 409 `NAME_TAKEN`; 500
- Status: agreed (spec 014)

### PATCH /api/suppliers/:id
- Request: at least one of `name`, `isActive`; fields not sent stay unchanged
- Response: 200 `{ "item": Supplier }`
- Errors: 400; 401; 403; 404 (unknown id or not a uuid); 409 `NAME_TAKEN`; 500
- Status: agreed (spec 014)

### GET /api/seafood
- Request: none
- Response: 200 `{ "items": Seafood[] }`, active and inactive, oldest first, no paging
- Errors: 401; 500
- Status: agreed (spec 014)

### POST /api/seafood
- Request: `{ name, category }`
- Response: 201 `{ "item": Seafood }`, active
- Errors: 400; 401; 403; 409 `NAME_TAKEN`; 500
- Status: agreed (spec 014)

### PATCH /api/seafood/:id
- Request: at least one of `name`, `isActive`, `category`; fields not sent stay unchanged
- Response: 200 `{ "item": Seafood }`
- Errors: 400; 401; 403; 404 (unknown id or not a uuid); 409 `NAME_TAKEN`; 500
- Status: agreed (spec 014)

### GET /api/daily-prices
- Request: `?from=YYYY-MM-DD&to=YYYY-MM-DD`, both required and inclusive, `from <= to`, no maximum range
- Response: 200 `{ "items": DailyPrice[] }`, by date, general and customer prices together
- Errors: 400; 401; 500
- Status: agreed (spec 014)

### PUT /api/daily-prices
- Request: `{ "upserts": { seafoodId, customerId, priceDate, unitPrice }[], "removals": { seafoodId, customerId, priceDate }[] }`. Both lists are required and may be empty, but together hold 1 to 5000 rows. `customerId` is required (`null` for the general price). Each day, seafood and customer at most once across both lists. Body up to 1 MB.
- Response: 200 `{ "items": DailyPrice[] }`, the saved `upserts`. All or nothing. Removing a price that does not exist is not an error.
- Errors: 400 (also an unknown seafood or customer in `upserts`); 401; 403; 500
- Status: agreed (spec 014)
