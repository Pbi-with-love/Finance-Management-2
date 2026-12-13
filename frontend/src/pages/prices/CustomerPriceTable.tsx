import { useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  Pencil,
  Tag,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { CurrencyInput } from '@/components/shared/CurrencyInput'
import { CustomerCombobox } from '@/components/shared/CustomerCombobox'
import { EmptyState } from '@/components/shared/EmptyState'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { findDailyPrice } from '@/lib/calc'
import { formatDate, formatVnd, labels } from '@/lib/format'
import type { Customer, DailyPrice, Seafood } from '@/mock/types'
import { getRowInputState, PriceDiff, priceKey } from './priceUtils'

export interface CustomerPriceTableProps {
  seafoodList: Seafood[]
  customers: Customer[]
  dailyPrices: DailyPrice[]
  selectedDate: string
  customerId: string | null
  onCustomerChange: (customerId: string | null) => void
  drafts: Record<string, number>
  rawTexts: Record<string, string>
  clearedKeys: Set<string>
  onPriceChange: (key: string, savedPrice: number | null, vnd: number | null) => void
  onRawInput: (key: string, raw: string) => void
  onBlurEmpty: (key: string, raw: string) => void
  onRemoveSavedCustomerPrice: (
    seafood: Seafood,
    customerId: string,
    customerName: string,
  ) => void
}

export function CustomerPriceTable({
  seafoodList,
  customers,
  dailyPrices,
  selectedDate,
  customerId,
  onCustomerChange,
  drafts,
  rawTexts,
  clearedKeys,
  onPriceChange,
  onRawInput,
  onBlurEmpty,
  onRemoveSavedCustomerPrice,
}: CustomerPriceTableProps) {
  const [deleteTarget, setDeleteTarget] = useState<Seafood | null>(null)
  const desktopInputRefs = useRef<Array<HTMLInputElement | null>>([])
  const mobileInputRefs = useRef<Array<HTMLInputElement | null>>([])

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? null,
    [customers, customerId],
  )

  const effectiveDailyPrices = useMemo(() => {
    const map = new Map<string, DailyPrice>()
    for (const row of dailyPrices) {
      if (row.priceDate !== selectedDate) continue
      const k = priceKey(row.seafoodId, row.customerId)
      if (clearedKeys.has(k) && !Object.prototype.hasOwnProperty.call(drafts, k)) {
        continue
      }
      map.set(k, row)
    }
    for (const [k, unitPrice] of Object.entries(drafts)) {
      const [seafoodId, cust] = k.split('|')
      map.set(k, {
        seafoodId,
        customerId: cust || null,
        priceDate: selectedDate,
        unitPrice,
        updatedAt: '',
      })
    }
    return Array.from(map.values())
  }, [dailyPrices, selectedDate, drafts, clearedKeys])

  const savedCustomerMap = useMemo(() => {
    const map = new Map<string, DailyPrice>()
    if (!customerId) return map
    for (const row of dailyPrices) {
      if (row.customerId === customerId && row.priceDate === selectedDate) {
        map.set(row.seafoodId, row)
      }
    }
    return map
  }, [dailyPrices, customerId, selectedDate])

  const generalMap = useMemo(() => {
    const map = new Map<string, number>()
    for (const row of effectiveDailyPrices) {
      if (row.customerId === null && row.priceDate === selectedDate) {
        map.set(row.seafoodId, row.unitPrice)
      }
    }
    return map
  }, [effectiveDailyPrices, selectedDate])

  const rows = useMemo(() => {
    if (!customerId) return []
    return seafoodList.map((sf) => {
      const key = priceKey(sf.id, customerId)
      const savedRow = savedCustomerMap.get(sf.id) ?? null
      const savedPrice = savedRow ? savedRow.unitPrice : null
      const generalPrice = generalMap.get(sf.id) ?? null
      const inputState = getRowInputState(
        key,
        savedPrice,
        drafts,
        rawTexts,
        clearedKeys,
      )
      const suggested = findDailyPrice(effectiveDailyPrices, {
        seafoodId: sf.id,
        customerId,
        date: selectedDate,
      })
      return {
        seafood: sf,
        key,
        savedPrice,
        generalPrice,
        suggested,
        ...inputState,
      }
    })
  }, [
    customerId,
    seafoodList,
    savedCustomerMap,
    generalMap,
    drafts,
    rawTexts,
    clearedKeys,
    effectiveDailyPrices,
    selectedDate,
  ])

  const handleKeyDown = (
    refs: React.MutableRefObject<Array<HTMLInputElement | null>>,
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      const next = refs.current[index + 1]
      if (next) {
        next.focus()
        next.select()
      } else {
        e.currentTarget.blur()
      }
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <Label
            htmlFor="customer-price-select"
            className="shrink-0 text-sm font-medium"
          >
            Khách hàng
          </Label>
          <div className="w-full sm:max-w-sm">
            <CustomerCombobox
              id="customer-price-select"
              value={customerId}
              onChange={onCustomerChange}
            />
          </div>
        </div>
      </div>

      {!customerId ? (
        <EmptyState
          icon={Users}
          title="Chưa chọn khách hàng"
          description="Chọn một khách hàng ở trên để xem giá áp dụng và thiết lập giá riêng."
        />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead className="px-4">Hải sản</TableHead>
                  <TableHead className="px-4 text-right">Giá chung</TableHead>
                  <TableHead className="px-4 text-right">Giá riêng</TableHead>
                  <TableHead className="px-4">Giá gợi ý áp dụng</TableHead>
                  <TableHead className="px-4 text-right">Chênh lệch</TableHead>
                  <TableHead className="w-36 px-4 text-right">
                    Thao tác
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, idx) => (
                  <TableRow key={row.seafood.id}>
                    <TableCell className="px-4 py-3">
                      <div className="font-medium text-foreground">
                        {row.seafood.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {labels.category[row.seafood.category]}
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right tabular-nums">
                      {row.generalPrice !== null ? (
                        <span className="font-medium text-foreground">
                          {formatVnd(row.generalPrice)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          Chưa có giá
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <div className="ml-auto w-48">
                        <CurrencyInput
                          key={`${selectedDate}|${row.key}`}
                          ref={(el) => {
                            desktopInputRefs.current[idx] = el
                          }}
                          id={`customer-price-${row.seafood.id}`}
                          aria-label={`Giá riêng ${row.seafood.name}`}
                          unit="thousand"
                          value={row.inputValue}
                          invalid={row.isInvalid}
                          placeholder="Theo giá chung"
                          onInput={(e) =>
                            onRawInput(row.key, e.currentTarget.value)
                          }
                          onChange={(vnd) =>
                            onPriceChange(row.key, row.savedPrice, vnd)
                          }
                          onBlur={(e) =>
                            onBlurEmpty(row.key, e.currentTarget.value)
                          }
                          onKeyDown={(e) =>
                            handleKeyDown(desktopInputRefs, idx, e)
                          }
                        />
                        {row.isInvalid ? (
                          <p
                            className="mt-1 text-right text-xs text-destructive"
                            role="alert"
                          >
                            Giá không hợp lệ
                          </p>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {row.suggested ? (
                          <>
                            <span className="font-medium text-foreground tabular-nums">
                              {formatVnd(row.suggested.unitPrice)}
                            </span>
                            <StatusBadge
                              tone={
                                row.suggested.source === 'CUSTOMER'
                                  ? 'info'
                                  : 'neutral'
                              }
                              icon={
                                row.suggested.source === 'CUSTOMER'
                                  ? UserCheck
                                  : Tag
                              }
                            >
                              {labels.priceSource[row.suggested.source]}
                            </StatusBadge>
                          </>
                        ) : (
                          <StatusBadge tone="warning" icon={AlertTriangle}>
                            Chưa có giá
                          </StatusBadge>
                        )}
                        {row.isInvalid ? (
                          <StatusBadge tone="error" icon={AlertCircle}>
                            Không hợp lệ
                          </StatusBadge>
                        ) : row.hasDraft ? (
                          <StatusBadge tone="warning" icon={Pencil}>
                            Chưa lưu
                          </StatusBadge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <PriceDiff
                        current={row.effectivePrice}
                        reference={row.generalPrice}
                      />
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      {row.savedPrice !== null ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="cursor-pointer text-destructive hover:bg-[var(--destructive-bg)] hover:text-destructive"
                          onClick={() => setDeleteTarget(row.seafood)}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          Xóa giá riêng
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="space-y-3 md:hidden">
            {rows.map((row, idx) => (
              <div
                key={row.seafood.id}
                className="space-y-3 rounded-xl border border-border bg-card p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-foreground">
                      {row.seafood.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {labels.category[row.seafood.category]}
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {row.isInvalid ? (
                      <StatusBadge tone="error" icon={AlertCircle}>
                        Không hợp lệ
                      </StatusBadge>
                    ) : row.hasDraft ? (
                      <StatusBadge tone="warning" icon={Pencil}>
                        Chưa lưu
                      </StatusBadge>
                    ) : null}
                    {row.suggested ? (
                      <StatusBadge
                        tone={
                          row.suggested.source === 'CUSTOMER'
                            ? 'info'
                            : 'neutral'
                        }
                        icon={
                          row.suggested.source === 'CUSTOMER' ? UserCheck : Tag
                        }
                      >
                        {labels.priceSource[row.suggested.source]}
                      </StatusBadge>
                    ) : (
                      <StatusBadge tone="warning" icon={AlertTriangle}>
                        Chưa có giá
                      </StatusBadge>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={`mobile-customer-price-${row.seafood.id}`}>
                    Giá riêng
                  </Label>
                  <CurrencyInput
                    key={`mobile|${selectedDate}|${row.key}`}
                    ref={(el) => {
                      mobileInputRefs.current[idx] = el
                    }}
                    id={`mobile-customer-price-${row.seafood.id}`}
                    unit="thousand"
                    value={row.inputValue}
                    invalid={row.isInvalid}
                    placeholder="Theo giá chung"
                    onInput={(e) => onRawInput(row.key, e.currentTarget.value)}
                    onChange={(vnd) =>
                      onPriceChange(row.key, row.savedPrice, vnd)
                    }
                    onBlur={(e) => onBlurEmpty(row.key, e.currentTarget.value)}
                    onKeyDown={(e) => handleKeyDown(mobileInputRefs, idx, e)}
                  />
                  {row.isInvalid ? (
                    <p className="text-xs text-destructive" role="alert">
                      Giá không hợp lệ
                    </p>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-2 border-t border-border pt-2.5 text-xs">
                  <div>
                    <div className="text-muted-foreground">Giá chung</div>
                    <div className="mt-0.5 font-medium text-foreground tabular-nums">
                      {row.generalPrice !== null
                        ? formatVnd(row.generalPrice)
                        : 'Chưa có giá'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-muted-foreground">Giá áp dụng</div>
                    <div className="mt-0.5 font-medium text-foreground tabular-nums">
                      {row.suggested
                        ? formatVnd(row.suggested.unitPrice)
                        : 'Chưa có giá'}
                    </div>
                  </div>
                  <div className="col-span-2 flex items-center justify-between pt-1">
                    <span className="text-muted-foreground">
                      Chênh lệch vs giá chung
                    </span>
                    <PriceDiff
                      current={row.effectivePrice}
                      reference={row.generalPrice}
                    />
                  </div>
                </div>

                {row.savedPrice !== null ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full cursor-pointer text-destructive hover:bg-[var(--destructive-bg)] hover:text-destructive"
                    onClick={() => setDeleteTarget(row.seafood)}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    Xóa giá riêng
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        </>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title="Xóa giá riêng?"
        description={
          deleteTarget && selectedCustomer
            ? `Xóa giá riêng của ${selectedCustomer.name} cho ${deleteTarget.name} ngày ${formatDate(selectedDate)}? Hệ thống sẽ áp dụng lại giá bán chung.`
            : undefined
        }
        confirmLabel="Xóa giá riêng"
        tone="destructive"
        onConfirm={() => {
          if (deleteTarget && selectedCustomer) {
            onRemoveSavedCustomerPrice(
              deleteTarget,
              selectedCustomer.id,
              selectedCustomer.name,
            )
          }
          setDeleteTarget(null)
        }}
      />
    </div>
  )
}
