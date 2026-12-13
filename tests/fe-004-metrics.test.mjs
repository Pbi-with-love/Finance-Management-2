import test from 'node:test'
import assert from 'node:assert/strict'
import { createSeedDb } from '../frontend/src/mock/data.ts'
import { addDays } from '../frontend/src/lib/format.ts'
import { lineAmount, netQuantity } from '../frontend/src/lib/calc.ts'
import {
  netSales,
  dailyNetSales,
  deadCompensation,
  unallocated,
  unallocatedBySupplier,
  totalUnallocated,
  outstandingByCustomer,
  settledTotal,
  customerStats,
  supplierStats,
  missingPrices,
} from '../frontend/src/pages/dashboard/metrics.ts'

const ts = '2026-12-10T08:00:00Z'

function makeFixtureDb() {
  return {
    customers: [
      { id: 'KH001', name: 'Khách A', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'KH002', name: 'Khách B', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'KH003', name: 'Khách C', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    suppliers: [
      { id: 'XU001', name: 'Xưởng 1', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'XU002', name: 'Xưởng 2', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'XU003', name: 'Xưởng 3', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    seafood: [
      { id: 'HS001', name: 'Cua gạch', category: 'CRAB', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'HS002', name: 'Tôm', category: 'SHRIMP', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'HS003', name: 'Ốc hương', category: 'OTHER', isActive: false, createdAt: ts, updatedAt: ts },
    ],
    dailyPrices: [
      { seafoodId: 'HS001', customerId: null, priceDate: '2026-12-13', unitPrice: 400000, updatedAt: ts },
      { seafoodId: 'HS002', customerId: 'KH001', priceDate: '2026-12-13', unitPrice: 250000, updatedAt: ts },
    ],
    sales: [
      // Before range
      { id: 'PK0001', customerId: 'KH001', saleDate: '2026-12-09', note: null, createdAt: ts, updatedAt: ts },
      // Start boundary day (2026-12-10)
      { id: 'PK0002', customerId: 'KH001', saleDate: '2026-12-10', note: null, createdAt: ts, updatedAt: ts },
      // End boundary day (2026-12-12) - note 2026-12-11 has no sales
      { id: 'PK0003', customerId: 'KH002', saleDate: '2026-12-12', note: null, createdAt: ts, updatedAt: ts },
      // After range
      { id: 'PK0004', customerId: 'KH001', saleDate: '2026-12-13', note: null, createdAt: ts, updatedAt: ts },
    ],
    saleItems: [
      // PK0001 (outside 10..12)
      { id: 'PK0001-1', saleId: 'PK0001', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 10, deadQuantity: 0, unitPrice: 300000, createdAt: ts, updatedAt: ts },
      // PK0002 (start boundary): net = 10 - 1.5 = 8.5 @ 300000 = 2550000; dead = 1.5
      { id: 'PK0002-1', saleId: 'PK0002', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 10, deadQuantity: 1.5, unitPrice: 300000, createdAt: ts, updatedAt: ts },
      // PK0002-2: dead === sold -> nets 0! Also dead = 0.1 (unallocated test 0.1 + 0.2)
      { id: 'PK0002-2', saleId: 'PK0002', supplierId: 'XU002', seafoodId: 'HS002', soldQuantity: 0.1, deadQuantity: 0.1, unitPrice: 200000, createdAt: ts, updatedAt: ts },
      // PK0003 (end boundary): net = 5 - 0.2 = 4.8 @ 250000 = 1200000; dead = 0.2 (for XU002 -> 0.1 + 0.2 = 0.3)
      { id: 'PK0003-1', saleId: 'PK0003', supplierId: 'XU002', seafoodId: 'HS002', soldQuantity: 5, deadQuantity: 0.2, unitPrice: 250000, createdAt: ts, updatedAt: ts },
      // PK0003-2: dead = 0.5, will be fully allocated (XU003 -> total unallocated 0, omitted)
      { id: 'PK0003-2', saleId: 'PK0003', supplierId: 'XU003', seafoodId: 'HS001', soldQuantity: 2, deadQuantity: 0.5, unitPrice: 300000, createdAt: ts, updatedAt: ts },
      // PK0004 (outside 10..12): dead = 0.25, over-allocated to test clamping to 0
      { id: 'PK0004-1', saleId: 'PK0004', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 4, deadQuantity: 0.25, unitPrice: 300000, createdAt: ts, updatedAt: ts },
    ],
    seafoodDead: [
      // Outside range
      { id: 'CC0001', supplierId: 'XU001', seafoodId: 'HS001', recordDate: '2026-12-09', deadQuantity: 0.1, unitPrice: 200000, note: null, createdAt: ts, updatedAt: ts },
      // Start boundary
      { id: 'CC0002', supplierId: 'XU001', seafoodId: 'HS001', recordDate: '2026-12-10', deadQuantity: 0.2, unitPrice: 200000, note: null, createdAt: ts, updatedAt: ts },
      // End boundary
      { id: 'CC0003', supplierId: 'XU003', seafoodId: 'HS001', recordDate: '2026-12-12', deadQuantity: 0.5, unitPrice: 185000, note: null, createdAt: ts, updatedAt: ts },
    ],
    seafoodDeadItems: [
      // Partial allocation on PK0002-1: 1.5 - 1.2 = 0.3 unallocated for XU001
      { id: 'CC0002-1', seafoodDeadId: 'CC0002', saleItemId: 'PK0002-1', allocatedQuantity: 1.2, createdAt: ts },
      // Full allocation on PK0003-2: 0.5 - 0.5 = 0 for XU003
      { id: 'CC0003-1', seafoodDeadId: 'CC0003', saleItemId: 'PK0003-2', allocatedQuantity: 0.5, createdAt: ts },
      // Over-allocation on PK0004-1: 0.25 - 0.4 -> clamps to 0
      { id: 'CC0004-1', seafoodDeadId: 'CC0002', saleItemId: 'PK0004-1', allocatedQuantity: 0.4, createdAt: ts },
    ],
    statements: [
      // CUSTOMER CLOSED -> included in outstanding
      { id: 'BK0001', type: 'CUSTOMER', customerId: 'KH001', supplierId: null, partyName: 'Khách A', startDate: '2026-12-01', endDate: '2026-12-05', totalAmount: 1000000, status: 'CLOSED', closedAt: '2026-12-05T10:00:00Z', settledAt: null, createdAt: ts, updatedAt: ts },
      { id: 'BK0002', type: 'CUSTOMER', customerId: 'KH001', supplierId: null, partyName: 'Khách A', startDate: '2026-12-06', endDate: '2026-12-09', totalAmount: 500000, status: 'CLOSED', closedAt: '2026-12-09T10:00:00Z', settledAt: null, createdAt: ts, updatedAt: ts },
      // CUSTOMER SETTLED in range (boundary 2026-12-10) -> excluded from outstanding, included in settledTotal
      { id: 'BK0003', type: 'CUSTOMER', customerId: 'KH002', supplierId: null, partyName: 'Khách B', startDate: '2026-12-01', endDate: '2026-12-09', totalAmount: 750000, status: 'SETTLED', closedAt: '2026-12-09T10:00:00Z', settledAt: '2026-12-10T09:00:00Z', createdAt: ts, updatedAt: ts },
      // CUSTOMER SETTLED outside range -> excluded from both
      { id: 'BK0004', type: 'CUSTOMER', customerId: 'KH002', supplierId: null, partyName: 'Khách B', startDate: '2026-11-01', endDate: '2026-11-15', totalAmount: 300000, status: 'SETTLED', closedAt: '2026-11-16T10:00:00Z', settledAt: '2026-11-20T09:00:00Z', createdAt: ts, updatedAt: ts },
      // CUSTOMER CANCELLED -> excluded from outstanding
      { id: 'BK0005', type: 'CUSTOMER', customerId: 'KH002', supplierId: null, partyName: 'Khách B', startDate: '2026-12-01', endDate: '2026-12-05', totalAmount: 999000, status: 'CANCELLED', closedAt: '2026-12-05T10:00:00Z', settledAt: null, createdAt: ts, updatedAt: ts },
      // SUPPLIER CLOSED -> excluded from customer outstanding
      { id: 'BK0006', type: 'SUPPLIER', customerId: null, supplierId: 'XU001', partyName: 'Xưởng 1', startDate: '2026-12-01', endDate: '2026-12-09', totalAmount: 400000, status: 'CLOSED', closedAt: '2026-12-09T10:00:00Z', settledAt: null, createdAt: ts, updatedAt: ts },
      // SUPPLIER SETTLED in range -> excluded from customer settledTotal
      { id: 'BK0007', type: 'SUPPLIER', customerId: null, supplierId: 'XU001', partyName: 'Xưởng 1', startDate: '2026-12-01', endDate: '2026-12-09', totalAmount: 250000, status: 'SETTLED', closedAt: '2026-12-09T10:00:00Z', settledAt: '2026-12-12T15:00:00Z', createdAt: ts, updatedAt: ts },
    ],
    statementItems: [],
    backups: [],
  }
}

test('netSales includes boundary days and nets dead === sold to 0', () => {
  const db = makeFixtureDb()
  const range = { from: '2026-12-10', to: '2026-12-12' }
  // PK0002-1: lineAmount(8.5, 300000) = 2550000
  // PK0002-2: dead === sold (0.1 - 0.1 = 0) -> 0
  // PK0003-1: lineAmount(4.8, 250000) = 1200000
  // PK0003-2: lineAmount(1.5, 300000) = 450000
  const expected =
    lineAmount(netQuantity(10, 1.5), 300000) +
    lineAmount(netQuantity(0.1, 0.1), 200000) +
    lineAmount(netQuantity(5, 0.2), 250000) +
    lineAmount(netQuantity(2, 0.5), 300000)

  assert.equal(netSales(db, range), expected)
  assert.equal(netSales(db, range), 4200000)
})

test('dailyNetSales returns one entry per day from..to and fills missing days with 0', () => {
  const db = makeFixtureDb()
  const series = dailyNetSales(db, { from: '2026-12-10', to: '2026-12-12' })

  assert.deepEqual(series, [
    { date: '2026-12-10', amount: 2550000 },
    { date: '2026-12-11', amount: 0 },
    { date: '2026-12-12', amount: 1650000 },
  ])
})

test('deadCompensation sums lineAmount over seafoodDead records within inclusive range', () => {
  const db = makeFixtureDb()
  const range = { from: '2026-12-10', to: '2026-12-12' }
  // CC0002: lineAmount(0.2, 200000) = 40000
  // CC0003: lineAmount(0.5, 185000) = 92500
  assert.equal(deadCompensation(db, range), 132500)
})

test('unallocated clamps over-allocation to 0 and unallocatedBySupplier rounds 0.1 + 0.2 cleanly', () => {
  const db = makeFixtureDb()

  // Over-allocated saleItem PK0004-1 (dead 0.25, allocated 0.4) clamps to 0
  const overAllocatedItem = db.saleItems.find((i) => i.id === 'PK0004-1')
  assert.equal(unallocated(overAllocatedItem, db.seafoodDeadItems), 0)

  // Partial allocation PK0002-1 (dead 1.5, allocated 1.2) -> 0.3
  const partialItem = db.saleItems.find((i) => i.id === 'PK0002-1')
  assert.equal(unallocated(partialItem, db.seafoodDeadItems), 0.3)

  // unallocatedBySupplier: XU001 -> 0.3, XU002 -> 0.1 + 0.2 = 0.3, XU003 -> 0 (omitted)
  const bySupplier = unallocatedBySupplier(db)
  assert.equal(bySupplier.size, 2)
  assert.equal(bySupplier.get('XU001'), 0.3)
  assert.equal(bySupplier.get('XU002'), 0.3)
  assert.equal(bySupplier.has('XU003'), false)

  assert.equal(totalUnallocated(db), 0.6)
})

test('outstandingByCustomer excludes CANCELLED, SETTLED, and SUPPLIER statements; settledTotal filters by settledAt range', () => {
  const db = makeFixtureDb()

  const outstanding = outstandingByCustomer(db)
  assert.equal(outstanding.size, 1)
  assert.equal(outstanding.get('KH001'), 1500000)
  assert.equal(outstanding.has('KH002'), false)

  // Range includes BK0003 (settledAt 2026-12-10), excludes BK0004 (2026-11-20) and BK0007 (SUPPLIER)
  assert.equal(
    settledTotal(db, { from: '2026-12-10', to: '2026-12-12' }),
    750000,
  )
})

test('customerStats and supplierStats compute counts, dates, and 3-decimal quantities', () => {
  const db = makeFixtureDb()

  assert.deepEqual(customerStats(db, 'KH001'), {
    salesCount: 3,
    lastSaleDate: '2026-12-13',
  })
  assert.deepEqual(customerStats(db, 'KH003'), {
    salesCount: 0,
    lastSaleDate: null,
  })

  // XU001: served only KH001 (PK0001-1, PK0002-1, PK0004-1), deadRecorded = 0.1 + 0.2 = 0.3, unallocated = 0.3
  assert.deepEqual(supplierStats(db, 'XU001'), {
    customersServed: 1,
    deadRecorded: 0.3,
    unallocated: 0.3,
  })
  // XU002: served KH001 (PK0002-2) and KH002 (PK0003-1) -> 2 customers, deadRecorded = 0, unallocated = 0.3
  assert.deepEqual(supplierStats(db, 'XU002'), {
    customersServed: 2,
    deadRecorded: 0,
    unallocated: 0.3,
  })
})

test('missingPrices checks active seafood against general price only, and matches seed DB', () => {
  const db = makeFixtureDb()
  // HS001 has general price; HS002 only has customer price -> missing; HS003 is inactive -> excluded
  assert.deepEqual(
    missingPrices(db, '2026-12-13').map((s) => s.id),
    ['HS002'],
  )

  const today = '2026-12-13'
  const seed = createSeedDb(today)
  assert.deepEqual(
    missingPrices(seed, today).map((s) => s.id),
    ['HS006', 'HS007'],
  )

  // Smoke-check seed invariants with other metric helpers
  const sevenDayRange = { from: addDays(today, -6), to: today }
  const series = dailyNetSales(seed, sevenDayRange)
  assert.equal(series.length, 7)
  assert.equal(
    series.reduce((sum, pt) => sum + pt.amount, 0),
    netSales(seed, sevenDayRange),
  )
  assert.ok(totalUnallocated(seed) > 0)
  assert.ok(outstandingByCustomer(seed).size > 0)
})
