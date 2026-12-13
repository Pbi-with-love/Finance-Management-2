import { Fragment, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { EmptyState } from '@/components/shared/EmptyState'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { netQuantity, type DraftStatementLine } from '@/lib/calc'
import { formatDate, formatQuantity, formatVnd } from '@/lib/format'
import type { StatementType } from '@/mock/types'

export interface StatementPreviewProps {
  type: StatementType
  partyName: string
  startDate: string
  endDate: string
  lines: DraftStatementLine[]
  total: number
  renderTrace?: (line: DraftStatementLine) => ReactNode
}

function getLineKey(line: DraftStatementLine, index: number): string {
  return line.saleItemId ?? line.seafoodDeadId ?? `${line.transactionDate}-${index}`
}

export function StatementPreview({
  type,
  partyName,
  startDate,
  endDate,
  lines,
  total,
  renderTrace,
}: StatementPreviewProps) {
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(
    () => new Set(),
  )

  const isSupplier = type === 'SUPPLIER'
  const showTrace = isSupplier && Boolean(renderTrace)

  const title = isSupplier
    ? 'BẢNG KÊ ĐỐI SOÁT HÀNG CHẾT XƯỞNG'
    : 'BẢNG KÊ CÔNG NỢ KHÁCH HÀNG'
  const partyLabel = isSupplier ? 'Xưởng' : 'Khách hàng'
  const totalLabel = isSupplier
    ? 'Tổng tiền đối soát hàng chết'
    : 'Tổng tiền phải thanh toán'

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  return (
    <section
      aria-label={title}
      className="rounded-xl border border-border bg-card p-4 sm:p-6 print:border-0 print:p-0"
    >
      <header className="mb-4 border-b border-border pb-4">
        <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
          {title}
        </h2>
        <div className="mt-2 flex flex-col gap-1 text-sm text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6">
          <p>
            {partyLabel}:{' '}
            <span className="font-medium text-foreground">{partyName}</span>
          </p>
          <p className="tabular-nums">
            Kỳ đối soát:{' '}
            <span className="font-medium text-foreground">
              {formatDate(startDate)} – {formatDate(endDate)}
            </span>
          </p>
        </div>
      </header>

      {lines.length === 0 ? (
        <EmptyState title="Không có giao dịch trong kỳ đã chọn" />
      ) : (
        <>
          {/* Mobile compact cards (hidden on md+ and print) */}
          <div className="space-y-3 md:hidden print:hidden">
            {lines.map((line, index) => {
              const key = getLineKey(line, index)
              const isExpanded = expandedKeys.has(key)

              if (isSupplier) {
                return (
                  <div
                    key={key}
                    className="rounded-lg border border-border bg-background/40 p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-foreground">
                          {line.seafoodName}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          Ngày ghi nhận: {formatDate(line.transactionDate)}
                        </p>
                      </div>
                      <p className="shrink-0 font-semibold text-foreground tabular-nums">
                        {formatVnd(line.amount)}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                      <div>
                        SL chết:{' '}
                        <span className="font-medium text-foreground tabular-nums">
                          {formatQuantity(line.quantity)}
                        </span>
                      </div>
                      <div className="text-right">
                        Đơn giá:{' '}
                        <span className="font-medium text-foreground tabular-nums">
                          {formatVnd(line.unitPrice)}
                        </span>
                      </div>
                    </div>
                    {showTrace && renderTrace ? (
                      <div className="border-t border-border pt-2 print:hidden">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-expanded={isExpanded}
                          onClick={() => toggleExpand(key)}
                          className="h-7 cursor-pointer px-2 text-xs text-muted-foreground hover:text-foreground"
                        >
                          {isExpanded ? (
                            <ChevronDown className="size-3.5" />
                          ) : (
                            <ChevronRight className="size-3.5" />
                          )}
                          <span>
                            {isExpanded
                              ? 'Ẩn đơn khách liên kết'
                              : 'Xem đơn khách liên kết'}
                          </span>
                        </Button>
                        {isExpanded ? (
                          <div className="mt-2 rounded-md bg-muted/40 p-2.5 text-xs">
                            {renderTrace(line)}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                )
              }

              const net = netQuantity(line.quantity, line.deadQuantity)
              return (
                <div
                  key={key}
                  className="rounded-lg border border-border bg-background/40 p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">
                        {line.seafoodName}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Ngày bán: {formatDate(line.transactionDate)}
                      </p>
                    </div>
                    <p className="shrink-0 font-semibold text-foreground tabular-nums">
                      {formatVnd(line.amount)}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <div>
                      SL bán:{' '}
                      <span className="font-medium text-foreground tabular-nums">
                        {formatQuantity(line.quantity)}
                      </span>
                    </div>
                    <div className="text-right">
                      SL chết:{' '}
                      <span className="font-medium text-foreground tabular-nums">
                        {formatQuantity(line.deadQuantity)}
                      </span>
                    </div>
                    <div>
                      SL tính tiền:{' '}
                      <span className="font-medium text-foreground tabular-nums">
                        {formatQuantity(net)}
                      </span>
                    </div>
                    <div className="text-right">
                      Đơn giá:{' '}
                      <span className="font-medium text-foreground tabular-nums">
                        {formatVnd(line.unitPrice)}
                      </span>
                    </div>
                  </div>
                </div>
              )
            })}

            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3.5 py-3">
              <span className="text-sm font-semibold text-foreground">
                {totalLabel}
              </span>
              <span className="text-base font-semibold text-primary tabular-nums">
                {formatVnd(total)}
              </span>
            </div>
          </div>

          {/* Desktop & Print table */}
          <div className="hidden overflow-hidden rounded-lg border border-border md:block print:block print:rounded-none">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  {showTrace ? (
                    <TableHead className="w-10 px-2 print:hidden" />
                  ) : null}
                  {isSupplier ? (
                    <>
                      <TableHead className="px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        Ngày ghi nhận
                      </TableHead>
                      <TableHead className="px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        Hải sản
                      </TableHead>
                      <TableHead className="px-3 text-right text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        SL chết
                      </TableHead>
                      <TableHead className="px-3 text-right text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        Đơn giá đối soát
                      </TableHead>
                      <TableHead className="px-3 text-right text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        Thành tiền
                      </TableHead>
                    </>
                  ) : (
                    <>
                      <TableHead className="px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        Ngày bán
                      </TableHead>
                      <TableHead className="px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        Hải sản
                      </TableHead>
                      <TableHead className="px-3 text-right text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        SL bán
                      </TableHead>
                      <TableHead className="px-3 text-right text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        SL chết
                      </TableHead>
                      <TableHead className="px-3 text-right text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        SL tính tiền
                      </TableHead>
                      <TableHead className="px-3 text-right text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        Đơn giá
                      </TableHead>
                      <TableHead className="px-3 text-right text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        Thành tiền
                      </TableHead>
                    </>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.map((line, index) => {
                  const key = getLineKey(line, index)
                  const isExpanded = expandedKeys.has(key)

                  if (isSupplier) {
                    return (
                      <Fragment key={key}>
                        <TableRow>
                          {showTrace ? (
                            <TableCell className="w-10 px-2 print:hidden">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-expanded={isExpanded}
                                aria-label={
                                  isExpanded
                                    ? 'Thu gọn đối chiếu đơn khách'
                                    : 'Xem đối chiếu đơn khách'
                                }
                                onClick={() => toggleExpand(key)}
                                className="cursor-pointer"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="size-4" />
                                ) : (
                                  <ChevronRight className="size-4" />
                                )}
                              </Button>
                            </TableCell>
                          ) : null}
                          <TableCell className="px-3 py-2.5 tabular-nums">
                            {formatDate(line.transactionDate)}
                          </TableCell>
                          <TableCell className="px-3 py-2.5 font-medium">
                            {line.seafoodName}
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-right tabular-nums">
                            {formatQuantity(line.quantity)}
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-right tabular-nums">
                            {formatVnd(line.unitPrice)}
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-right font-medium tabular-nums">
                            {formatVnd(line.amount)}
                          </TableCell>
                        </TableRow>
                        {showTrace && isExpanded && renderTrace ? (
                          <TableRow className="bg-muted/25 hover:bg-muted/25 print:hidden">
                            <TableCell colSpan={6} className="p-3.5">
                              {renderTrace(line)}
                            </TableCell>
                          </TableRow>
                        ) : null}
                      </Fragment>
                    )
                  }

                  const net = netQuantity(line.quantity, line.deadQuantity)
                  return (
                    <TableRow key={key}>
                      <TableCell className="px-3 py-2.5 tabular-nums">
                        {formatDate(line.transactionDate)}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 font-medium">
                        {line.seafoodName}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right tabular-nums">
                        {formatQuantity(line.quantity)}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right tabular-nums">
                        {formatQuantity(line.deadQuantity)}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right font-medium tabular-nums">
                        {formatQuantity(net)}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right tabular-nums">
                        {formatVnd(line.unitPrice)}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right font-medium tabular-nums">
                        {formatVnd(line.amount)}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
              <TableFooter>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  {showTrace ? <TableCell className="print:hidden" /> : null}
                  <TableCell
                    colSpan={isSupplier ? 4 : 6}
                    className="px-3 py-3 text-right font-semibold text-foreground"
                  >
                    {totalLabel}
                  </TableCell>
                  <TableCell className="px-3 py-3 text-right text-base font-semibold text-primary tabular-nums">
                    {formatVnd(total)}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        </>
      )}
    </section>
  )
}
