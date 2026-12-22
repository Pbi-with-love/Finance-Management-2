import type { Response } from 'express'
import type { PoolClient } from 'pg'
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
  ['statements_no_overlap', 'PERIOD_OVERLAP'],
  ['sales_customer_id_fkey', 'INVALID_INPUT'],
  ['sale_items_supplier_id_fkey', 'INVALID_INPUT'],
  ['sale_items_seafood_id_fkey', 'INVALID_INPUT'],
  ['customers_name_key', 'NAME_TAKEN'],
  ['suppliers_name_key', 'NAME_TAKEN'],
  ['seafood_name_key', 'NAME_TAKEN'],
  ['customers_default_supplier_id_fkey', 'INVALID_INPUT'],
  ['daily_prices_seafood_id_fkey', 'INVALID_INPUT'],
  ['daily_prices_customer_id_fkey', 'INVALID_INPUT'],
])

const errors = {
  PERIOD_OVERLAP: [409, 'Kỳ bảng kê trùng với bảng kê khác của đối tác này'],
  STATEMENT_EMPTY: [409, 'Không có giao dịch chưa chốt trong khoảng thời gian đã chọn'],
  DEAD_PRICE_MISSING: [409, 'Chưa nhập đủ giá cua chết'],
  STATEMENT_CHANGED: [409, 'Phiếu bán trong kỳ đã thay đổi. Vui lòng tải lại và kiểm tra trước khi chốt.'],
  STATEMENT_NOT_CLOSED: [409, 'Chỉ có thể thanh toán bảng kê đang ở trạng thái Đã chốt'],
  SALE_LOCKED: [409, 'Không thể sửa phiếu đã chốt bảng kê'],
  SALE_CHANGED: [409, 'Phiếu đã được người khác sửa. Vui lòng tải lại.'],
  PERIOD_CLOSED: [409, 'Kỳ đã chốt'],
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

type ErrorCode = keyof typeof errors

export function fail(res: Response, code: ErrorCode, message: string = errors[code][1]) {
  res.status(errors[code][0]).json({ error: { code, message } })
}

export class Refusal extends Error {
  readonly code: ErrorCode

  constructor(code: ErrorCode, message?: string) {
    super(message ?? errors[code][1])
    this.code = code
  }
}

export async function lockSalesAndStatements(client: PoolClient) {
  await client.query('SELECT pg_advisory_xact_lock($1)', [12002])
}

export async function lockPrices(client: PoolClient) {
  await client.query('SELECT pg_advisory_xact_lock($1)', [12003])
}

export function displayCode(prefix: 'PK' | 'BK', number: string) {
  return prefix + number.padStart(4, '0')
}
