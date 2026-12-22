import test from 'node:test'
import assert from 'node:assert/strict'
import { api, ApiError, onUnauthenticated } from '../frontend/src/lib/api.ts'

const UNREACHABLE_MESSAGE = 'Không kết nối được máy chủ. Vui lòng thử lại.'

function mockFetch(impl) {
  const original = globalThis.fetch
  globalThis.fetch = impl
  return () => {
    globalThis.fetch = original
  }
}

test('api() returns parsed JSON for 200 responses and sends JSON body when provided', async (t) => {
  let capturedUrl = null
  let capturedInit = null
  t.after(
    mockFetch(async (url, init) => {
      capturedUrl = url
      capturedInit = init
      return new Response(JSON.stringify({ user: { id: 'u1', username: 'admin' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }),
  )

  const data = await api('/api/auth/login', {
    method: 'POST',
    body: { username: 'admin', password: 'secret' },
  })

  assert.deepEqual(data, { user: { id: 'u1', username: 'admin' } })
  assert.equal(capturedUrl, '/api/auth/login')
  assert.equal(capturedInit.method, 'POST')
  assert.equal(capturedInit.body, JSON.stringify({ username: 'admin', password: 'secret' }))
  assert.ok(capturedInit.signal instanceof AbortSignal)
})

test('api() returns undefined for 204 responses', async (t) => {
  t.after(
    mockFetch(async () => new Response(null, { status: 204 })),
  )

  const data = await api('/api/auth/logout', { method: 'POST' })
  assert.equal(data, undefined)
})

test('api() throws ApiError with server code and Vietnamese message for contract errors', async (t) => {
  t.after(
    mockFetch(async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 'TOO_MANY_ATTEMPTS',
            message: 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau.',
          },
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } },
      ),
    ),
  )

  await assert.rejects(
    () => api('/api/auth/login', { method: 'POST', body: { username: 'a', password: 'b' } }),
    (err) => {
      assert.ok(err instanceof ApiError)
      assert.equal(err.status, 429)
      assert.equal(err.code, 'TOO_MANY_ATTEMPTS')
      assert.equal(err.message, 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau.')
      return true
    },
  )
})

test('api() throws UNREACHABLE ApiError for 200 HTML, 500 plain text, non-contract JSON, and rejected fetch', async (t) => {
  const cases = [
    {
      name: '200 with HTML',
      fn: async () =>
        new Response('<!doctype html><html><body>SPA</body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
    },
    {
      name: '500 with plain text',
      fn: async () =>
        new Response('Internal Server Error', {
          status: 500,
          headers: { 'Content-Type': 'text/plain' },
        }),
    },
    {
      name: 'error JSON of another shape',
      fn: async () =>
        new Response(JSON.stringify({ detail: 'unexpected' }), {
          status: 502,
          headers: { 'Content-Type': 'application/json' },
        }),
    },
    {
      name: 'rejected fetch',
      fn: async () => {
        throw new TypeError('fetch failed')
      },
    },
  ]

  for (const c of cases) {
    const restore = mockFetch(c.fn)
    try {
      await assert.rejects(
        () => api('/api/sales'),
        (err) => {
          assert.ok(err instanceof ApiError, c.name)
          assert.equal(err.code, 'UNREACHABLE', c.name)
          assert.equal(err.message, UNREACHABLE_MESSAGE, c.name)
          return true
        },
      )
    } finally {
      restore()
    }
  }
})

test('onUnauthenticated runs for 401 UNAUTHENTICATED and SESSION_EXPIRED outside /api/auth/*', async (t) => {
  let calls = 0
  onUnauthenticated(() => {
    calls += 1
  })
  t.after(() => onUnauthenticated(null))

  for (const code of ['UNAUTHENTICATED', 'SESSION_EXPIRED']) {
    const restore = mockFetch(async () =>
      new Response(
        JSON.stringify({ error: { code, message: 'Vui lòng đăng nhập' } }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      ),
    )
    try {
      await assert.rejects(() => api('/api/sales'), ApiError)
    } finally {
      restore()
    }
  }

  assert.equal(calls, 2)
})

test('onUnauthenticated does NOT run for /api/auth/*, INVALID_CREDENTIALS, or other statuses', async (t) => {
  let calls = 0
  onUnauthenticated(() => {
    calls += 1
  })
  t.after(() => onUnauthenticated(null))

  const cases = [
    { path: '/api/auth/me', status: 401, code: 'UNAUTHENTICATED' },
    { path: '/api/auth/me', status: 401, code: 'SESSION_EXPIRED' },
    { path: '/api/auth/login', status: 401, code: 'INVALID_CREDENTIALS' },
    { path: '/api/sales', status: 401, code: 'INVALID_CREDENTIALS' },
    { path: '/api/sales', status: 403, code: 'CROSS_SITE' },
    { path: '/api/sales', status: 500, code: 'INTERNAL' },
  ]

  for (const c of cases) {
    const restore = mockFetch(async () =>
      new Response(
        JSON.stringify({ error: { code: c.code, message: 'Lỗi' } }),
        { status: c.status, headers: { 'Content-Type': 'application/json' } },
      ),
    )
    try {
      await assert.rejects(() => api(c.path), ApiError)
    } finally {
      restore()
    }
  }

  assert.equal(calls, 0)
})
