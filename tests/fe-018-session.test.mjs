import test from 'node:test'
import assert from 'node:assert/strict'
import { ApiError } from '../frontend/src/lib/api.ts'
import {
  getSession,
  loginPath,
  safeReturnPath,
} from '../frontend/src/lib/session.ts'

function mockFetch(impl) {
  const original = globalThis.fetch
  globalThis.fetch = impl
  return () => {
    globalThis.fetch = original
  }
}

test('getSession returns user when /api/auth/me responds 200 with user.username', async (t) => {
  t.after(
    mockFetch(async () =>
      new Response(
        JSON.stringify({ user: { id: '550e8400-e29b-41d4-a716-446655440000', username: 'chu_vua' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    ),
  )

  const session = await getSession()
  assert.deepEqual(session, {
    user: { id: '550e8400-e29b-41d4-a716-446655440000', username: 'chu_vua' },
    expired: false,
  })
})

test('getSession returns user: null with expired flag for UNAUTHENTICATED and SESSION_EXPIRED', async (t) => {
  const r1 = mockFetch(async () =>
    new Response(
      JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'Vui lòng đăng nhập' } }),
      { status: 401, headers: { 'Content-Type': 'application/json' } },
    ),
  )
  try {
    const s1 = await getSession()
    assert.deepEqual(s1, { user: null, expired: false })
  } finally {
    r1()
  }

  const r2 = mockFetch(async () =>
    new Response(
      JSON.stringify({
        error: {
          code: 'SESSION_EXPIRED',
          message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        },
      }),
      { status: 401, headers: { 'Content-Type': 'application/json' } },
    ),
  )
  try {
    const s2 = await getSession()
    assert.deepEqual(s2, { user: null, expired: true })
  } finally {
    r2()
  }
})

test('getSession throws ApiError for 500, HTML, and 200 without user.username', async () => {
  const cases = [
    {
      name: '500 contract error',
      fn: async () =>
        new Response(
          JSON.stringify({ error: { code: 'INTERNAL', message: 'Lỗi máy chủ. Vui lòng thử lại.' } }),
          { status: 500, headers: { 'Content-Type': 'application/json' } },
        ),
    },
    {
      name: '200 HTML',
      fn: async () =>
        new Response('<!doctype html><html></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
    },
    {
      name: '200 empty object',
      fn: async () =>
        new Response(JSON.stringify({}), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    },
  ]

  for (const c of cases) {
    const restore = mockFetch(c.fn)
    try {
      await assert.rejects(() => getSession(), ApiError, c.name)
    } finally {
      restore()
    }
  }
})

test('safeReturnPath keeps valid internal paths and rejects unsafe or auth paths', () => {
  assert.equal(safeReturnPath('/sales/1?tab=a#b'), '/sales/1?tab=a#b')

  const rejected = [
    null,
    '',
    'sales',
    'https://evil.com',
    '//evil.com',
    '/\\evil.com',
    '/\t/evil.com',
    '/.//evil.com',
    '/%2e//evil.com',
    '//',
    'javascript:alert(1)',
    '/login',
    '/LOGIN/?next=/x',
    '/logout',
  ]

  for (const raw of rejected) {
    assert.equal(safeReturnPath(raw), '/dashboard', `expected ${JSON.stringify(raw)} -> /dashboard`)
  }
})

test('loginPath and safeReturnPath round-trip a path with ?, & and Vietnamese text', () => {
  const original = '/sales?q=cua biển&state=empty'
  const built = loginPath(original)
  assert.ok(built.startsWith('/login?'))

  const nextParam = new URL(built, 'https://app.invalid').searchParams.get('next')
  assert.equal(nextParam, original)

  const restored = safeReturnPath(nextParam)
  const parsed = new URL(restored, 'https://app.invalid')
  assert.equal(parsed.pathname, '/sales')
  assert.equal(parsed.searchParams.get('q'), 'cua biển')
  assert.equal(parsed.searchParams.get('state'), 'empty')
})
