import type { Response } from 'express'
import { z } from 'zod'

export const id = z.guid().toLowerCase()
export const date = z.iso.date().refine(value => value >= '2000-01-01')

export function dbNumber(value: unknown) {
  const number = Number(value)
  if (!Number.isFinite(number) || Math.abs(number) > Number.MAX_SAFE_INTEGER) {
    throw new RangeError('Invalid database number')
  }
  return number
}

export const constraints = new Map<string, keyof typeof errors>([
  ['customers_name_key', 'NAME_TAKEN'],
  ['suppliers_name_key', 'NAME_TAKEN'],
  ['seafood_name_key', 'NAME_TAKEN'],
  ['customers_default_supplier_id_fkey', 'INVALID_INPUT'],
  ['daily_prices_seafood_id_fkey', 'INVALID_INPUT'],
  ['daily_prices_customer_id_fkey', 'INVALID_INPUT'],
])

const errors = {
  NAME_TAKEN: [409, 'Tên đã tồn tại'],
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
