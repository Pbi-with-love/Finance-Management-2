import type {
  AllocationState,
  PriceSource,
  SeafoodCategory,
  SettlementState,
  StatementStatus,
  StatementType,
} from '../mock/types.ts'

function groupThousands(intStr: string): string {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

export function formatVnd(n: number): string {
  const rounded = Math.round(n)
  if (rounded === 0) return '0 ₫'
  const sign = rounded < 0 ? '-' : ''
  const absStr = String(Math.abs(rounded))
  return `${sign}${groupThousands(absStr)} ₫`
}

export function formatDecimal(n: number): string {
  const milli = Math.round(n * 1000)
  if (milli === 0) return '0'
  const sign = milli < 0 ? '-' : ''
  const abs = Math.abs(milli)
  const intPart = Math.floor(abs / 1000)
  const fracPart = abs % 1000
  const intStr = groupThousands(String(intPart))
  if (fracPart === 0) return `${sign}${intStr}`
  const fracStr = String(fracPart).padStart(3, '0').replace(/0+$/, '')
  return `${sign}${intStr},${fracStr}`
}

export function formatQuantity(kg: number): string {
  return `${formatDecimal(kg)} kg`
}

export function formatPriceThousands(vnd: number): string {
  const rounded = Math.round(vnd)
  if (rounded === 0) return '0'
  const sign = rounded < 0 ? '-' : ''
  const abs = Math.abs(rounded)
  const intPart = Math.floor(abs / 1000)
  const fracPart = abs % 1000
  if (fracPart === 0) return `${sign}${intPart}`
  const fracStr = String(fracPart).padStart(3, '0').replace(/0+$/, '')
  return `${sign}${intPart},${fracStr}`
}

export function parseDecimal(text: string, maxFraction = 3): number | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  const match = /^(\d+)(?:[.,](\d+))?$/.exec(trimmed)
  if (!match) return null
  const intPart = match[1]
  const fracPart = match[2]
  if (fracPart !== undefined && fracPart.length > maxFraction) return null
  const normalized = fracPart !== undefined ? `${intPart}.${fracPart}` : intPart
  const num = Number(normalized)
  return Number.isFinite(num) ? num : null
}

export function parsePriceThousands(text: string): number | null {
  const parsed = parseDecimal(text, 3)
  if (parsed === null) return null
  return Math.round(parsed * 1000)
}

export function formatDate(dateStr: string): string {
  const parts = dateStr.split('-')
  if (parts.length !== 3) return dateStr
  const [year, month, day] = parts
  return `${day}/${month}/${year}`
}

const WEEKDAYS_VI = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
] as const

export function formatDateLong(dateStr: string): string {
  const parts = dateStr.split('-')
  if (parts.length !== 3) return dateStr
  const year = Number(parts[0])
  const month = Number(parts[1])
  const day = Number(parts[2])
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return dateStr
  }
  const utcDate = new Date(Date.UTC(year, month - 1, day))
  const weekday = WEEKDAYS_VI[utcDate.getUTCDay()]
  return `${weekday}, ${formatDate(dateStr)}`
}

export function todayBusinessDate(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const parts = formatter.formatToParts(now)
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970'
  const month = parts.find((p) => p.type === 'month')?.value ?? '01'
  const day = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${year}-${month}-${day}`
}

export function addDays(dateStr: string, n: number): string {
  const [yearStr, monthStr, dayStr] = dateStr.split('-')
  const utc = Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr) + n)
  return new Date(utc).toISOString().slice(0, 10)
}

export const labels: {
  category: Record<SeafoodCategory, string>
  statementStatus: Record<StatementStatus, string>
  statementType: Record<StatementType, string>
  allocation: Record<AllocationState, string>
  settlement: Record<SettlementState, string>
  priceSource: Record<PriceSource, string>
  manualDeadRecord: string
} = {
  category: {
    CRAB: 'Cua',
    SHRIMP: 'Tôm',
    OTHER: 'Khác',
  },
  statementStatus: {
    CLOSED: 'Đã chốt',
    SETTLED: 'Đã thanh toán',
    CANCELLED: 'Đã hủy',
  },
  statementType: {
    CUSTOMER: 'Khách hàng',
    SUPPLIER: 'Xưởng',
  },
  allocation: {
    NONE: 'Không có hàng chết',
    UNRECORDED: 'Chưa phân bổ',
    PARTIAL: 'Phân bổ một phần',
    FULL: 'Đã phân bổ đủ',
  },
  settlement: {
    OPEN: 'Chưa chốt',
    CLOSED: 'Đã chốt',
    SETTLED: 'Đã thanh toán',
  },
  priceSource: {
    CUSTOMER: 'Giá riêng khách',
    GENERAL: 'Giá chung',
    MANUAL: 'Nhập tay',
  },
  manualDeadRecord: 'Thủ công (không liên kết)',
}
