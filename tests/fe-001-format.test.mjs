import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formatVnd,
  formatDecimal,
  formatQuantity,
  formatPriceThousands,
  parseDecimal,
  parsePriceThousands,
  formatDate,
  formatDateLong,
  todayBusinessDate,
  addDays,
  labels,
} from '../frontend/src/lib/format.ts'

test('formatVnd formats integer VND with Vietnamese grouping and regular space', () => {
  assert.equal(formatVnd(175000), '175.000 ₫')
  assert.equal(formatVnd(3605000), '3.605.000 ₫')
  assert.equal(formatVnd(125450000), '125.450.000 ₫')
  assert.equal(formatVnd(0), '0 ₫')
  assert.equal(formatVnd(-175000), '-175.000 ₫')
  assert.ok(!formatVnd(175000).includes('\u00A0'), 'must use regular space before ₫')
})

test('formatDecimal and formatQuantity format numbers with Vietnamese grouping and up to 3 decimals', () => {
  assert.equal(formatDecimal(21.6), '21,6')
  assert.equal(formatDecimal(0.325), '0,325')
  assert.equal(formatDecimal(1.25), '1,25')
  assert.equal(formatDecimal(1234.5), '1.234,5')
  assert.equal(formatDecimal(10), '10')
  assert.equal(formatDecimal(0), '0')

  assert.equal(formatQuantity(21.6), '21,6 kg')
  assert.equal(formatQuantity(0.325), '0,325 kg')
  assert.equal(formatQuantity(1.25), '1,25 kg')
  assert.equal(formatQuantity(1234.5), '1.234,5 kg')
})

test('formatPriceThousands converts integer VND to thousands string', () => {
  assert.equal(formatPriceThousands(175500), '175,5')
  assert.equal(formatPriceThousands(175000), '175')
  assert.equal(formatPriceThousands(430000), '430')
  assert.equal(formatPriceThousands(0), '0')
})

test('parseDecimal accepts comma or dot, trims, and rejects invalid inputs', () => {
  assert.equal(parseDecimal('0,325'), 0.325)
  assert.equal(parseDecimal('0.325'), 0.325)
  assert.equal(parseDecimal('1.250'), 1.25)
  assert.equal(parseDecimal(' 21,6 '), 21.6)
  assert.equal(parseDecimal('0'), 0)
  assert.equal(parseDecimal('1,2345'), null)
  assert.equal(parseDecimal(''), null)
  assert.equal(parseDecimal('   '), null)
  assert.equal(parseDecimal('abc'), null)
  assert.equal(parseDecimal('-1'), null)
  assert.equal(parseDecimal('1,2,3'), null)
})

test('parsePriceThousands parses thousands of VND into integer VND', () => {
  assert.equal(parsePriceThousands('175'), 175000)
  assert.equal(parsePriceThousands('175,5'), 175500)
  assert.equal(parsePriceThousands('175.5'), 175500)
  assert.equal(parsePriceThousands('430'), 430000)
  assert.equal(parsePriceThousands(''), null)
  assert.equal(parsePriceThousands('abc'), null)
  assert.equal(parsePriceThousands('-1'), null)
})

test('formatDate, formatDateLong, todayBusinessDate, and addDays', () => {
  assert.equal(formatDate('2026-12-13'), '13/12/2026')
  assert.equal(formatDate('2026-01-05'), '05/01/2026')
  assert.equal(formatDateLong('2026-12-12'), 'Thứ Bảy, 12/12/2026')
  assert.equal(formatDateLong('2026-12-13'), 'Chủ Nhật, 13/12/2026')

  assert.equal(todayBusinessDate(new Date('2026-12-13T18:30:00Z')), '2026-12-14')
  assert.equal(todayBusinessDate(new Date('2026-12-13T16:59:59Z')), '2026-12-13')

  assert.equal(addDays('2026-12-13', 1), '2026-12-14')
  assert.equal(addDays('2026-12-01', -1), '2026-11-30')
  assert.equal(addDays('2026-12-13', 0), '2026-12-13')
})

test('labels map all domain enums to expected Vietnamese strings', () => {
  assert.deepEqual(labels.category, {
    CRAB: 'Cua',
    SHRIMP: 'Tôm',
    OTHER: 'Khác',
  })
  assert.deepEqual(labels.statementStatus, {
    CLOSED: 'Đã chốt',
    SETTLED: 'Đã thanh toán',
    CANCELLED: 'Đã hủy',
  })
  assert.deepEqual(labels.statementType, {
    CUSTOMER: 'Khách hàng',
    SUPPLIER: 'Xưởng',
  })
  assert.deepEqual(labels.allocation, {
    NONE: 'Không có hàng chết',
    UNRECORDED: 'Chưa phân bổ',
    PARTIAL: 'Phân bổ một phần',
    FULL: 'Đã phân bổ đủ',
  })
  assert.deepEqual(labels.settlement, {
    OPEN: 'Chưa chốt',
    CLOSED: 'Đã chốt',
    SETTLED: 'Đã thanh toán',
  })
  assert.deepEqual(labels.priceSource, {
    CUSTOMER: 'Giá riêng khách',
    GENERAL: 'Giá chung',
    MANUAL: 'Nhập tay',
  })
  assert.equal(labels.manualDeadRecord, 'Thủ công (không liên kết)')
})
