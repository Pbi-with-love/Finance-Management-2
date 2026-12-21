import test from 'node:test'
import assert from 'node:assert/strict'
import {
  groupSaleItems,
  ledgerKeyAction,
  priceCaption,
} from '../frontend/src/pages/sales/saleLedger.ts'

const baseKey = (overrides = {}) => ({
  key: 'Enter',
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  isComposing: false,
  ...overrides,
})

// --- groupSaleItems ---

test('groupSaleItems groups by first-seen supplier order and preserves item indexes', () => {
  const items = [
    { key: 'k0', supplierId: 'sup-a' },
    { key: 'k1', supplierId: 'sup-b' },
    { key: 'k2', supplierId: 'sup-a' },
    { key: 'k3', supplierId: null },
    { key: 'k4', supplierId: null },
  ]

  const groups = groupSaleItems(items)
  assert.equal(groups.length, 3)

  assert.equal(groups[0].supplierId, 'sup-a')
  assert.deepEqual(
    groups[0].rows.map((r) => r.index),
    [0, 2],
  )
  assert.deepEqual(
    groups[0].rows.map((r) => r.item.key),
    ['k0', 'k2'],
  )

  assert.equal(groups[1].supplierId, 'sup-b')
  assert.deepEqual(
    groups[1].rows.map((r) => r.index),
    [1],
  )
  assert.deepEqual(
    groups[1].rows.map((r) => r.item.key),
    ['k1'],
  )

  assert.equal(groups[2].supplierId, null)
  assert.deepEqual(
    groups[2].rows.map((r) => r.index),
    [3, 4],
  )
  assert.deepEqual(
    groups[2].rows.map((r) => r.item.key),
    ['k3', 'k4'],
  )
})

test('groupSaleItems returns empty array for empty input', () => {
  assert.deepEqual(groupSaleItems([]), [])
})

test('groupSaleItems merges blocks when supplier B is changed to supplier A', () => {
  const items = [
    { key: 'k0', supplierId: 'sup-a' },
    { key: 'k1', supplierId: 'sup-a' },
    { key: 'k2', supplierId: 'sup-a' },
  ]

  const groups = groupSaleItems(items)
  assert.equal(groups.length, 1)
  assert.equal(groups[0].supplierId, 'sup-a')
  assert.deepEqual(
    groups[0].rows.map((r) => r.index),
    [0, 1, 2],
  )
})

// --- ledgerKeyAction ---

test('ledgerKeyAction moves up and down within middle rows', () => {
  for (const col of ['seafood', 'sold', 'dead', 'price']) {
    assert.deepEqual(
      ledgerKeyAction(baseKey({ key: 'ArrowUp' }), { col, row: 1, rowCount: 3 }),
      { type: 'move', row: 0 },
    )
    assert.deepEqual(
      ledgerKeyAction(baseKey({ key: 'ArrowDown' }), { col, row: 1, rowCount: 3 }),
      { type: 'move', row: 2 },
    )
  }
})

test('ledgerKeyAction stays on ArrowDown at the last row and delegates ArrowUp at the first row', () => {
  for (const col of ['seafood', 'sold', 'dead', 'price']) {
    assert.deepEqual(
      ledgerKeyAction(baseKey({ key: 'ArrowDown' }), { col, row: 2, rowCount: 3 }),
      { type: 'stay' },
    )
    assert.equal(
      ledgerKeyAction(baseKey({ key: 'ArrowUp' }), { col, row: 0, rowCount: 3 }),
      null,
    )
  }
})

test('ledgerKeyAction adds a line only on Enter at the last row price cell', () => {
  assert.deepEqual(
    ledgerKeyAction(baseKey({ key: 'Enter' }), {
      col: 'price',
      row: 2,
      rowCount: 3,
    }),
    { type: 'add' },
  )

  // Enter on another row's price delegates to onEntryKeyDown
  assert.equal(
    ledgerKeyAction(baseKey({ key: 'Enter' }), {
      col: 'price',
      row: 1,
      rowCount: 3,
    }),
    null,
  )

  // Enter on the last row's sold (or seafood / dead) delegates to onEntryKeyDown
  for (const col of ['seafood', 'sold', 'dead']) {
    assert.equal(
      ledgerKeyAction(baseKey({ key: 'Enter' }), {
        col,
        row: 2,
        rowCount: 3,
      }),
      null,
    )
  }
})

test('ledgerKeyAction delegates Ctrl/Cmd+Enter, Shift/Alt modifiers, and IME composition', () => {
  // Ctrl+Enter and Cmd+Enter delegate to onEntryKeyDown (which saves)
  assert.equal(
    ledgerKeyAction(baseKey({ key: 'Enter', ctrlKey: true }), {
      col: 'price',
      row: 2,
      rowCount: 3,
    }),
    null,
  )
  assert.equal(
    ledgerKeyAction(baseKey({ key: 'Enter', metaKey: true }), {
      col: 'price',
      row: 2,
      rowCount: 3,
    }),
    null,
  )

  // Shift and Alt combinations delegate
  for (const mod of [{ shiftKey: true }, { altKey: true }]) {
    assert.equal(
      ledgerKeyAction(baseKey({ key: 'Enter', ...mod }), {
        col: 'price',
        row: 2,
        rowCount: 3,
      }),
      null,
    )
    assert.equal(
      ledgerKeyAction(baseKey({ key: 'ArrowDown', ...mod }), {
        col: 'sold',
        row: 1,
        rowCount: 3,
      }),
      null,
    )
    assert.equal(
      ledgerKeyAction(baseKey({ key: 'ArrowUp', ...mod }), {
        col: 'sold',
        row: 1,
        rowCount: 3,
      }),
      null,
    )
  }

  // IME composition delegates
  for (const key of ['Enter', 'ArrowDown', 'ArrowUp']) {
    assert.equal(
      ledgerKeyAction(baseKey({ key, isComposing: true }), {
        col: 'price',
        row: 2,
        rowCount: 3,
      }),
      null,
    )
  }
})

// --- priceCaption ---

test('priceCaption returns caption only for customer price or manual price differing from daily price', () => {
  // Customer price
  assert.equal(
    priceCaption({
      priceSource: 'CUSTOMER',
      suggestedPrice: 450000,
      unitPrice: 450000,
    }),
    'Giá riêng',
  )

  // General daily price -> no caption
  assert.equal(
    priceCaption({
      priceSource: 'GENERAL',
      suggestedPrice: 420000,
      unitPrice: 420000,
    }),
    null,
  )

  // Manual price different from daily price
  assert.equal(
    priceCaption({
      priceSource: 'MANUAL',
      suggestedPrice: 420000,
      unitPrice: 400000,
    }),
    'Giá ngày: 420',
  )
  assert.equal(
    priceCaption({
      priceSource: 'MANUAL',
      suggestedPrice: 425500,
      unitPrice: 400000,
    }),
    'Giá ngày: 425,5',
  )

  // Manual price equal to daily price -> no caption
  assert.equal(
    priceCaption({
      priceSource: 'MANUAL',
      suggestedPrice: 420000,
      unitPrice: 420000,
    }),
    null,
  )

  // Manual price with no daily price -> no caption
  assert.equal(
    priceCaption({
      priceSource: 'MANUAL',
      suggestedPrice: null,
      unitPrice: 400000,
    }),
    null,
  )

  // No price source -> no caption
  assert.equal(
    priceCaption({
      priceSource: null,
      suggestedPrice: null,
      unitPrice: null,
    }),
    null,
  )
})
