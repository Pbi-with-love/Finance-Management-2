import { api, ApiError, UNREACHABLE_MESSAGE } from './api.ts'

export interface SessionUser {
  id: string
  username: string
}

export type SessionResult =
  | { user: SessionUser; expired: false }
  | { user: null; expired: boolean }

const DUMMY_ORIGIN = 'https://app.invalid'
const CONTROL_OR_BACKSLASH = /[\x00-\x1f\x7f\\]/

export async function getSession(): Promise<SessionResult> {
  let payload: unknown
  try {
    payload = await api<unknown>('/api/auth/me')
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      if (err.code === 'UNAUTHENTICATED') {
        return { user: null, expired: false }
      }
      if (err.code === 'SESSION_EXPIRED') {
        return { user: null, expired: true }
      }
    }
    throw err
  }

  const user =
    payload && typeof payload === 'object'
      ? (payload as { user?: unknown }).user
      : null

  if (!user || typeof user !== 'object') {
    throw new ApiError(200, 'UNREACHABLE', UNREACHABLE_MESSAGE)
  }

  const id = (user as { id?: unknown }).id
  const username = (user as { username?: unknown }).username
  if (
    typeof id !== 'string' ||
    id.length === 0 ||
    typeof username !== 'string' ||
    username.length === 0
  ) {
    throw new ApiError(200, 'UNREACHABLE', UNREACHABLE_MESSAGE)
  }

  return { user: { id, username }, expired: false }
}

export function loginPath(path: string): string {
  return `/login?next=${encodeURIComponent(path)}`
}

function isAuthRoute(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase()
  return normalized === '/login' || normalized === '/logout'
}

export function safeReturnPath(raw: string | null | undefined): string {
  if (typeof raw !== 'string' || !raw.startsWith('/')) {
    return '/dashboard'
  }
  if (CONTROL_OR_BACKSLASH.test(raw)) {
    return '/dashboard'
  }

  try {
    const url = new URL(raw, DUMMY_ORIGIN)
    if (url.origin !== DUMMY_ORIGIN || url.pathname.startsWith('//')) {
      return '/dashboard'
    }

    const decoded = decodeURIComponent(url.pathname)
    if (CONTROL_OR_BACKSLASH.test(decoded)) {
      return '/dashboard'
    }

    const decodedUrl = new URL(decoded, DUMMY_ORIGIN)
    if (
      decodedUrl.origin !== DUMMY_ORIGIN ||
      decodedUrl.pathname.startsWith('//')
    ) {
      return '/dashboard'
    }

    if (isAuthRoute(url.pathname) || isAuthRoute(decodedUrl.pathname)) {
      return '/dashboard'
    }

    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return '/dashboard'
  }
}
