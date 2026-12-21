import test from 'node:test'
import assert from 'node:assert/strict'
import { createSeedDb, normalizeCustomer } from '../frontend/src/mock/data.ts'
import {
  activeDefaultSupplierId,
  applyDefaultSupplier,
} from '../frontend/src/pages/sales/defaultSupplier.ts'

// --- activeDefaultSupplierId ---

test('activeDefaultSupplierId returns active default supplier id and null for inactive, unknown, missing, null, or no customer', () => {
  const suppliers = [
    { id: 'XU001', name: 'Xưởng Cà Mau', isActive: true },
    { id: 'XU004', name: 'Xưởng Cần Giờ', isActive: false },
  ]
  const customers = [
    { id: 'KH001', defaultSupplierId: 'XU001' },
    { id: 'KH004', defaultSupplierId: 'XU004' },
    { id: 'KH009', defaultSupplierId: 'XU999' },
    { id: 'KH010' },
    { id: 'KH011', defaultSupplierId: null },
  ]

  // Active supplier
  assert.equal(activeDefaultSupplierId('KH001', customers, suppliers), 'XU001')

  // Inactive supplier counts as no default
  assert.equal(activeDefaultSupplierId('KH004', customers, suppliers), null)

  // Unknown supplier counts as no default
  assert.equal(activeDefaultSupplierId('KH009', customers, suppliers), null)

  // Missing defaultSupplierId field
  assert.equal(activeDefaultSupplierId('KH010', customers, suppliers), null)

  // Explicit null default
  assert.equal(activeDefaultSupplierId('KH011', customers, suppliers), null)

  // No customer selected or unknown customer id
  assert.equal(activeDefaultSupplierId(null, customers, suppliers), null)
  assert.equal(activeDefaultSupplierId(undefined, customers, suppliers), null)
  assert.equal(activeDefaultSupplierId('KH999', customers, suppliers), null)
})

// --- applyDefaultSupplier ---

test('applyDefaultSupplier fills empty lines and keeps hand-set lines including one equal to old default', () => {
  const input = [
    {
      key: 'row-1',
      selected: false,
      seafoodId: 'HS001',
      supplierId: null,
      soldQuantity: 5,
      deadQuantity: 0.5,
      unitPrice: 420000,
      suggestedPrice: 420000,
      priceSource: 'GENERAL',
    },
    {
      key: 'row-2',
      selected: true,
      seafoodId: 'HS002',
      supplierId: 'XU001',
      supplierAuto: false,
      soldQuantity: 10,
      deadQuantity: 0,
      unitPrice: 340000,
      suggestedPrice: 340000,
      priceSource: 'MANUAL',
    },
    {
      key: 'row-3',
      selected: false,
      seafoodId: 'HS003',
      supplierId: 'XU003',
      soldQuantity: 8,
      deadQuantity: 1,
      unitPrice: 280000,
      suggestedPrice: null,
      priceSource: 'MANUAL',
    },
  ]
  const snapshot = structuredClone(input)

  const stepA = applyDefaultSupplier(input, 'XU001')

  // Input is not mutated
  assert.deepEqual(input, snapshot)
  assert.notEqual(stepA, input)

  // Order and other fields preserved
  assert.deepEqual(
    stepA.map((r) => r.key),
    ['row-1', 'row-2', 'row-3'],
  )
  assert.equal(stepA[0].seafoodId, 'HS001')
  assert.equal(stepA[0].soldQuantity, 5)
  assert.equal(stepA[0].deadQuantity, 0.5)
  assert.equal(stepA[0].unitPrice, 420000)
  assert.equal(stepA[0].suggestedPrice, 420000)
  assert.equal(stepA[0].priceSource, 'GENERAL')

  // Row 1 was empty -> filled with XU001 and marked auto
  assert.equal(stepA[0].supplierId, 'XU001')
  assert.equal(stepA[0].supplierAuto, true)

  // Row 2 was hand-set to XU001 (same as old default) -> stays hand-set
  assert.equal(stepA[1].supplierId, 'XU001')
  assert.equal(stepA[1].supplierAuto, false)

  // Row 3 was hand-set to XU003 -> unchanged
  assert.equal(stepA[2].supplierId, 'XU003')
  assert.equal(Boolean(stepA[2].supplierAuto), false)

  // Change customer default from A (XU001) -> B (XU002):
  // Row 1 follows B; Row 2 (hand-set equal to old default A) stays XU001; Row 3 stays XU003
  const stepB = applyDefaultSupplier(stepA, 'XU002')
  assert.equal(stepB[0].supplierId, 'XU002')
  assert.equal(stepB[0].supplierAuto, true)
  assert.equal(stepB[1].supplierId, 'XU001')
  assert.equal(stepB[1].supplierAuto, false)
  assert.equal(stepB[2].supplierId, 'XU003')
  assert.equal(Boolean(stepB[2].supplierAuto), false)
})

test('applyDefaultSupplier transitions auto lines through A -> B -> none -> C while preserving order and non-mutation', () => {
  const initial = [
    { key: 'a', supplierId: null, soldQuantity: 2 },
    { key: 'b', supplierId: 'XU009', supplierAuto: false, soldQuantity: 4 },
  ]
  const snapshot = structuredClone(initial)

  // -> A
  const atA = applyDefaultSupplier(initial, 'XU001')
  assert.deepEqual(initial, snapshot)
  assert.equal(atA[0].supplierId, 'XU001')
  assert.equal(atA[0].supplierAuto, true)
  assert.equal(atA[1].supplierId, 'XU009')

  // A -> B
  const atB = applyDefaultSupplier(atA, 'XU002')
  assert.equal(atB[0].supplierId, 'XU002')
  assert.equal(atB[0].supplierAuto, true)
  assert.equal(atB[1].supplierId, 'XU009')

  // B -> none (null)
  const atNone = applyDefaultSupplier(atB, null)
  assert.equal(atNone[0].supplierId, null)
  assert.equal(atNone[0].supplierAuto, false)
  assert.equal(atNone[1].supplierId, 'XU009')

  // none -> C (now empty again, so gets C and supplierAuto: true)
  const atC = applyDefaultSupplier(atNone, 'XU003')
  assert.equal(atC[0].supplierId, 'XU003')
  assert.equal(atC[0].supplierAuto, true)
  assert.equal(atC[1].supplierId, 'XU009')
  assert.deepEqual(
    atC.map((r) => [r.key, r.soldQuantity]),
    [
      ['a', 2],
      ['b', 4],
    ],
  )
})

// --- normalizeCustomer ---

test('normalizeCustomer turns missing defaultSupplierId into null and keeps existing value', () => {
  const legacy = {
    id: 'KH099',
    name: 'Khách cũ',
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
  const normalizedLegacy = normalizeCustomer(legacy)
  assert.equal(normalizedLegacy.defaultSupplierId, null)
  assert.equal(normalizedLegacy.id, 'KH099')
  assert.equal(normalizedLegacy.name, 'Khách cũ')
  assert.equal('defaultSupplierId' in legacy, false)

  const withUndefined = {
    ...legacy,
    defaultSupplierId: undefined,
  }
  assert.equal(normalizeCustomer(withUndefined).defaultSupplierId, null)

  const withDefault = {
    ...legacy,
    defaultSupplierId: 'XU002',
  }
  assert.equal(normalizeCustomer(withDefault).defaultSupplierId, 'XU002')

  const withNull = {
    ...legacy,
    defaultSupplierId: null,
  }
  assert.equal(normalizeCustomer(withNull).defaultSupplierId, null)
})

// --- Seed data ---

test('createSeedDb sets expected defaultSupplierId on customers', () => {
  const db = createSeedDb('2026-12-22')
  const byId = new Map(db.customers.map((c) => [c.id, c]))
  const supplierById = new Map(db.suppliers.map((s) => [s.id, s]))

  assert.equal(byId.get('KH001')?.defaultSupplierId, 'XU001')
  assert.equal(byId.get('KH002')?.defaultSupplierId, 'XU002')
  assert.equal(byId.get('KH004')?.defaultSupplierId, 'XU004')
  assert.equal(supplierById.get('XU004')?.isActive, false)
  assert.equal(byId.get('KH005')?.defaultSupplierId, 'XU003')

  for (const c of db.customers) {
    if (!['KH001', 'KH002', 'KH004', 'KH005'].includes(c.id)) {
      assert.equal(
        c.defaultSupplierId,
        null,
        `Expected ${c.id} to have defaultSupplierId === null`,
      )
    }
  }
})
