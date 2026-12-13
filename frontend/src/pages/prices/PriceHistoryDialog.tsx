import { useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { addDays, formatDate, formatVnd, labels } from '@/lib/format'
import type { DailyPrice, Seafood } from '@/mock/types'

export interface PriceHistoryDialogProps {
  seafood: Seafood | null
  onClose: () => void
  selectedDate: string
  dailyPrices: DailyPrice[]
}

export function PriceHistoryDialog({
  seafood,
  onClose,
  selectedDate,
  dailyPrices,
}: PriceHistoryDialogProps) {
  const historyRows = useMemo(() => {
    if (!seafood) return []
    const byDate = new Map<string, number>()
    for (const row of dailyPrices) {
      if (row.seafoodId === seafood.id && row.customerId === null) {
        byDate.set(row.priceDate, row.unitPrice)
      }
    }
    return Array.from({ length: 14 }, (_, idx) => {
      const date = addDays(selectedDate, -idx)
      return {
        date,
        unitPrice: byDate.get(date) ?? null,
      }
    })
  }, [seafood, selectedDate, dailyPrices])

  return (
    <Dialog
      open={seafood !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Lịch sử giá — {seafood?.name ?? ''}
          </DialogTitle>
          <DialogDescription>
            {seafood ? `${labels.category[seafood.category]} · ` : ''}
            Giá bán chung 14 ngày đến {formatDate(selectedDate)}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] overflow-y-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="px-4">Ngày</TableHead>
                <TableHead className="px-4 text-right">Giá bán chung</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {historyRows.map((row, idx) => (
                <TableRow key={row.date}>
                  <TableCell className="px-4 py-2.5 tabular-nums">
                    <span className={idx === 0 ? 'font-medium' : ''}>
                      {formatDate(row.date)}
                    </span>
                  </TableCell>
                  <TableCell className="px-4 py-2.5 text-right tabular-nums">
                    {row.unitPrice !== null ? (
                      <span className="font-medium text-foreground">
                        {formatVnd(row.unitPrice)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Chưa có giá</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  )
}
