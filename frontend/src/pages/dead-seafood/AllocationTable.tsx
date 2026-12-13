import { Link } from 'react-router'
import { QuantityInput } from '@/components/shared/QuantityInput'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatDate, formatQuantity } from '@/lib/format'
import type { DeadRow } from './allocation'

export interface AllocationTableProps {
  rows: DeadRow[]
  quantities: Record<string, number | null>
  onQuantityChange: (saleItemId: string, quantity: number | null) => void
  byRow: Record<string, string>
  customerNames: Map<string, string>
}

export function AllocationTable({
  rows,
  quantities,
  onQuantityChange,
  byRow,
  customerNames,
}: AllocationTableProps) {
  if (rows.length === 0) {
    return null
  }

  return (
    <div>
      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Khách hàng
              </TableHead>
              <TableHead className="px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Mã phiếu
              </TableHead>
              <TableHead className="px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Ngày bán
              </TableHead>
              <TableHead className="px-3 text-right text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Còn lại
              </TableHead>
              <TableHead className="w-44 px-3 text-right text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Phân bổ
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const id = row.saleItem.id
              const customerName =
                customerNames.get(row.sale.customerId) ?? row.sale.customerId
              const error = byRow[id]
              const errorId = `alloc-desk-err-${id}`

              return (
                <TableRow key={id}>
                  <TableCell className="px-3 py-2.5 font-medium">
                    {customerName}
                  </TableCell>
                  <TableCell className="px-3 py-2.5">
                    <Link
                      to={`/sales/${row.sale.id}`}
                      className="rounded-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {row.sale.id}
                    </Link>
                  </TableCell>
                  <TableCell className="px-3 py-2.5 tabular-nums">
                    {formatDate(row.sale.saleDate)}
                  </TableCell>
                  <TableCell className="px-3 py-2.5 text-right tabular-nums">
                    {formatQuantity(row.remaining)}
                  </TableCell>
                  <TableCell className="px-3 py-2.5 align-top">
                    <div className="space-y-1">
                      <QuantityInput
                        id={`alloc-desk-${id}`}
                        aria-label={`Phân bổ cho ${row.sale.id} (${customerName})`}
                        value={quantities[id] ?? null}
                        onChange={(qty) => onQuantityChange(id, qty)}
                        invalid={Boolean(error)}
                        aria-describedby={error ? errorId : undefined}
                      />
                      {error ? (
                        <p id={errorId} className="text-xs text-destructive">
                          {error}
                        </p>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      {/* Mobile stacked cards */}
      <div className="space-y-3 md:hidden">
        {rows.map((row) => {
          const id = row.saleItem.id
          const customerName =
            customerNames.get(row.sale.customerId) ?? row.sale.customerId
          const error = byRow[id]
          const inputId = `alloc-mob-${id}`
          const errorId = `alloc-mob-err-${id}`

          return (
            <div
              key={id}
              className="space-y-2.5 rounded-xl border border-border bg-card p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {customerName}
                  </p>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                    <Link
                      to={`/sales/${row.sale.id}`}
                      className="rounded-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {row.sale.id}
                    </Link>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(row.sale.saleDate)}</span>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[11px] text-muted-foreground">Còn lại</p>
                  <p className="text-sm font-semibold tabular-nums">
                    {formatQuantity(row.remaining)}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={inputId} className="text-xs">
                  Phân bổ
                </Label>
                <QuantityInput
                  id={inputId}
                  value={quantities[id] ?? null}
                  onChange={(qty) => onQuantityChange(id, qty)}
                  invalid={Boolean(error)}
                  aria-describedby={error ? errorId : undefined}
                />
                {error ? (
                  <p id={errorId} className="text-xs text-destructive">
                    {error}
                  </p>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
