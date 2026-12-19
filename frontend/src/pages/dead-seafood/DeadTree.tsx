import { ChevronRight } from 'lucide-react'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  formatDate,
  formatPriceThousands,
  formatQuantity,
  formatVnd,
} from '@/lib/format'
import type { DeadTree as DeadTreeData } from './deadTree.ts'

export interface DeadTreeProps {
  tree: DeadTreeData
}

export function DeadTree({ tree }: DeadTreeProps) {
  return (
    <div className="space-y-4">
      {tree.suppliers.map((supplier) => (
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
              <span className="shrink-0 text-sm font-semibold whitespace-nowrap text-primary tabular-nums sm:text-base">
                Tổng {formatVnd(supplier.total)}
              </span>
            </button>
          </CollapsibleTrigger>

          <CollapsibleContent>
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
                      Cộng {formatVnd(day.total)}
                    </span>
                  </button>
                </CollapsibleTrigger>

                <CollapsibleContent className="pr-4 pb-3 pl-7 lg:pl-14">
                  {day.customers.map((customer) => (
                    <div
                      key={customer.customerId ?? '__manual__'}
                      className="grid grid-cols-1 gap-1 border-t border-dashed border-border py-2 first:border-t-0 lg:grid-cols-[180px_1fr] lg:items-baseline lg:gap-x-4"
                    >
                      <div
                        className={
                          customer.customerId === null
                            ? 'text-sm text-muted-foreground italic'
                            : 'text-sm font-medium text-foreground'
                        }
                      >
                        {customer.name}
                      </div>

                      <div className="min-w-0 space-y-1">
                        {customer.lines.map((line, idx) => (
                          <div
                            key={`${line.recordId}-${idx}`}
                            className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm tabular-nums"
                          >
                            <span className="min-w-0">
                              <span className="font-medium text-foreground">
                                {formatQuantity(line.quantity)}{' '}
                                {line.seafoodName}
                              </span>{' '}
                              <span className="text-muted-foreground">
                                × {formatPriceThousands(line.unitPrice)}{' '}
                                nghìn/kg
                              </span>
                            </span>
                            <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
                              <span className="text-muted-foreground">=</span>{' '}
                              <span className="font-semibold text-foreground">
                                {formatVnd(line.amount)}
                              </span>{' '}
                              <span className="rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">
                                {line.recordId}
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
      ))}
    </div>
  )
}
