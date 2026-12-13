import test from 'node:test'
import assert from 'node:assert/strict'
import {
  netQuantity,
  lineAmount,
  findDailyPrice,
  previousDailyPrice,
  allocatedQuantity,
  allocationState,
  activeStatementFor,
  saleSettlementState,
  deadSettlementState,
  buildStatementLines,
} from '../frontend/src/lib/calc.ts'

test('netQuantity avoids floating-point drift', () => {
  assert.equal(netQuantity(0.3, 0.1), 0.2)
  assert.equal(netQuantity(21.6, 1.25), 20.35)
  assert.equal(netQuantity(5, 5), 0)
})

test('lineAmount uses integer-gram ROUND_HALF_UP arithmetic', () => {
  assert.equal(lineAmount(21.6, 175000), 3780000)
  assert.equal(lineAmount(0.325, 175500), 57038)
  assert.equal(lineAmount(0.001, 500), 1)
  assert.equal(lineAmount(netQuantity(0.3, 0.1), 175000), 35000)
  assert.equal(lineAmount(0, 200000), 0)
})

test('findDailyPrice prioritizes customer price over general price on exact date only', () => {
  const prices = [
    { seafoodId: 'HS001', customerId: null, priceDate: '2026-12-12', unitPrice: 300000, updatedAt: '2026-12-12T01:00:00Z' },
    { seafoodId: 'HS001', customerId: null, priceDate: '2026-12-13', unitPrice: 320000, updatedAt: '2026-12-13T01:00:00Z' },
    { seafoodId: 'HS001', customerId: 'KH001', priceDate: '2026-12-13', unitPrice: 310000, updatedAt: '2026-12-13T02:00:00Z' },
    { seafoodId: 'HS002', customerId: null, priceDate: '2026-12-12', unitPrice: 200000, updatedAt: '2026-12-12T01:00:00Z' },
  ]

  // Customer price beats general price
  assert.deepEqual(
    findDailyPrice(prices, { seafoodId: 'HS001', customerId: 'KH001', date: '2026-12-13' }),
    { unitPrice: 310000, source: 'CUSTOMER' },
  )

  // General fallback for another customer (other customer's price ignored)
  assert.deepEqual(
    findDailyPrice(prices, { seafoodId: 'HS001', customerId: 'KH002', date: '2026-12-13' }),
    { unitPrice: 320000, source: 'GENERAL' },
  )

  // Yesterday-only price returns null (never silently applies yesterday)
  assert.equal(
    findDailyPrice(prices, { seafoodId: 'HS002', customerId: 'KH001', date: '2026-12-13' }),
    null,
  )
})

test('previousDailyPrice finds latest strictly prior price in the same scope', () => {
  const prices = [
    { seafoodId: 'HS001', customerId: null, priceDate: '2026-12-10', unitPrice: 290000, updatedAt: '2026-12-10T01:00:00Z' },
    { seafoodId: 'HS001', customerId: null, priceDate: '2026-12-12', unitPrice: 300000, updatedAt: '2026-12-12T01:00:00Z' },
    { seafoodId: 'HS001', customerId: null, priceDate: '2026-12-13', unitPrice: 320000, updatedAt: '2026-12-13T01:00:00Z' },
    { seafoodId: 'HS001', customerId: 'KH001', priceDate: '2026-12-11', unitPrice: 285000, updatedAt: '2026-12-11T01:00:00Z' },
  ]

  const prevGeneral = previousDailyPrice(prices, { seafoodId: 'HS001', customerId: null, before: '2026-12-13' })
  assert.equal(prevGeneral?.priceDate, '2026-12-12')
  assert.equal(prevGeneral?.unitPrice, 300000)

  const prevCustomer = previousDailyPrice(prices, { seafoodId: 'HS001', customerId: 'KH001', before: '2026-12-13' })
  assert.equal(prevCustomer?.priceDate, '2026-12-11')
  assert.equal(prevCustomer?.unitPrice, 285000)

  assert.equal(
    previousDailyPrice(prices, { seafoodId: 'HS001', customerId: null, before: '2026-12-10' }),
    null,
  )
})

test('allocatedQuantity and allocationState cover all four cases', () => {
  const deadItems = [
    { id: 'CC0001-1', seafoodDeadId: 'CC0001', saleItemId: 'PK0001-1', allocatedQuantity: 0.1, createdAt: '2026-12-13T00:00:00Z' },
    { id: 'CC0002-1', seafoodDeadId: 'CC0002', saleItemId: 'PK0001-1', allocatedQuantity: 0.2, createdAt: '2026-12-13T00:00:00Z' },
  ]
  assert.equal(allocatedQuantity('PK0001-1', deadItems), 0.3)
  assert.equal(allocatedQuantity('PK0001-2', deadItems), 0)

  assert.equal(allocationState(0, 0), 'NONE')
  assert.equal(allocationState(5, 0), 'UNRECORDED')
  assert.equal(allocationState(5, 2), 'PARTIAL')
  assert.equal(allocationState(5, 5), 'FULL')
})

test('activeStatementFor, settlement states, and buildStatementLines respect active vs cancelled statements', () => {
  const db = {
    customers: [
      { id: 'KH001', name: 'Nhà hàng Biển Xanh', isActive: true, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' },
    ],
    suppliers: [
      { id: 'XU001', name: 'Xưởng Cà Mau', isActive: true, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' },
    ],
    seafood: [
      { id: 'HS001', name: 'Cua gạch', category: 'CRAB', isActive: true, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' },
    ],
    dailyPrices: [],
    sales: [
      { id: 'PK0001', customerId: 'KH001', saleDate: '2026-12-10', note: null, createdAt: '2026-12-10T01:00:00Z', updatedAt: '2026-12-10T01:00:00Z' },
      { id: 'PK0002', customerId: 'KH001', saleDate: '2026-12-11', note: null, createdAt: '2026-12-11T01:00:00Z', updatedAt: '2026-12-11T01:00:00Z' },
      { id: 'PK0003', customerId: 'KH001', saleDate: '2026-12-12', note: null, createdAt: '2026-12-12T01:00:00Z', updatedAt: '2026-12-12T01:00:00Z' },
    ],
    saleItems: [
      { id: 'PK0001-1', saleId: 'PK0001', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 10, deadQuantity: 1, unitPrice: 300000, createdAt: '2026-12-10T01:00:00Z', updatedAt: '2026-12-10T01:00:00Z' },
      { id: 'PK0002-1', saleId: 'PK0002', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 5, deadQuantity: 0, unitPrice: 320000, createdAt: '2026-12-11T01:00:00Z', updatedAt: '2026-12-11T01:00:00Z' },
      { id: 'PK0003-1', saleId: 'PK0003', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 4, deadQuantity: 0.5, unitPrice: 310000, createdAt: '2026-12-12T01:00:00Z', updatedAt: '2026-12-12T01:00:00Z' },
    ],
    seafoodDead: [
      { id: 'CC0001', supplierId: 'XU001', seafoodId: 'HS001', recordDate: '2026-12-11', deadQuantity: 2, unitPrice: 200000, note: null, createdAt: '2026-12-11T02:00:00Z', updatedAt: '2026-12-11T02:00:00Z' },
      { id: 'CC0002', supplierId: 'XU001', seafoodId: 'HS001', recordDate: '2026-12-12', deadQuantity: 1.5, unitPrice: 210000, note: null, createdAt: '2026-12-12T02:00:00Z', updatedAt: '2026-12-12T02:00:00Z' },
    ],
    seafoodDeadItems: [],
    statements: [
      { id: 'BK0001', type: 'CUSTOMER', customerId: 'KH001', supplierId: null, partyName: 'Nhà hàng Biển Xanh', startDate: '2026-12-01', endDate: '2026-12-10', totalAmount: 2700000, status: 'SETTLED', closedAt: '2026-12-10T10:00:00Z', settledAt: '2026-12-10T12:00:00Z', createdAt: '2026-12-10T10:00:00Z', updatedAt: '2026-12-10T12:00:00Z' },
      { id: 'BK0002', type: 'CUSTOMER', customerId: 'KH001', supplierId: null, partyName: 'Nhà hàng Biển Xanh', startDate: '2026-12-11', endDate: '2026-12-11', totalAmount: 1600000, status: 'CANCELLED', closedAt: '2026-12-11T10:00:00Z', settledAt: null, createdAt: '2026-12-11T10:00:00Z', updatedAt: '2026-12-11T11:00:00Z' },
      { id: 'BK0003', type: 'SUPPLIER', customerId: null, supplierId: 'XU001', partyName: 'Xưởng Cà Mau', startDate: '2026-12-01', endDate: '2026-12-11', totalAmount: 400000, status: 'CLOSED', closedAt: '2026-12-11T10:00:00Z', settledAt: null, createdAt: '2026-12-11T10:00:00Z', updatedAt: '2026-12-11T10:00:00Z' },
    ],
    statementItems: [
      { id: 'BK0001-1', statementId: 'BK0001', saleItemId: 'PK0001-1', seafoodDeadId: null, transactionDate: '2026-12-10', seafoodName: 'Cua gạch', quantity: 10, deadQuantity: 1, unitPrice: 300000, amount: 2700000, releasedAt: null },
      { id: 'BK0002-1', statementId: 'BK0002', saleItemId: 'PK0002-1', seafoodDeadId: null, transactionDate: '2026-12-11', seafoodName: 'Cua gạch', quantity: 5, deadQuantity: 0, unitPrice: 320000, amount: 1600000, releasedAt: '2026-12-11T11:00:00Z' },
      { id: 'BK0003-1', statementId: 'BK0003', saleItemId: null, seafoodDeadId: 'CC0001', transactionDate: '2026-12-11', seafoodName: 'Cua gạch', quantity: 2, deadQuantity: 0, unitPrice: 200000, amount: 400000, releasedAt: null },
    ],
    backups: [],
  }

  assert.equal(activeStatementFor(db, { saleItemId: 'PK0001-1' })?.id, 'BK0001')
  assert.equal(activeStatementFor(db, { saleItemId: 'PK0002-1' }), null)
  assert.equal(activeStatementFor(db, { seafoodDeadId: 'CC0001' })?.id, 'BK0003')
  assert.equal(activeStatementFor(db, { seafoodDeadId: 'CC0002' }), null)

  assert.equal(saleSettlementState(db, 'PK0001'), 'SETTLED')
  assert.equal(saleSettlementState(db, 'PK0002'), 'OPEN')
  assert.equal(deadSettlementState(db, 'CC0001'), 'CLOSED')
  assert.equal(deadSettlementState(db, 'CC0002'), 'OPEN')

  // CUSTOMER statement lines exclude PK0001-1 (active) and re-include PK0002-1 (released) + PK0003-1 (open)
  const customerPreview = buildStatementLines(db, {
    type: 'CUSTOMER',
    partyId: 'KH001',
    startDate: '2026-12-01',
    endDate: '2026-12-13',
  })
  assert.equal(customerPreview.lines.length, 2)
  assert.equal(customerPreview.lines[0].saleItemId, 'PK0002-1')
  assert.equal(customerPreview.lines[1].saleItemId, 'PK0003-1')
  assert.equal(customerPreview.lines[1].amount, lineAmount(3.5, 310000))
  assert.equal(customerPreview.total, 1600000 + lineAmount(3.5, 310000))

  // SUPPLIER statement lines exclude CC0001 (active) and include CC0002 (open)
  const supplierPreview = buildStatementLines(db, {
    type: 'SUPPLIER',
    partyId: 'XU001',
    startDate: '2026-12-01',
    endDate: '2026-12-13',
  })
  assert.equal(supplierPreview.lines.length, 1)
  assert.equal(supplierPreview.lines[0].seafoodDeadId, 'CC0002')
  assert.equal(supplierPreview.lines[0].deadQuantity, 0)
  assert.equal(supplierPreview.lines[0].amount, lineAmount(1.5, 210000))
  assert.equal(supplierPreview.total, lineAmount(1.5, 210000))
})
