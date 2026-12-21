import type * as React from 'react'

export interface EntryKey {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
  isComposing: boolean
}

export type EntryFieldKind = 'text' | 'textarea' | 'picker'

export interface EntryFieldState {
  kind: EntryFieldKind
  empty: boolean
  caretAtStart: boolean
  caretAtEnd: boolean
  isLast: boolean
}

export type EntryAction = 'next' | 'prev' | 'save' | null

const EXCLUDED_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'hidden',
  'button',
  'submit',
  'file',
])

const ENTRY_FIELD_SELECTOR =
  'input, textarea, [role="combobox"], [data-entry-picker]'

export function entryKeyAction(
  key: EntryKey,
  field: EntryFieldState,
): EntryAction {
  if (key.isComposing) return null
  if (key.key === 'Enter' && (key.ctrlKey || key.metaKey)) return 'save'
  if (key.altKey || key.shiftKey) return null

  if (field.kind === 'text') {
    if (key.key === 'Enter') return field.isLast ? 'save' : 'next'
    if (key.key === 'ArrowDown') return field.isLast ? null : 'next'
    if (key.key === 'ArrowUp') return 'prev'
    return null
  }

  if (field.kind === 'textarea') {
    if (key.key === 'Enter') {
      return field.empty ? (field.isLast ? 'save' : 'next') : null
    }
    if (key.key === 'ArrowDown') {
      return field.caretAtEnd && !field.isLast ? 'next' : null
    }
    if (key.key === 'ArrowUp') {
      return field.caretAtStart ? 'prev' : null
    }
    return null
  }

  if (field.kind === 'picker') {
    if (key.key === 'Enter') {
      return field.empty ? null : field.isLast ? 'save' : 'next'
    }
    if (key.key === 'ArrowDown') return field.isLast ? null : 'next'
    if (key.key === 'ArrowUp') return 'prev'
    return null
  }

  return null
}

function isEntryField(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false
  if (el instanceof HTMLInputElement) {
    if (EXCLUDED_INPUT_TYPES.has(el.type.toLowerCase())) return false
    if (el.disabled || el.readOnly) return false
  } else if (el instanceof HTMLTextAreaElement) {
    if (el.disabled || el.readOnly) return false
  } else {
    if (el.matches(':disabled') || el.hasAttribute('readonly')) return false
  }
  if (el.getAttribute('aria-disabled') === 'true') return false
  if (el.closest('[data-entry-skip]')) return false
  if (el.getClientRects().length === 0) return false
  return true
}

function getEntryFields(container: HTMLElement): HTMLElement[] {
  const candidates = container.querySelectorAll(ENTRY_FIELD_SELECTOR)
  const fields: HTMLElement[] = []
  for (const el of candidates) {
    if (isEntryField(el)) {
      fields.push(el)
    }
  }
  return fields
}

function getFieldState(target: HTMLElement, isLast: boolean): EntryFieldState {
  if (target instanceof HTMLTextAreaElement) {
    const len = target.value.length
    return {
      kind: 'textarea',
      empty: len === 0,
      caretAtStart: target.selectionStart === 0 && target.selectionEnd === 0,
      caretAtEnd: target.selectionStart === len && target.selectionEnd === len,
      isLast,
    }
  }

  if (
    target instanceof HTMLInputElement &&
    !target.matches('[role="combobox"], [data-entry-picker]')
  ) {
    return {
      kind: 'text',
      empty: target.value.length === 0,
      caretAtStart: false,
      caretAtEnd: false,
      isLast,
    }
  }

  return {
    kind: 'picker',
    empty:
      target.hasAttribute('data-empty') ||
      target.hasAttribute('data-placeholder'),
    caretAtStart: false,
    caretAtEnd: false,
    isLast,
  }
}

function focusField(field: HTMLElement): void {
  field.focus()
  if (field instanceof HTMLInputElement) {
    field.select()
  }
}

export function focusNextField(from: HTMLElement): boolean {
  const container = from.closest('[data-entry-nav]')
  if (!(container instanceof HTMLElement)) return false
  const fields = getEntryFields(container)
  const idx = fields.indexOf(from)
  if (idx === -1 || idx >= fields.length - 1) return false
  focusField(fields[idx + 1])
  return true
}

export function focusFirstInvalid(container: HTMLElement): void {
  requestAnimationFrame(() => {
    if (!container.isConnected) return
    const active = document.activeElement
    if (active && active !== document.body && !container.contains(active)) {
      return
    }
    const invalids = container.querySelectorAll('[aria-invalid="true"]')
    for (const el of invalids) {
      if (el instanceof HTMLElement && el.getClientRects().length > 0) {
        focusField(el)
        break
      }
    }
  })
}

export function onEntryKeyDown(
  e: React.KeyboardEvent<HTMLElement>,
  onSave?: () => void,
): void {
  const container = e.currentTarget
  const target = e.target
  if (!(target instanceof HTMLElement)) return
  if (!container.contains(target)) return
  if (e.defaultPrevented) return

  const fields = getEntryFields(container)
  const idx = fields.indexOf(target)
  if (idx === -1) return

  const field = getFieldState(target, idx === fields.length - 1)
  const nativeEvent = e.nativeEvent as KeyboardEvent
  const action = entryKeyAction(
    {
      key: e.key,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
      altKey: e.altKey,
      shiftKey: e.shiftKey,
      isComposing: Boolean(
        e.nativeEvent.isComposing || nativeEvent.keyCode === 229,
      ),
    },
    field,
  )

  if (!action) return

  e.preventDefault()
  e.stopPropagation()

  if (action === 'next') {
    if (idx < fields.length - 1) {
      focusField(fields[idx + 1])
    }
    return
  }

  if (action === 'prev') {
    if (idx > 0) {
      focusField(fields[idx - 1])
    }
    return
  }

  if (container instanceof HTMLFormElement) {
    container.requestSubmit()
  } else {
    onSave?.()
  }

  focusFirstInvalid(container)
}
