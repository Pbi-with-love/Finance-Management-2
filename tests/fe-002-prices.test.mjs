import test from 'node:test'
import assert from 'node:assert/strict'
import { copyPrices } from '../frontend/src/pages/prices/copyPrices.ts'

function sortKey(row) {
  return `${row.seafoodId}|${row.customerId ?? ''}`
}

function sorted(rows) {
  return [...rows].sort((a, b) => sortKey(a).localeCompare(sortKey(b)))
}

test('copyPrices copies all general and customer source rows into an empty destination date', () => {
  const prices = [
    {
      seafoodId: 'HS001',
      customerId: null,
      priceDate: '2026-12-12',
      unitPrice: 420000,
      updatedAt: '2026-12-12T06:30:00Z',
    },
    {
      seafoodId: 'HS001',
      customerId: 'KH001',
      priceDate: '2026-12-12',
      unitPrice: 410000,
      updatedAt: '2026-12-12T06:45:00Z',
    },
    {
      seafoodId: 'HS002',
      customerId: null,
      priceDate: '2026-12-11',
      unitPrice: 340000,
      updatedAt: '2026-12-11T06:30:00Z',
    },
  ]

  const { result, conflicts } = copyPrices(prices, '2026-12-12', '2026-12-13', false)

  assert.equal(conflicts, 0)
  assert.deepEqual(sorted(result), [
    {
      seafoodId: 'HS001',
      customerId: null,
      priceDate: '2026-12-13',
      unitPrice: 420000,
    },
    {
      seafoodId: 'HS001',
      customerId: 'KH001',
      priceDate: '2026-12-13',
      unitPrice: 410000,
    },
  ])
})

test('copyPrices keeps existing destination prices when overwrite is false and counts conflicts', () => {
  const prices = [
    {
      seafoodId: 'HS001',
      customerId: null,
      priceDate: '2026-12-12',
      unitPrice: 420000,
      updatedAt: '2026-12-12T06:30:00Z',
    },
    {
      seafoodId: 'HS002',
      customerId: null,
      priceDate: '2026-12-12',
      unitPrice: 340000,
      updatedAt: '2026-12-12T06:30:00Z',
    },
    {
      seafoodId: 'HS001',
      customerId: 'KH001',
      priceDate: '2026-12-12',
      unitPrice: 410000,
      updatedAt: '2026-12-12T06:45:00Z',
    },
    {
      seafoodId: 'HS001',
      customerId: null,
      priceDate: '2026-12-13',
      unitPrice: 430000,
      updatedAt: '2026-12-13T06:30:00Z',
    },
    {
      seafoodId: 'HS001',
      customerId: 'KH001',
      priceDate: '2026-12-13',
      unitPrice: 415000,
      updatedAt: '2026-12-13T06:45:00Z',
    },
  ]

  const { result, conflicts } = copyPrices(prices, '2026-12-12', '2026-12-13', false)

  assert.equal(conflicts, 2)
  assert.deepEqual(sorted(result), [
    {
      seafoodId: 'HS001',
      customerId: null,
      priceDate: '2026-12-13',
      unitPrice: 430000,
    },
    {
      seafoodId: 'HS001',
      customerId: 'KH001',
      priceDate: '2026-12-13',
      unitPrice: 415000,
    },
    {
      seafoodId: 'HS002',
      customerId: null,
      priceDate: '2026-12-13',
      unitPrice: 340000,
    },
  ])
})

test('copyPrices replaces existing destination prices when overwrite is true', () => {
  const prices = [
    {
      seafoodId: 'HS001',
      customerId: null,
      priceDate: '2026-12-12',
      unitPrice: 420000,
      updatedAt: '2026-12-12T06:30:00Z',
    },
    {
      seafoodId: 'HS001',
      customerId: null,
      priceDate: '2026-12-13',
      unitPrice: 430000,
      updatedAt: '2026-12-13T06:30:00Z',
    },
  ]

  const { result, conflicts } = copyPrices(prices, '2026-12-12', '2026-12-13', true)

  assert.equal(conflicts, 1)
  assert.deepEqual(result, [
    {
      seafoodId: 'HS001',
      customerId: null,
      priceDate: '2026-12-13',
      unitPrice: 420000,
    },
  ])
})

test('copyPrices keeps destination rows with no source counterpart and does not mutate input', () => {
  const prices = [
    {
      seafoodId: 'HS001',
      customerId: null,
      priceDate: '2026-12-12',
      unitPrice: 420000,
      updatedAt: '2026-12-12T06:30:00Z',
    },
    {
      seafoodId: 'HS003',
      customerId: null,
      priceDate: '2026-12-13',
      unitPrice: 280000,
      updatedAt: '2026-12-13T06:30:00Z',
    },
    {
      seafoodId: 'HS004',
      customerId: 'KH002',
      priceDate: '2026-12-13',
      unitPrice: 300000,
      updatedAt: '2026-12-13T06:45:00Z',
    },
  ]
  const snapshot = structuredClone(prices)

  const { result, conflicts } = copyPrices(prices, '2026-12-12', '2026-12-13', true)

  assert.equal(conflicts, 0)
  assert.deepEqual(sorted(result), [
    {
      seafoodId: 'HS001',
      customerId: null,
      priceDate: '2026-12-13',
      unitPrice: 420000,
    },
    {
      seafoodId: 'HS003',
      customerId: null,
      priceDate: '2026-12-13',
      unitPrice: 280000,
    },
    {
      seafoodId: 'HS004',
      customerId: 'KH002',
      priceDate: '2026-12-13',
      unitPrice: 300000,
    },
  ])
  assert.deepEqual(prices, snapshot)
})
