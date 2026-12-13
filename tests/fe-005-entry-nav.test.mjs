import test from 'node:test'
import assert from 'node:assert/strict'
import { entryKeyAction } from '../frontend/src/lib/entryNav.ts'

const baseKey = (overrides = {}) => ({
  key: 'Enter',
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  isComposing: false,
  ...overrides,
})

const baseField = (overrides = {}) => ({
  kind: 'text',
  empty: false,
  caretAtStart: false,
  caretAtEnd: false,
  isLast: false,
  ...overrides,
})

test('entryKeyAction returns null when composing or IME active (keyCode 229)', () => {
  for (const kind of ['text', 'textarea', 'picker']) {
    assert.equal(
      entryKeyAction(baseKey({ key: 'Enter', isComposing: true }), baseField({ kind, empty: true })),
      null,
    )
    assert.equal(
      entryKeyAction(
        baseKey({ key: 'Enter', ctrlKey: true, isComposing: true }),
        baseField({ kind, isLast: true }),
      ),
      null,
    )
    assert.equal(
      entryKeyAction(
        baseKey({ key: 'ArrowDown', isComposing: true }),
        baseField({ kind, caretAtEnd: true }),
      ),
      null,
    )
  }
})

test('entryKeyAction returns save on Ctrl+Enter and Meta+Enter for every kind', () => {
  for (const kind of ['text', 'textarea', 'picker']) {
    for (const empty of [true, false]) {
      assert.equal(
        entryKeyAction(baseKey({ key: 'Enter', ctrlKey: true }), baseField({ kind, empty })),
        'save',
      )
      assert.equal(
        entryKeyAction(baseKey({ key: 'Enter', metaKey: true }), baseField({ kind, empty })),
        'save',
      )
    }
  }
})

test('entryKeyAction returns null for Shift and Alt combinations', () => {
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'Enter', shiftKey: true }),
      baseField({ kind: 'textarea', empty: true }),
    ),
    null,
  )
  assert.equal(
    entryKeyAction(baseKey({ key: 'Enter', shiftKey: true }), baseField({ kind: 'text' })),
    null,
  )
  assert.equal(
    entryKeyAction(baseKey({ key: 'ArrowDown', altKey: true }), baseField({ kind: 'text' })),
    null,
  )
  assert.equal(
    entryKeyAction(baseKey({ key: 'ArrowUp', altKey: true }), baseField({ kind: 'picker' })),
    null,
  )
})

test('entryKeyAction handles text fields', () => {
  assert.equal(
    entryKeyAction(baseKey({ key: 'Enter' }), baseField({ kind: 'text', isLast: false })),
    'next',
  )
  assert.equal(
    entryKeyAction(baseKey({ key: 'Enter' }), baseField({ kind: 'text', isLast: true })),
    'save',
  )
  assert.equal(
    entryKeyAction(baseKey({ key: 'ArrowDown' }), baseField({ kind: 'text', isLast: false })),
    'next',
  )
  assert.equal(
    entryKeyAction(baseKey({ key: 'ArrowDown' }), baseField({ kind: 'text', isLast: true })),
    null,
  )
  assert.equal(
    entryKeyAction(baseKey({ key: 'ArrowUp' }), baseField({ kind: 'text' })),
    'prev',
  )
})

test('entryKeyAction handles textarea fields', () => {
  // Non-empty Enter keeps newline
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'Enter' }),
      baseField({ kind: 'textarea', empty: false, isLast: false }),
    ),
    null,
  )
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'Enter' }),
      baseField({ kind: 'textarea', empty: false, isLast: true }),
    ),
    null,
  )

  // Empty Enter acts like text
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'Enter' }),
      baseField({ kind: 'textarea', empty: true, isLast: false }),
    ),
    'next',
  )
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'Enter' }),
      baseField({ kind: 'textarea', empty: true, isLast: true }),
    ),
    'save',
  )

  // ArrowDown: mid-text gives null, at end gives next, at end on last gives null
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'ArrowDown' }),
      baseField({ kind: 'textarea', caretAtEnd: false, isLast: false }),
    ),
    null,
  )
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'ArrowDown' }),
      baseField({ kind: 'textarea', caretAtEnd: true, isLast: false }),
    ),
    'next',
  )
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'ArrowDown' }),
      baseField({ kind: 'textarea', caretAtEnd: true, isLast: true }),
    ),
    null,
  )

  // ArrowUp: at start gives prev, mid-text gives null
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'ArrowUp' }),
      baseField({ kind: 'textarea', caretAtStart: true }),
    ),
    'prev',
  )
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'ArrowUp' }),
      baseField({ kind: 'textarea', caretAtStart: false }),
    ),
    null,
  )
})

test('entryKeyAction handles picker fields', () => {
  // Empty Enter gives null so native behaviour opens the popover
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'Enter' }),
      baseField({ kind: 'picker', empty: true, isLast: false }),
    ),
    null,
  )
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'Enter' }),
      baseField({ kind: 'picker', empty: true, isLast: true }),
    ),
    null,
  )

  // Filled Enter acts like text
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'Enter' }),
      baseField({ kind: 'picker', empty: false, isLast: false }),
    ),
    'next',
  )
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'Enter' }),
      baseField({ kind: 'picker', empty: false, isLast: true }),
    ),
    'save',
  )

  // ArrowDown and ArrowUp act like text
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'ArrowDown' }),
      baseField({ kind: 'picker', empty: true, isLast: false }),
    ),
    'next',
  )
  assert.equal(
    entryKeyAction(
      baseKey({ key: 'ArrowDown' }),
      baseField({ kind: 'picker', empty: false, isLast: true }),
    ),
    null,
  )
  assert.equal(
    entryKeyAction(baseKey({ key: 'ArrowUp' }), baseField({ kind: 'picker', empty: true })),
    'prev',
  )
})

test('entryKeyAction returns null for Tab, letters, and other keys', () => {
  for (const key of ['Tab', 'a', 'A', ' ', 'Escape', 'ArrowLeft', 'ArrowRight']) {
    for (const kind of ['text', 'textarea', 'picker']) {
      assert.equal(entryKeyAction(baseKey({ key }), baseField({ kind })), null)
    }
  }
})
