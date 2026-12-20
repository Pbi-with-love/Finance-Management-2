import { ChevronRight } from 'lucide-react'
import { CurrencyInput } from '@/components/shared/CurrencyInput'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Label } from '@/components/ui/label'
import {
  formatDate,
  formatPriceThousands,
  formatQuantity,
  formatVnd,
} from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Statement } from '@/mock/types'
import type { DeadTree as DeadTreeData, DeadTreePrices } from './deadTree.ts'

export interface DeadTreeProps {
  tree: DeadTreeData
  prices: DeadTreePrices
  onPriceChange: (
    supplierId: string,
    seafoodId: string,
    vnd: number | null,
  ) => void
  hasDateRange: boolean
  overlapBySupplier: Record<string, Statement | null>
  onCreateStatement: (supplierId: string) => void
}

export function DeadTree({
  tree,
  prices,
  onPriceChange,
  hasDateRange,
  overlapBySupplier,
  onCreateStatement,
}: DeadTreeProps) {
  return (
    <div className="space-y-4">
      {tree.suppliers.map((supplier) => {
        const missingRangeOrPrice = !hasDateRange || supplier.total === null
        const overlap = hasDateRange
          ? (overlapBySupplier[supplier.supplierId] ?? null)
          : null
        const canCreate = !missingRangeOrPrice && !overlap

        return (
          <Collapsible
            key={supplier.supplierId}
            defaultOpen
            className="overflow-hidden rounded-xl border border-border bg-card"
          >
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="group flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-data-[state=open]:rotate-90"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 truncate text-base font-semibold text-foreground">
                    {supplier.name}
                  </span>
                </span>
                <span
                  className={cn(
                    'shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums sm:text-base',
                    supplier.total === null
                      ? 'text-muted-foreground'
                      : 'text-primary',
                  )}
                >
                  Tổng{' '}
                  {supplier.total === null
                    ? 'Chưa đủ giá'
                    : formatVnd(supplier.total)}
                </span>
              </button>
            </CollapsibleTrigger>

            <CollapsibleContent>
              <div className="border-t border-border bg-muted/20 px-4 py-3">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end lg:gap-3">
                    {supplier.seafood.map((sf) => {
                      const inputId = `dead-price-${supplier.supplierId}-${sf.seafoodId}`
                      return (
                        <div
                          key={sf.seafoodId}
                          className="min-w-0 space-y-1 lg:w-56"
                        >
                          <Label
                            htmlFor={inputId}
                            className="text-xs font-medium text-muted-foreground"
                          >
                            {sf.name}
                          </Label>
                          <CurrencyInput
                            id={inputId}
                            unit="thousand"
                            value={
                              prices[supplier.supplierId]?.[sf.seafoodId] ?? null
                            }
                            onChange={(vnd) =>
                              onPriceChange(
                                supplier.supplierId,
                                sf.seafoodId,
                                vnd,
                              )
                            }
                            placeholder="Nhập giá"
                          />
                        </div>
                      )
                    })}
                  </div>

                  <div className="flex flex-col items-stretch gap-1.5 sm:items-end lg:shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      disabled={!canCreate}
                      onClick={() => onCreateStatement(supplier.supplierId)}
                      className="cursor-pointer"
                    >
                      Tạo bảng kê xưởng
                    </Button>
                    {!canCreate ? (
                      <p className="text-xs text-muted-foreground tabular-nums sm:text-right">
                        {missingRangeOrPrice
                          ? 'Chọn khoảng ngày và nhập đủ giá để tạo bảng kê'
                          : overlap
                            ? `Kỳ bảng kê trùng với ${overlap.id} (${formatDate(overlap.startDate)} – ${formatDate(overlap.endDate)})`
                            : null}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>

              {supplier.days.map((day) => (
                <Collapsible
                  key={day.date}
                  defaultOpen
                  className="border-t border-border"
                >
                  <CollapsibleTrigger asChild>
                    <button
                      type="button"
                      className="group flex min-h-10 w-full cursor-pointer items-center justify-between gap-3 py-2.5 pr-4 pl-5 text-left transition-colors hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset lg:pl-8"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <ChevronRight
                          className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-data-[state=open]:rotate-90"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-semibold text-foreground tabular-nums">
                          {formatDate(day.date)}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-medium whitespace-nowrap text-muted-foreground tabular-nums">
                        Cộng{' '}
                        {day.total === null
                          ? 'Chưa đủ giá'
                          : formatVnd(day.total)}
                      </span>
                    </button>
                  </CollapsibleTrigger>

                  <CollapsibleContent className="pr-4 pb-3 pl-7 lg:pl-14">
                    {day.customers.map((customer) => (
                      <div
                        key={customer.customerId}
                        className="grid grid-cols-1 gap-1 border-t border-dashed border-border py-2 first:border-t-0 lg:grid-cols-[180px_1fr] lg:items-baseline lg:gap-x-4"
                      >
                        <div className="text-sm font-medium text-foreground">
                          {customer.name}
                        </div>

                        <div className="min-w-0 space-y-1">
                          {customer.lines.map((line) => (
                            <div
                              key={line.saleItemId}
                              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm tabular-nums"
                            >
                              <span className="min-w-0">
                                <span className="font-medium text-foreground">
                                  {formatQuantity(line.quantity)}{' '}
                                  {line.seafoodName}
                                </span>
                                {line.unitPrice !== null ? (
                                  <>
                                    {' '}
                                    <span className="text-muted-foreground">
                                      × {formatPriceThousands(line.unitPrice)}{' '}
                                      nghìn/kg
                                    </span>
                                  </>
                                ) : null}
                              </span>
                              <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
                                <span className="text-muted-foreground">=</span>{' '}
                                <span
                                  className={
                                    line.amount !== null
                                      ? 'font-semibold text-foreground'
                                      : 'font-medium text-muted-foreground'
                                  }
                                >
                                  {line.amount !== null
                                    ? formatVnd(line.amount)
                                    : '—'}
                                </span>{' '}
                                <span className="rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">
                                  {line.saleId}
                                </span>
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </CollapsibleContent>
                </Collapsible>
              ))}
            </CollapsibleContent>
          </Collapsible>
        )
      })}
    </div>
  )
}
