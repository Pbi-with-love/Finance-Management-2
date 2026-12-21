import * as React from 'react'
import { Copy, Plus, Trash2 } from 'lucide-react'
import { CurrencyInput } from '@/components/shared/CurrencyInput'
import { QuantityInput } from '@/components/shared/QuantityInput'
import { SeafoodCombobox } from '@/components/shared/SeafoodCombobox'
import { StatusBadge, type StatusBadgeTone } from '@/components/shared/StatusBadge'
import { SupplierCombobox } from '@/components/shared/SupplierCombobox'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { lineAmount, netQuantity } from '@/lib/calc'
import { formatQuantity, formatVnd, labels } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { PriceSource } from '@/mock/types'

export interface SaleDraftItem {
  key: string
  selected: boolean
  seafoodId: string | null
  supplierId: string | null
  supplierAuto?: boolean
  soldQuantity: number | null
  deadQuantity: number | null
  unitPrice: number | null
  suggestedPrice: number | null
  priceSource: PriceSource | null
}

export interface DynamicSaleItemsProps {
  items: SaleDraftItem[]
  errors: Record<string, string>
  invalidRawDeadKeys?: Record<string, boolean>
  invalidRawPriceKeys?: Record<string, boolean>
  onItemChange: (
    index: number,
    patch: Partial<SaleDraftItem>,
  ) => void
  onSeafoodChange: (index: number, seafoodId: string | null) => void
  onPriceChange: (index: number, unitPrice: number | null) => void
  onPriceInput: (index: number, rawText: string) => void
  onDeadChange: (index: number, deadQuantity: number | null) => void
  onDeadInput: (index: number, rawText: string) => void
  onAddItem: () => void
  onDuplicateItem: (index: number) => void
  onRemoveItem: (index: number) => void
  onToggleAll: (checked: boolean) => void
  onApplyBulkSupplier: (supplierId: string) => void
}

const PRICE_SOURCE_TONE: Record<PriceSource, StatusBadgeTone> = {
  CUSTOMER: 'info',
  GENERAL: 'neutral',
  MANUAL: 'warning',
}

export function DynamicSaleItems({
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
  onDuplicateItem,
  onRemoveItem,
  onToggleAll,
  onApplyBulkSupplier,
}: DynamicSaleItemsProps) {
  const [bulkSupplierId, setBulkSupplierId] = React.useState<string | null>(
    null,
  )

  const selectedCount = items.filter((item) => item.selected).length
  const allSelected = items.length > 0 && selectedCount === items.length
  const someSelected = selectedCount > 0 && selectedCount < items.length

  const handleApplyBulk = () => {
    if (!bulkSupplierId || selectedCount === 0) return
    onApplyBulkSupplier(bulkSupplierId)
  }

  return (
    <section aria-labelledby="sale-items-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 id="sale-items-heading" className="text-section-title text-foreground">
            Danh sách hải sản
          </h2>
          <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground tabular-nums">
            {items.length} dòng
          </span>
        </div>

        {items.length > 0 ? (
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground select-none">
            <Checkbox
              aria-label="Chọn tất cả dòng hải sản"
              checked={
                allSelected ? true : someSelected ? 'indeterminate' : false
              }
              onCheckedChange={(checked) => onToggleAll(checked === true)}
              className="cursor-pointer"
            />
            <span>Chọn tất cả</span>
          </label>
        ) : null}
      </div>

      {errors.items ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {errors.items}
        </p>
      ) : null}

      <div className="space-y-3">
        {items.map((item, index) => {
          const sold = item.soldQuantity ?? 0
          const dead = item.deadQuantity ?? 0
          const net = netQuantity(sold, dead)
          const amount = lineAmount(net, item.unitPrice ?? 0)

          const seafoodError = errors[`items.${index}.seafoodId`]
          const supplierError = errors[`items.${index}.supplierId`]
          const soldError = errors[`items.${index}.soldQuantity`]
          const deadError =
            errors[`items.${index}.deadQuantity`] ??
            (invalidRawDeadKeys[item.key]
              ? 'Số lượng chết không hợp lệ'
              : undefined)
          const priceError =
            errors[`items.${index}.unitPrice`] ??
            (invalidRawPriceKeys[item.key] ? 'Đơn giá không hợp lệ' : undefined)

          return (
            <div
              key={item.key}
              className={cn(
                'rounded-xl border border-border bg-card p-4 transition-colors',
                item.selected && 'border-primary/50 bg-[var(--primary-light)]/15',
              )}
            >
              {/* Row header: checkbox, index, seafood, supplier, actions */}
              <div className="flex flex-col gap-3 border-b border-border pb-3 xl:flex-row xl:items-start">
                <div className="flex items-center justify-between gap-2 xl:pt-6">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      aria-label={`Chọn dòng ${index + 1}`}
                      checked={item.selected}
                      onCheckedChange={(checked) =>
                        onItemChange(index, { selected: checked === true })
                      }
                      className="cursor-pointer"
                    />
                    <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                      #{index + 1}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 xl:hidden">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Nhân bản dòng ${index + 1}`}
                      onClick={() => onDuplicateItem(index)}
                      className="cursor-pointer text-muted-foreground hover:text-foreground"
                    >
                      <Copy className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Xóa dòng ${index + 1}`}
                      onClick={() => onRemoveItem(index)}
                      className="cursor-pointer text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>

                <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor={`sale-item-${item.key}-seafood`}>
                      Hải sản <span className="text-destructive">*</span>
                    </Label>
                    <SeafoodCombobox
                      id={`sale-item-${item.key}-seafood`}
                      value={item.seafoodId}
                      onChange={(nextId) => onSeafoodChange(index, nextId)}
                      allowCreate
                      invalid={Boolean(seafoodError)}
                      placeholder="Chọn hải sản"
                    />
                    {seafoodError ? (
                      <p className="text-xs text-destructive">{seafoodError}</p>
                    ) : null}
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor={`sale-item-${item.key}-supplier`}>
                      Xưởng <span className="text-destructive">*</span>
                    </Label>
                    <SupplierCombobox
                      id={`sale-item-${item.key}-supplier`}
                      value={item.supplierId}
                      onChange={(nextId) =>
                        onItemChange(index, {
                          supplierId: nextId,
                          supplierAuto: false,
                        })
                      }
                      invalid={Boolean(supplierError)}
                      placeholder="Chọn xưởng"
                    />
                    {supplierError ? (
                      <p className="text-xs text-destructive">{supplierError}</p>
                    ) : null}
                  </div>
                </div>

                <div className="hidden shrink-0 items-center gap-1 pt-6 xl:flex">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Nhân bản dòng ${index + 1}`}
                    onClick={() => onDuplicateItem(index)}
                    className="cursor-pointer text-muted-foreground hover:text-foreground"
                  >
                    <Copy className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Xóa dòng ${index + 1}`}
                    onClick={() => onRemoveItem(index)}
                    className="cursor-pointer text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>

              {/* Row body: quantities, net, suggestion, actual price, line amount */}
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor={`sale-item-${item.key}-sold`}>
                    Số lượng bán <span className="text-destructive">*</span>
                  </Label>
                  <QuantityInput
                    id={`sale-item-${item.key}-sold`}
                    value={item.soldQuantity}
                    onChange={(kg) =>
                      onItemChange(index, { soldQuantity: kg })
                    }
                    invalid={Boolean(soldError)}
                    placeholder="0"
                  />
                  {soldError ? (
                    <p className="text-xs text-destructive">{soldError}</p>
                  ) : null}
                </div>

                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor={`sale-item-${item.key}-dead`}>
                    Số lượng chết
                  </Label>
                  <QuantityInput
                    id={`sale-item-${item.key}-dead`}
                    value={item.deadQuantity}
                    onChange={(kg) => onDeadChange(index, kg)}
                    onInput={(e) =>
                      onDeadInput(index, (e.target as HTMLInputElement).value)
                    }
                    invalid={Boolean(deadError)}
                    placeholder="0"
                  />
                  {deadError ? (
                    <p className="text-xs text-destructive">{deadError}</p>
                  ) : null}
                </div>

                <div className="min-w-0 space-y-1.5">
                  <span className="block text-sm leading-none font-medium text-muted-foreground">
                    Tính tiền (kg)
                  </span>
                  <div className="flex h-9 items-center justify-between rounded-md border border-border bg-muted/40 px-3 text-sm font-medium tabular-nums">
                    <span className="text-xs text-muted-foreground">Thực tính</span>
                    <span>{formatQuantity(net)}</span>
                  </div>
                </div>

                <div className="min-w-0 space-y-1.5">
                  <span className="block text-sm leading-none font-medium text-muted-foreground">
                    Giá gợi ý
                  </span>
                  <div className="flex min-h-9 flex-wrap items-center justify-between gap-1.5 rounded-md border border-border bg-muted/30 px-3 py-1.5">
                    {item.priceSource === 'CUSTOMER' ||
                    item.priceSource === 'GENERAL' ? (
                      <>
                        <span className="text-sm font-medium tabular-nums">
                          {item.suggestedPrice !== null
                            ? formatVnd(item.suggestedPrice)
                            : '—'}
                        </span>
                        <StatusBadge tone={PRICE_SOURCE_TONE[item.priceSource]}>
                          {labels.priceSource[item.priceSource]}
                        </StatusBadge>
                      </>
                    ) : item.priceSource === 'MANUAL' ? (
                      <>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {item.suggestedPrice !== null
                            ? `Gợi ý: ${formatVnd(item.suggestedPrice)}`
                            : 'Không có giá ngày'}
                        </span>
                        <StatusBadge tone={PRICE_SOURCE_TONE.MANUAL}>
                          {labels.priceSource.MANUAL}
                        </StatusBadge>
                      </>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Chưa có giá, nhập tay
                      </span>
                    )}
                  </div>
                </div>

                <div className="min-w-0 space-y-1.5 lg:col-span-2 xl:col-span-1">
                  <Label htmlFor={`sale-item-${item.key}-price`}>
                    Đơn giá bán <span className="text-destructive">*</span>
                  </Label>
                  <CurrencyInput
                    id={`sale-item-${item.key}-price`}
                    unit="thousand"
                    value={item.unitPrice}
                    onChange={(vnd) => onPriceChange(index, vnd)}
                    onInput={(e) =>
                      onPriceInput(index, (e.target as HTMLInputElement).value)
                    }
                    invalid={Boolean(priceError)}
                    placeholder="Nhập giá"
                  />
                  {priceError ? (
                    <p className="text-xs text-destructive">{priceError}</p>
                  ) : null}
                </div>

                <div className="min-w-0 space-y-1.5">
                  <span className="block text-sm leading-none font-medium text-muted-foreground">
                    Thành tiền
                  </span>
                  <div className="flex h-9 items-center justify-end rounded-md border border-border bg-muted/40 px-3 text-sm font-semibold text-foreground tabular-nums">
                    {formatVnd(amount)}
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Footer actions: Add item + Bulk supplier apply */}
      <div className="flex flex-col gap-3 rounded-xl border border-dashed border-border bg-card p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={onAddItem}
          className="w-full cursor-pointer sm:w-auto"
        >
          <Plus className="size-4" />
          <span>Thêm hải sản</span>
        </Button>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <div className="w-full sm:w-52" data-entry-skip>
            <SupplierCombobox
              value={bulkSupplierId}
              onChange={setBulkSupplierId}
              placeholder="Chọn xưởng áp dụng"
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            disabled={!bulkSupplierId || selectedCount === 0}
            onClick={handleApplyBulk}
            className="w-full cursor-pointer sm:w-auto"
          >
            <span>
              Áp dụng xưởng cho dòng đã chọn
              {selectedCount > 0 ? ` (${selectedCount})` : ''}
            </span>
          </Button>
        </div>
      </div>
    </section>
  )
}
