export const UNREACHABLE_MESSAGE =
  'Không kết nối được máy chủ. Vui lòng thử lại.'

export type UnauthenticatedCode = 'UNAUTHENTICATED' | 'SESSION_EXPIRED'

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

let unauthenticatedHandler: ((code: UnauthenticatedCode) => void) | null = null

export function onUnauthenticated(
  handler: ((code: UnauthenticatedCode) => void) | null,
): void {
  unauthenticatedHandler = handler
}

function parseContractError(
  payload: unknown,
): { code: string; message: string } | null {
  if (!payload || typeof payload !== 'object') return null
  const err = (payload as { error?: unknown }).error
  if (!err || typeof err !== 'object') return null
  const code = (err as { code?: unknown }).code
  const message = (err as { message?: unknown }).message
  if (typeof code !== 'string' || code.length === 0) return null
  if (typeof message !== 'string' || message.length === 0) return null
  return { code, message }
}

export async function api<T = unknown>(
  path: string,
  options?: { method?: string; body?: unknown },
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  }

  let body: string | undefined
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  let res: Response
  try {
    res = await fetch(path, {
      method: options?.method,
      headers,
      body,
      signal: AbortSignal.timeout(60_000),
    })
  } catch {
    throw new ApiError(0, 'UNREACHABLE', UNREACHABLE_MESSAGE)
  }

  if (res.status === 204) {
    return undefined as T
  }

  let parsed: unknown
  try {
    parsed = await res.json()
  } catch {
    throw new ApiError(res.status, 'UNREACHABLE', UNREACHABLE_MESSAGE)
  }

  if (res.ok) {
    return parsed as T
  }

  const contractError = parseContractError(parsed)
  if (!contractError) {
    throw new ApiError(res.status, 'UNREACHABLE', UNREACHABLE_MESSAGE)
  }

  if (
    res.status === 401 &&
    (contractError.code === 'UNAUTHENTICATED' ||
      contractError.code === 'SESSION_EXPIRED') &&
    !path.startsWith('/api/auth/')
  ) {
    unauthenticatedHandler?.(contractError.code)
  }

  throw new ApiError(res.status, contractError.code, contractError.message)
}
