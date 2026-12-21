import crypto from 'node:crypto'
import type { Request, Response, NextFunction } from 'express'
import type { PoolClient } from 'pg'

export type Database = Pick<PoolClient, 'query'>
export const validUsername = /^[a-z0-9._@+-]{3,64}$/

const errors = {
  INVALID_INPUT: [400, 'Dữ liệu không hợp lệ'],
  UNAUTHENTICATED: [401, 'Vui lòng đăng nhập'],
  SESSION_EXPIRED: [401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'],
  INVALID_CREDENTIALS: [401, 'Sai tên đăng nhập hoặc mật khẩu'],
  CROSS_SITE: [403, 'Yêu cầu bị từ chối'],
  NOT_FOUND: [404, 'Không tìm thấy'],
  TOO_MANY_ATTEMPTS: [429, 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau.'],
  INTERNAL: [500, 'Lỗi máy chủ. Vui lòng thử lại.'],
} as const

export function fail(res: Response, code: keyof typeof errors) {
  const [status, message] = errors[code]
  res.status(status).json({ error: { code, message } })
}

function derive(password: string, salt: Buffer, N: number, r: number, p: number) {
  return new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 32, { N, r, p, maxmem: 64 * 1024 ** 2 },
      (error, key) => error ? reject(error) : resolve(key))
  })
}

export async function hashPassword(password: string) {
  const salt = crypto.randomBytes(16)
  const key = await derive(password, salt, 32768, 8, 3)
  return ['scrypt', 32768, 8, 3, salt.toString('base64'), key.toString('base64')].join('$')
}

const dummy = ['scrypt', 32768, 8, 3, crypto.randomBytes(16).toString('base64'),
  crypto.randomBytes(32).toString('base64')].join('$')

async function matches(password: string, hash: string) {
  const [, N, r, p, salt, expected] = hash.split('$')
  const key = await derive(password, Buffer.from(salt, 'base64'), Number(N), Number(r), Number(p))
  return crypto.timingSafeEqual(key, Buffer.from(expected, 'base64'))
}

const digest = (token: string) => crypto.createHash('sha256').update(token).digest('hex')
const readToken = (req: Request) => req.headers.cookie?.match(/(?:^|;\s*)fm_session=([^;]*)/)?.[1]
const cookieOptions = () => ({
  httpOnly: true, sameSite: 'lax' as const, path: '/', secure: process.env.NODE_ENV !== 'development',
})

function required(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && [...value].length <= 200
}

export function auth(db: Database) {
  // shortcut: the limiter covers one process and resets on restart.
  const attempts = new Map<string, { count: number, until: number }>()

  async function login(req: Request, res: Response) {
    const { username, password } = req.body ?? {}
    if (!required(username) || !username.trim() || !required(password)) return fail(res, 'INVALID_INPUT')
    const name = username.trim().toLowerCase()
    const now = Date.now()
    for (const [key, entry] of attempts) {
      if (entry.until <= now) attempts.delete(key)
    }
    const entry = attempts.get(name) ?? { count: 0, until: now + 900000 }
    if (entry.count >= 5) {
      res.set('Retry-After', String(Math.ceil((entry.until - now) / 1000)))
      return fail(res, 'TOO_MANY_ATTEMPTS')
    }
    entry.count++
    attempts.set(name, entry)
    try {
      const { rows: [user] } = await db.query(
        'SELECT id, username, password_hash FROM users WHERE username = $1',
        [validUsername.test(name) ? name : null])
      const valid = await matches(password, user ? String(user.password_hash) : dummy)
      if (!user || !valid) return fail(res, 'INVALID_CREDENTIALS')

      const token = crypto.randomBytes(32).toString('base64url')
      // Recheck the hash in case the password changed during scrypt.
      const { rows } = await db.query(`
        WITH expired AS (DELETE FROM sessions WHERE expires_at <= now())
        INSERT INTO sessions(token_hash, user_id, expires_at)
        SELECT $1, id, now() + interval '7 days' FROM users
        WHERE id = $2 AND password_hash = $3 RETURNING user_id`,
        [digest(token), user.id, user.password_hash])
      if (!rows.length) return fail(res, 'INVALID_CREDENTIALS')
      if (attempts.get(name) === entry) attempts.delete(name)
      res.cookie('fm_session', token, { ...cookieOptions(), maxAge: 30 * 86400000 })
      res.json({ user: { id: user.id, username: user.username } })
    } catch (error) {
      entry.count--
      throw error
    }
  }

  async function logout(req: Request, res: Response) {
    const token = readToken(req)
    if (token) await db.query('DELETE FROM sessions WHERE token_hash = $1', [digest(token)])
    res.clearCookie('fm_session', cookieOptions())
    res.status(204).end()
  }

  async function session(req: Request, res: Response, next: NextFunction) {
    const token = readToken(req)
    if (token === undefined) return fail(res, 'UNAUTHENTICATED')
    const { rows: [user] } = await db.query(`
      SELECT u.id, u.username FROM users u JOIN sessions s ON s.user_id = u.id
      WHERE s.token_hash = $1 AND s.expires_at > now()`, [digest(token)])
    if (!user) return fail(res, 'SESSION_EXPIRED')
    res.locals.user = user
    next()
  }

  return { login, logout, session }
}
