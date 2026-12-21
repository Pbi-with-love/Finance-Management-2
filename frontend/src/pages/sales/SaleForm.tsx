import * as React from 'react'
import { AlertCircle } from 'lucide-react'
import { CustomerCombobox } from '@/components/shared/CustomerCombobox'
import { DatePicker } from '@/components/shared/DatePicker'
import {
  FinancialSummary,
  type FinancialSummaryItem,
} from '@/components/shared/FinancialSummary'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { findDailyPrice } from '@/lib/calc'
import {
  formatQuantity,
  formatVnd,
  parseDecimal,
  parsePriceThousands,
  todayBusinessDate,
} from '@/lib/format'
import { cn } from '@/lib/utils'
import { focusFirstInvalid, onEntryKeyDown } from '@/lib/entryNav'
import { useStore, type SaleInput } from '@/mock/store'
import {
  activeDefaultSupplierId,
  applyDefaultSupplier,
} from './defaultSupplier'
import { DynamicSaleItems, type SaleDraftItem } from './DynamicSaleItems'
import { SaleItemsLedger, useIsWide } from './SaleItemsLedger'
import { groupSaleItems, ledgerKeyAction, type LedgerCol } from './saleLedger'
import { saleTotals, validateSale } from './saleLogic'

let nextDraftKey = 1
export function createEmptySaleDraftItem(): SaleDraftItem {
  const key = `draft-${nextDraftKey++}`
  return {
    key,
    selected: false,
    seafoodId: null,
    supplierId: null,
    soldQuantity: null,
    deadQuantity: null,
    unitPrice: null,
    suggestedPrice: null,
    priceSource: null,
  }
}

export interface SaleFormInitialValue {
  customerId: string | null
  saleDate: string | null
  note: string | null
  items: SaleDraftItem[]
}

export interface SaleFormProps {
  mode: 'create' | 'edit'
  initialValue?: SaleFormInitialValue
  stickyBottomClassName?: string
  submitLabel?: string
  showSaveAndNew?: boolean
  onSubmit: (input: SaleInput, action: 'save' | 'saveAndNew') => void
  onCancel: () => void
  onDirtyChange?: (dirty: boolean) => void
}

function serializeSnapshot(state: {
  customerId: string | null
  saleDate: string | null
  note: string
  items: SaleDraftItem[]
}): string {
  return JSON.stringify({
    customerId: state.customerId,
    saleDate: state.saleDate,
    note: state.note.trim(),
    items: state.items.map((item) => ({
      seafoodId: item.seafoodId,
      supplierId: item.supplierId,
      soldQuantity: item.soldQuantity,
      deadQuantity: item.deadQuantity ?? 0,
      unitPrice: item.unitPrice,
    })),
  })
}

export function SaleForm({
  mode,
  initialValue,
  stickyBottomClassName = 'bottom-0',
  submitLabel,
  showSaveAndNew = mode === 'create',
  onSubmit,
  onCancel,
  onDirtyChange,
}: SaleFormProps) {
  const { dailyPrices, customers, suppliers } = useStore()
  const isWide = useIsWide()

  const getDefaultSupplierId = (custId: string | null) =>
    mode === 'create'
      ? activeDefaultSupplierId(custId, customers, suppliers)
      : null

  const [customerId, setCustomerId] = React.useState<string | null>(
    () => initialValue?.customerId ?? null,
  )
  const [saleDate, setSaleDate] = React.useState<string | null>(
    () => initialValue?.saleDate ?? todayBusinessDate(),
  )
  const [note, setNote] = React.useState<string>(
    () => initialValue?.note ?? '',
  )
  const [items, setItems] = React.useState<SaleDraftItem[]>(() =>
    initialValue?.items && initialValue.items.length > 0
      ? initialValue.items
      : [createEmptySaleDraftItem()],
  )

  const [baselineSnapshot, setBaselineSnapshot] = React.useState<string>(() =>
    serializeSnapshot({
      customerId: initialValue?.customerId ?? null,
      saleDate: initialValue?.saleDate ?? todayBusinessDate(),
      note: initialValue?.note ?? '',
      items:
        initialValue?.items && initialValue.items.length > 0
          ? initialValue.items
          : [
              {
                key: 'init',
                selected: false,
                seafoodId: null,
                supplierId: null,
                soldQuantity: null,
                deadQuantity: null,
                unitPrice: null,
                suggestedPrice: null,
                priceSource: null,
              },
            ],
    }),
  )

  const [hasAttemptedSubmit, setHasAttemptedSubmit] = React.useState(false)
  const [storeError, setStoreError] = React.useState<string | null>(null)
  const [rawDeadTexts, setRawDeadTexts] = React.useState<
    Record<string, string>
  >({})
  const [rawPriceTexts, setRawPriceTexts] = React.useState<
    Record<string, string>
  >({})
  const rawPriceTextsRef = React.useRef<Record<string, string>>({})
  const formRef = React.useRef<HTMLFormElement>(null)
  const pendingFocusTargetRef = React.useRef<{
    id: string
    defer: boolean
  } | null>(null)
  const [focusTick, setFocusTick] = React.useState(0)

  React.useEffect(() => {
    document.getElementById('sale-customer')?.focus()
  }, [])

  React.useEffect(() => {
    const pending = pendingFocusTargetRef.current
    if (!pending) return
    pendingFocusTargetRef.current = null
    if (pending.defer) {
      requestAnimationFrame(() => {
        document.getElementById(pending.id)?.focus()
      })
      return
    }
    document.getElementById(pending.id)?.focus()
  }, [items, focusTick])

  const currentSnapshot = React.useMemo(
    () => serializeSnapshot({ customerId, saleDate, note, items }),
    [customerId, saleDate, note, items],
  )
  const isDirty = currentSnapshot !== baselineSnapshot

  React.useEffect(() => {
    onDirtyChange?.(isDirty)
  }, [isDirty, onDirtyChange])

  const invalidRawDeadKeys = React.useMemo(() => {
    const map: Record<string, boolean> = {}
    for (const item of items) {
      const raw = (rawDeadTexts[item.key] ?? '').trim()
      if (raw !== '' && parseDecimal(raw, 3) === null) {
        map[item.key] = true
      }
    }
    return map
  }, [items, rawDeadTexts])

  const invalidRawPriceKeys = React.useMemo(() => {
    const map: Record<string, boolean> = {}
    for (const item of items) {
      const raw = (rawPriceTexts[item.key] ?? '').trim()
      if (raw !== '' && parsePriceThousands(raw) === null) {
        map[item.key] = true
      }
    }
    return map
  }, [items, rawPriceTexts])

  const validationErrors = React.useMemo(
    () =>
      validateSale({
        customerId,
        saleDate,
        items: items.map((item) => ({
          seafoodId: item.seafoodId,
          supplierId: item.supplierId,
          soldQuantity: item.soldQuantity,
          deadQuantity: item.deadQuantity,
          unitPrice: item.unitPrice,
        })),
      }),
    [customerId, saleDate, items],
  )

  const displayedErrors = React.useMemo(() => {
    if (hasAttemptedSubmit) return validationErrors
    const immediate: Record<string, string> = {}
    for (const [key, msg] of Object.entries(validationErrors)) {
      if (key.endsWith('.deadQuantity')) {
        immediate[key] = msg
      }
    }
    return immediate
  }, [hasAttemptedSubmit, validationErrors])

  const totals = React.useMemo(
    () =>
      saleTotals(
        items.map((item) => ({
          soldQuantity: item.soldQuantity ?? 0,
          deadQuantity: item.deadQuantity ?? 0,
          unitPrice: item.unitPrice,
        })),
      ),
    [items],
  )

  const lookupPrice = React.useCallback(
    (seafoodId: string | null, custId: string | null, date: string | null) => {
      if (!seafoodId || !date) return null
      return findDailyPrice(dailyPrices, {
        seafoodId,
        customerId: custId,
        date,
      })
    },
    [dailyPrices],
  )

  const handleCustomerChange = (nextCustomerId: string | null) => {
    setCustomerId(nextCustomerId)
    setStoreError(null)
    const defaultSupplierId = getDefaultSupplierId(nextCustomerId)
    setItems((prev) => {
      const priceUpdated = prev.map((item) => {
        if (item.priceSource === 'MANUAL') return item
        const match = lookupPrice(item.seafoodId, nextCustomerId, saleDate)
        return {
          ...item,
          unitPrice: match?.unitPrice ?? null,
          suggestedPrice: match?.unitPrice ?? null,
          priceSource: match?.source ?? null,
        }
      })
      return mode === 'create'
        ? applyDefaultSupplier(priceUpdated, defaultSupplierId)
        : priceUpdated
    })
  }

  const handleDateChange = (nextDate: string | null) => {
    setSaleDate(nextDate)
    setStoreError(null)
    setItems((prev) =>
      prev.map((item) => {
        if (item.priceSource === 'MANUAL') return item
        const match = lookupPrice(item.seafoodId, customerId, nextDate)
        return {
          ...item,
          unitPrice: match?.unitPrice ?? null,
          suggestedPrice: match?.unitPrice ?? null,
          priceSource: match?.source ?? null,
        }
      }),
    )
  }

  const handleItemChange = (index: number, patch: Partial<SaleDraftItem>) => {
    setStoreError(null)
    setItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    )
  }

  const handleSeafoodChange = (index: number, nextSeafoodId: string | null) => {
    setStoreError(null)
    setItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item
        if (nextSeafoodId === item.seafoodId) return item
        const match = lookupPrice(nextSeafoodId, customerId, saleDate)
        if (item.priceSource === 'MANUAL') {
          return {
            ...item,
            seafoodId: nextSeafoodId,
            suggestedPrice: match?.unitPrice ?? null,
          }
        }
        return {
          ...item,
          seafoodId: nextSeafoodId,
          unitPrice: match?.unitPrice ?? null,
          suggestedPrice: match?.unitPrice ?? null,
          priceSource: match?.source ?? null,
        }
      }),
    )
  }

  const handlePriceChange = (index: number, unitPrice: number | null) => {
    setStoreError(null)
    setItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item
        const raw = (rawPriceTextsRef.current[item.key] ?? '').trim()
        const nextSource =
          unitPrice === null && item.suggestedPrice === null && raw === ''
            ? null
            : 'MANUAL'
        return {
          ...item,
          unitPrice,
          priceSource: nextSource,
        }
      }),
    )
  }

  const handlePriceInput = (index: number, rawText: string) => {
    const key = items[index]?.key
    if (!key) return
    rawPriceTextsRef.current[key] = rawText
    setRawPriceTexts((prev) => ({ ...prev, [key]: rawText }))
  }

  const handleDeadChange = (index: number, deadQuantity: number | null) => {
    setStoreError(null)
    setItems((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, deadQuantity } : item,
      ),
    )
  }

  const handleDeadInput = (index: number, rawText: string) => {
    const key = items[index]?.key
    if (!key) return
    setRawDeadTexts((prev) => ({ ...prev, [key]: rawText }))
  }

  const handleAddItem = (
    supplierId: string | null = null,
    supplierAuto?: boolean,
  ) => {
    setStoreError(null)
    const nextItem = createEmptySaleDraftItem()
    pendingFocusTargetRef.current = {
      id: `sale-item-${nextItem.key}-seafood`,
      defer: false,
    }
    setItems((prev) => {
      const inheritedAuto =
        supplierAuto !== undefined
          ? supplierAuto
          : Boolean(
              prev
                .slice()
                .reverse()
                .find((row) => row.supplierId === supplierId)?.supplierAuto,
            )
      return [...prev, { ...nextItem, supplierId, supplierAuto: inheritedAuto }]
    })
  }

  const handleAddBlock = () => {
    setStoreError(null)
    const nextItem = createEmptySaleDraftItem()
    pendingFocusTargetRef.current = {
      id: `sale-group-${nextItem.key}-supplier`,
      defer: false,
    }
    setItems((prev) => [...prev, nextItem])
  }

  const handleBlockSupplierChange = (
    rowIndexes: number[],
    nextSupplierId: string | null,
    firstRowKey: string,
  ) => {
    setStoreError(null)
    const indexSet = new Set(rowIndexes)
    pendingFocusTargetRef.current = {
      id: `sale-item-${firstRowKey}-seafood`,
      defer: true,
    }
    setItems((prev) =>
      prev.map((item, idx) =>
        indexSet.has(idx)
          ? { ...item, supplierId: nextSupplierId, supplierAuto: false }
          : item,
      ),
    )
    setFocusTick((t) => t + 1)
  }

  const handleDuplicateItem = (index: number) => {
    setStoreError(null)
    setItems((prev) => {
      const target = prev[index]
      if (!target) return prev
      const copy: SaleDraftItem = {
        ...target,
        key: createEmptySaleDraftItem().key,
        selected: false,
      }
      return [...prev.slice(0, index + 1), copy, ...prev.slice(index + 1)]
    })
  }

  const handleRemoveItem = (index: number) => {
    setStoreError(null)
    const removedKey = items[index]?.key
    setItems((prev) => prev.filter((_, idx) => idx !== index))
    if (removedKey) {
      setRawDeadTexts((prev) => {
        const next = { ...prev }
        delete next[removedKey]
        return next
      })
      setRawPriceTexts((prev) => {
        const next = { ...prev }
        delete next[removedKey]
        return next
      })
      delete rawPriceTextsRef.current[removedKey]
    }
  }

  const handleToggleAll = (checked: boolean) => {
    setItems((prev) => prev.map((item) => ({ ...item, selected: checked })))
  }

  const handleApplyBulkSupplier = (supplierId: string) => {
    setStoreError(null)
    setItems((prev) =>
      prev.map((item) =>
        item.selected ? { ...item, supplierId, supplierAuto: false } : item,
      ),
    )
  }

  const submitForm = (action: 'save' | 'saveAndNew') => {
    setHasAttemptedSubmit(true)
    setStoreError(null)

    const hasRawInvalid =
      Object.keys(invalidRawDeadKeys).length > 0 ||
      Object.keys(invalidRawPriceKeys).length > 0

    if (Object.keys(validationErrors).length > 0 || hasRawInvalid) {
      if (isWide && formRef.current) {
        focusFirstInvalid(formRef.current)
      }
      return
    }

    const payload: SaleInput = {
      customerId: customerId!,
      saleDate: saleDate!,
      note: note.trim() ? note.trim() : null,
      items: items.map((item) => ({
        supplierId: item.supplierId!,
        seafoodId: item.seafoodId!,
        soldQuantity: item.soldQuantity!,
        deadQuantity: item.deadQuantity ?? 0,
        unitPrice: item.unitPrice!,
      })),
    }

    try {
      onSubmit(payload, action)
      if (action === 'saveAndNew') {
        const defId = getDefaultSupplierId(customerId)
        const freshRow: SaleDraftItem = {
          ...createEmptySaleDraftItem(),
          supplierId: defId,
          supplierAuto: defId !== null,
        }
        setItems([freshRow])
        setNote('')
        setHasAttemptedSubmit(false)
        setRawDeadTexts({})
        setRawPriceTexts({})
        rawPriceTextsRef.current = {}
        setBaselineSnapshot(
          serializeSnapshot({
            customerId,
            saleDate,
            note: '',
            items: [freshRow],
          }),
        )
      }
    } catch (err) {
      setStoreError(
        err instanceof Error ? err.message : 'Không thể lưu phiếu khách',
      )
    }
  }

  const summaryItems: FinancialSummaryItem[] = [
    {
      label: 'Tổng bán',
      value: formatQuantity(totals.sold),
    },
    {
      label: 'Tổng chết',
      value: formatQuantity(totals.dead),
      tone: totals.dead > 0 ? 'warning' : 'default',
    },
    {
      label: 'Tổng tính tiền (kg)',
      value: formatQuantity(totals.net),
    },
    {
      label: 'Khách phải trả',
      value: formatVnd(totals.amount),
      tone: 'success',
    },
  ]

  const primaryLabel =
    submitLabel ?? (mode === 'create' ? 'Lưu phiếu' : 'Lưu')

  const visibleInvalidRawDeadKeys = hasAttemptedSubmit
    ? invalidRawDeadKeys
    : Object.fromEntries(
        Object.entries(invalidRawDeadKeys).filter(([, invalid]) => invalid),
      )

  const visibleInvalidRawPriceKeys = hasAttemptedSubmit
    ? invalidRawPriceKeys
    : {}

  const handleFormKeyDownCapture = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (isWide && !e.defaultPrevented) {
      const target = e.target
      if (target instanceof HTMLElement && e.currentTarget.contains(target)) {
        if (
          target.closest('[aria-expanded="true"], [cmdk-root], [role="dialog"]')
        ) {
          return
        }
        const cell = target.closest<HTMLElement>('[data-col]')
        const col = cell?.dataset.col
        if (
          cell &&
          e.currentTarget.contains(cell) &&
          (col === 'seafood' ||
            col === 'sold' ||
            col === 'dead' ||
            col === 'price')
        ) {
          const column = [
            ...e.currentTarget.querySelectorAll<HTMLElement>(
              `[data-col="${col}"]`,
            ),
          ]
          const row = column.indexOf(cell)
          if (row !== -1) {
            const nativeEvent = e.nativeEvent as KeyboardEvent
            const action = ledgerKeyAction(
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
              { col: col as LedgerCol, row, rowCount: column.length },
            )
            if (action?.type === 'move') {
              e.preventDefault()
              e.stopPropagation()
              const nextField = column[action.row]?.querySelector<HTMLElement>(
                'input, [role="combobox"]',
              )
              if (nextField) {
                nextField.focus()
                if (nextField instanceof HTMLInputElement) {
                  nextField.select()
                }
              }
              return
            }
            if (action?.type === 'stay') {
              e.preventDefault()
              e.stopPropagation()
              return
            }
            if (action?.type === 'add') {
              e.preventDefault()
              e.stopPropagation()
              const lastSupplierId =
                groupSaleItems(items).at(-1)?.supplierId ?? null
              handleAddItem(lastSupplierId)
              return
            }
          }
        }
      }
    }
    onEntryKeyDown(e)
  }

  return (
    <form
      ref={formRef}
      data-entry-nav
      onKeyDownCapture={handleFormKeyDownCapture}
      onSubmit={(e) => {
        e.preventDefault()
        submitForm('save')
      }}
      noValidate
      className={
        isWide
          ? 'pb-24 [&_input]:scroll-mb-28 [&_[role=combobox]]:scroll-mb-28'
          : 'pb-24 lg:pb-0'
      }
    >
      {storeError ? (
        <Alert variant="destructive" className="mb-6">
          <AlertCircle className="size-4" />
          <AlertTitle>Không thể lưu phiếu</AlertTitle>
          <AlertDescription>{storeError}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Left main form column */}
        <div className="min-w-0 flex-1 space-y-6">
          {/* Header fields */}
          <section
            aria-labelledby="sale-header-heading"
            className="space-y-4 rounded-xl border border-border bg-card p-4 md:p-5"
          >
            <div className="space-y-1">
              <h2
                id="sale-header-heading"
                className="text-section-title text-foreground"
              >
                Thông tin phiếu
              </h2>
              <p className="text-xs text-muted-foreground">
                {isWide
                  ? 'Enter: ô kế tiếp, ở ô giá cuối cùng thì thêm dòng · ↑/↓: lên/xuống dòng · Ctrl+Enter: lưu phiếu'
                  : 'Enter: ô kế tiếp · ↑/↓: lên/xuống ô · Ctrl+Enter: lưu phiếu'}
              </p>
            </div>

            <div
              className={
                isWide ? 'grid grid-cols-[1fr_180px_1.5fr] gap-4' : 'space-y-4'
              }
            >
              <div
                className={
                  isWide ? 'contents' : 'grid grid-cols-1 gap-4 md:grid-cols-2'
                }
              >
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="sale-customer">
                    Khách hàng <span className="text-destructive">*</span>
                  </Label>
                  <CustomerCombobox
                    id="sale-customer"
                    value={customerId}
                    onChange={handleCustomerChange}
                    invalid={Boolean(displayedErrors.customerId)}
                    placeholder="Chọn khách hàng"
                  />
                  {displayedErrors.customerId ? (
                    <p className="text-xs text-destructive">
                      {displayedErrors.customerId}
                    </p>
                  ) : null}
                </div>

                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="sale-date">
                    Ngày bán <span className="text-destructive">*</span>
                  </Label>
                  <DatePicker
                    id="sale-date"
                    value={saleDate}
                    onChange={handleDateChange}
                    invalid={Boolean(displayedErrors.saleDate)}
                  />
                  {displayedErrors.saleDate ? (
                    <p className="text-xs text-destructive">
                      {displayedErrors.saleDate}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="sale-note">Ghi chú</Label>
                <Textarea
                  id="sale-note"
                  value={note}
                  onChange={(e) => {
                    setStoreError(null)
                    setNote(e.target.value)
                  }}
                  placeholder="Ghi chú thêm cho phiếu (không bắt buộc)…"
                  rows={isWide ? 1 : 2}
                  className={isWide ? 'min-h-9 bg-card py-1.5' : 'bg-card'}
                />
              </div>
            </div>
          </section>

          {/* Dynamic item rows */}
          {isWide ? (
            <SaleItemsLedger
              items={items}
              errors={displayedErrors}
              invalidRawDeadKeys={visibleInvalidRawDeadKeys}
              invalidRawPriceKeys={visibleInvalidRawPriceKeys}
              onItemChange={handleItemChange}
              onSeafoodChange={handleSeafoodChange}
              onPriceChange={handlePriceChange}
              onPriceInput={handlePriceInput}
              onDeadChange={handleDeadChange}
              onDeadInput={handleDeadInput}
              onAddItem={handleAddItem}
              onAddBlock={handleAddBlock}
              onBlockSupplierChange={handleBlockSupplierChange}
              onDuplicateItem={handleDuplicateItem}
              onRemoveItem={handleRemoveItem}
            />
          ) : (
            <DynamicSaleItems
              items={items}
              errors={displayedErrors}
              invalidRawDeadKeys={visibleInvalidRawDeadKeys}
              invalidRawPriceKeys={visibleInvalidRawPriceKeys}
              onItemChange={handleItemChange}
              onSeafoodChange={handleSeafoodChange}
              onPriceChange={handlePriceChange}
              onPriceInput={handlePriceInput}
              onDeadChange={handleDeadChange}
              onDeadInput={handleDeadInput}
              onAddItem={() => {
                const defId = getDefaultSupplierId(customerId)
                handleAddItem(defId, defId !== null)
              }}
              onDuplicateItem={handleDuplicateItem}
              onRemoveItem={handleRemoveItem}
              onToggleAll={handleToggleAll}
              onApplyBulkSupplier={handleApplyBulkSupplier}
            />
          )}

          {/* Mobile/tablet summary card (visible < lg) */}
          {!isWide ? (
            <section
              aria-label="Tổng kết phiếu"
              className="space-y-3 lg:hidden"
            >
              <h2 className="text-section-title text-foreground">Tổng kết</h2>
              <FinancialSummary items={summaryItems} layout="stack" />
              {showSaveAndNew ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => submitForm('saveAndNew')}
                  className="w-full cursor-pointer"
                >
                  Lưu và tạo phiếu mới
                </Button>
              ) : null}
            </section>
          ) : null}
        </div>

        {/* Desktop sticky right summary & actions (>= lg) */}
        {!isWide ? (
          <aside
            aria-label="Tổng kết và thao tác"
            className="hidden lg:sticky lg:top-20 lg:block lg:w-80 lg:shrink-0"
          >
            <div className="space-y-4 rounded-xl border border-border bg-card p-4">
              <h2 className="text-section-title text-foreground">Tổng kết</h2>
              <FinancialSummary items={summaryItems} layout="stack" />
              <div className="space-y-2 pt-1">
                <Button type="submit" className="w-full cursor-pointer">
                  {primaryLabel}
                </Button>
                {showSaveAndNew ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => submitForm('saveAndNew')}
                    className="w-full cursor-pointer"
                  >
                    Lưu và tạo phiếu mới
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={onCancel}
                  className="w-full cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  Hủy
                </Button>
              </div>
            </div>
          </aside>
        ) : null}
      </div>

      {/* Wide ledger sticky bottom bar */}
      {isWide ? (
        <div className="sticky bottom-0 z-20 mt-6 flex items-center justify-between gap-6 rounded-xl border border-border bg-card px-5 py-3 shadow-sm">
          <dl className="flex items-center gap-8 tabular-nums">
            {summaryItems.map((s, i) => (
              <div key={s.label}>
                <dt className="text-xs text-muted-foreground">{s.label}</dt>
                <dd
                  className={cn(
                    'font-semibold',
                    i === 3 ? 'text-xl text-primary' : 'text-sm',
                  )}
                >
                  {s.value}
                </dd>
              </div>
            ))}
          </dl>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={onCancel}
              className="cursor-pointer"
            >
              Hủy
            </Button>
            {showSaveAndNew ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => submitForm('saveAndNew')}
                className="cursor-pointer"
              >
                Lưu và tạo phiếu mới
              </Button>
            ) : null}
            <Button type="submit" className="cursor-pointer">
              {primaryLabel}
            </Button>
          </div>
        </div>
      ) : null}

      {/* Mobile/tablet compact sticky bottom bar (< lg) */}
      {!isWide ? (
        <div
          className={cn(
            'fixed inset-x-0 z-30 border-t border-border bg-card/95 px-4 py-3 shadow-sm backdrop-blur lg:hidden',
            stickyBottomClassName,
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Khách phải trả</p>
              <p className="truncate text-base font-semibold text-foreground tabular-nums">
                {formatVnd(totals.amount)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onCancel}
                className="cursor-pointer"
              >
                Hủy
              </Button>
              <Button type="submit" size="sm" className="cursor-pointer">
                {primaryLabel}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </form>
  )
}
