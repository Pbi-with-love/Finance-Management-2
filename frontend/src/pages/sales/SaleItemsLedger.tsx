import * as React from 'react'
import { Copy, Plus, Trash2 } from 'lucide-react'
import { CurrencyInput } from '@/components/shared/CurrencyInput'
import { QuantityInput } from '@/components/shared/QuantityInput'
import { SeafoodCombobox } from '@/components/shared/SeafoodCombobox'
import { SupplierCombobox } from '@/components/shared/SupplierCombobox'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { lineAmount, netQuantity } from '@/lib/calc'
import { formatQuantity, formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { SaleDraftItem } from './DynamicSaleItems'
import { groupSaleItems, priceCaption } from './saleLedger'

const WIDE_QUERY = '(min-width: 1280px)'

function subscribeWide(cb: () => void) {
  const mq = window.matchMedia(WIDE_QUERY)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

function getWideSnapshot() {
  return window.matchMedia(WIDE_QUERY).matches
}

export function useIsWide(): boolean {
  return React.useSyncExternalStore(subscribeWide, getWideSnapshot)
}

export interface SaleItemsLedgerProps {
  items: SaleDraftItem[]
  errors: Record<string, string>
  invalidRawDeadKeys?: Record<string, boolean>
  invalidRawPriceKeys?: Record<string, boolean>
  onItemChange: (index: number, patch: Partial<SaleDraftItem>) => void
  onSeafoodChange: (index: number, seafoodId: string | null) => void
  onPriceChange: (index: number, unitPrice: number | null) => void
  onPriceInput: (index: number, rawText: string) => void
  onDeadChange: (index: number, deadQuantity: number | null) => void
  onDeadInput: (index: number, rawText: string) => void
  onAddItem: (supplierId: string | null) => void
  onAddBlock: () => void
  onBlockSupplierChange: (
    rowIndexes: number[],
    nextSupplierId: string | null,
    firstRowKey: string,
  ) => void
  onDuplicateItem: (index: number) => void
  onRemoveItem: (index: number) => void
}

const TH = 'px-2 py-2 text-xs font-medium text-muted-foreground'
const TD = 'px-1.5 py-1.5 align-top'

export function SaleItemsLedger({
  items,
  errors,
  invalidRawDeadKeys = {},
  invalidRawPriceKeys = {},
  onItemChange,
  onSeafoodChange,
  onPriceChange,
  onPriceInput,
  onDeadChange,
  onDeadInput,
  onAddItem,
  onAddBlock,
  onBlockSupplierChange,
  onDuplicateItem,
  onRemoveItem,
}: SaleItemsLedgerProps) {
  const groups = React.useMemo(() => groupSaleItems(items), [items])
  const hasUnassigned = groups.some((g) => g.supplierId === null)

  let runningRow = 0
  const blocks = groups.map((group) => {
    const startRow = runningRow
    runningRow += group.rows.length
    return { ...group, startRow }
  })

  return (
    <section aria-label="Danh sách hải sản" className="space-y-4">
      {errors.items ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {errors.items}
        </p>
      ) : null}

      {blocks.map(({ supplierId, rows, startRow }) => {
        const firstKey = rows[0].item.key
        const supplierError = rows
          .map((r) => errors[`items.${r.index}.supplierId`])
          .find(Boolean)
        const subtotal = rows.reduce((sum, r) => {
          const net = netQuantity(
            r.item.soldQuantity ?? 0,
            r.item.deadQuantity ?? 0,
          )
          return sum + lineAmount(net, r.item.unitPrice ?? 0)
        }, 0)

        return (
          <div
            key={firstKey}
            className="overflow-hidden rounded-xl border border-border bg-card"
          >
            <div className="flex items-start justify-between gap-4 border-b border-border bg-muted/40 px-4 py-2.5">
              <div className="flex items-start gap-3">
                <Label
                  htmlFor={`sale-group-${firstKey}-supplier`}
                  className="flex h-9 items-center text-sm font-medium"
                >
                  Xưởng
                </Label>
                <div className="w-64">
                  <SupplierCombobox
                    id={`sale-group-${firstKey}-supplier`}
                    value={supplierId}
                    onChange={(nextId) =>
                      onBlockSupplierChange(
                        rows.map((r) => r.index),
                        nextId,
                        firstKey,
                      )
                    }
                    invalid={Boolean(supplierError)}
                    placeholder="Chọn xưởng"
                  />
                  {supplierError ? (
                    <p
                      role="alert"
                      className="mt-1 text-left text-xs text-destructive"
                    >
                      {supplierError}
                    </p>
                  ) : null}
                </div>
              </div>
              <p className="flex h-9 items-center gap-2 text-sm text-muted-foreground">
                Cộng
                <span className="text-base font-semibold text-foreground tabular-nums">
                  {formatVnd(subtotal)}
                </span>
              </p>
            </div>

            <table className="w-full table-fixed text-sm">
              <thead>
                <tr>
                  <th className={cn(TH, 'pl-4 text-left')}>Hải sản</th>
                  <th className={cn(TH, 'w-24 text-right')}>Bán (kg)</th>
                  <th className={cn(TH, 'w-24 text-right')}>Chết (kg)</th>
                  <th className={cn(TH, 'w-24 text-right')}>Tính tiền</th>
                  <th className={cn(TH, 'w-32 text-right')}>
                    Giá (nghìn ₫/kg)
                  </th>
                  <th className={cn(TH, 'w-32 text-right')}>Thành tiền</th>
                  <th className={cn(TH, 'w-20')}>
                    <span className="sr-only">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dashed divide-border border-t border-border">
                {rows.map(({ item, index }, rowIdx) => {
                  const displayRow = startRow + rowIdx + 1
                  const sold = item.soldQuantity ?? 0
                  const dead = item.deadQuantity ?? 0
                  const net = netQuantity(sold, dead)
                  const amount = lineAmount(net, item.unitPrice ?? 0)

                  const seafoodError = errors[`items.${index}.seafoodId`]
                  const soldError = errors[`items.${index}.soldQuantity`]
                  const deadError =
                    errors[`items.${index}.deadQuantity`] ??
                    (invalidRawDeadKeys[item.key]
                      ? 'Số lượng chết không hợp lệ'
                      : undefined)
                  const priceError =
                    errors[`items.${index}.unitPrice`] ??
                    (invalidRawPriceKeys[item.key]
                      ? 'Đơn giá không hợp lệ'
                      : undefined)
                  const caption = priceCaption(item)

                  return (
                    <tr
                      key={item.key}
                      className="focus-within:bg-primary-light/25"
                    >
                      <td className={cn(TD, 'pl-4')} data-col="seafood">
                        <SeafoodCombobox
                          id={`sale-item-${item.key}-seafood`}
                          value={item.seafoodId}
                          onChange={(nextId) => onSeafoodChange(index, nextId)}
                          allowCreate
                          invalid={Boolean(seafoodError)}
                          placeholder="Chọn hải sản"
                        />
                        {seafoodError ? (
                          <p className="mt-1 text-left text-xs text-destructive">
                            {seafoodError}
                          </p>
                        ) : null}
                      </td>

                      <td className={TD} data-col="sold">
                        <QuantityInput
                          aria-label={`Số lượng bán dòng ${displayRow}`}
                          value={item.soldQuantity}
                          onChange={(kg) =>
                            onItemChange(index, { soldQuantity: kg })
                          }
                          invalid={Boolean(soldError)}
                          placeholder="0"
                          hideUnit
                          className="scroll-mb-28"
                        />
                        {soldError ? (
                          <p className="mt-1 text-left text-xs text-destructive">
                            {soldError}
                          </p>
                        ) : null}
                      </td>

                      <td className={TD} data-col="dead">
                        <QuantityInput
                          aria-label={`Số lượng chết dòng ${displayRow}`}
                          value={item.deadQuantity}
                          onChange={(kg) => onDeadChange(index, kg)}
                          onInput={(e) =>
                            onDeadInput(index, e.currentTarget.value)
                          }
                          invalid={Boolean(deadError)}
                          placeholder="0"
                          hideUnit
                          className="scroll-mb-28"
                        />
                        {deadError ? (
                          <p className="mt-1 text-left text-xs text-destructive">
                            {deadError}
                          </p>
                        ) : null}
                      </td>

                      <td className={TD}>
                        <div className="flex h-9 items-center justify-end text-muted-foreground tabular-nums">
                          {formatQuantity(net)}
                        </div>
                      </td>

                      <td className={TD} data-col="price">
                        <CurrencyInput
                          aria-label={`Đơn giá dòng ${displayRow}, nghìn đồng mỗi kg`}
                          unit="thousand"
                          value={item.unitPrice}
                          onChange={(vnd) => onPriceChange(index, vnd)}
                          onInput={(e) =>
                            onPriceInput(index, e.currentTarget.value)
                          }
                          invalid={Boolean(priceError)}
                          placeholder="Nhập giá"
                          hideUnit
                          className="scroll-mb-28"
                        />
                        {priceError ? (
                          <p className="mt-1 text-left text-xs text-destructive">
                            {priceError}
                          </p>
                        ) : null}
                        {caption ? (
                          <p
                            className={cn(
                              'mt-0.5 text-right text-xs',
                              item.priceSource === 'CUSTOMER'
                                ? 'text-info'
                                : 'text-muted-foreground tabular-nums',
                            )}
                          >
                            {caption}
                          </p>
                        ) : null}
                      </td>

                      <td className={TD}>
                        <div className="flex h-9 items-center justify-end font-semibold whitespace-nowrap tabular-nums">
                          {formatVnd(amount)}
                        </div>
                      </td>

                      <td className={TD}>
                        <div className="flex justify-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Nhân bản dòng ${displayRow}`}
                            onClick={() => onDuplicateItem(index)}
                            className="cursor-pointer text-muted-foreground hover:text-foreground"
                          >
                            <Copy className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Xóa dòng ${displayRow}`}
                            onClick={() => onRemoveItem(index)}
                            className="cursor-pointer text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            <div className="border-t border-border p-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onAddItem(supplierId)}
                className="cursor-pointer text-primary"
              >
                <Plus className="size-4" />
                Thêm hải sản
              </Button>
            </div>
          </div>
        )
      })}

      <Button
        type="button"
        variant="outline"
        disabled={hasUnassigned}
        onClick={onAddBlock}
        className="w-full cursor-pointer border-dashed"
      >
        <Plus className="size-4" />
        Thêm xưởng
      </Button>
    </section>
  )
}
