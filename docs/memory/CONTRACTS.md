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
