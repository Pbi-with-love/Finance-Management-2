import { useEffect, useMemo, useState } from 'react'
import { Copy } from 'lucide-react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { DatePicker } from '@/components/shared/DatePicker'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { addDays, formatDate } from '@/lib/format'
import type { DailyPrice } from '@/mock/types'
import { copyPrices } from './copyPrices'

export interface CopyPricesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedDate: string
  dailyPrices: DailyPrice[]
  onApplyCopy: (params: {
    destDate: string
    overwrite: boolean
    copiedRows: Omit<DailyPrice, 'updatedAt'>[]
  }) => void
}

export function CopyPricesDialog({
  open,
  onOpenChange,
  selectedDate,
  dailyPrices,
  onApplyCopy,
}: CopyPricesDialogProps) {
  const [sourceDate, setSourceDate] = useState<string>(() =>
    addDays(selectedDate, -1),
  )
  const [destDate, setDestDate] = useState<string>(selectedDate)
  const [overwrite, setOverwrite] = useState(false)
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false)

  useEffect(() => {
    if (open) {
      setSourceDate(addDays(selectedDate, -1))
      setDestDate(selectedDate)
      setOverwrite(false)
      setConfirmOverwriteOpen(false)
    }
  }, [open, selectedDate])

  const sourceCount = useMemo(
    () => dailyPrices.filter((p) => p.priceDate === sourceDate).length,
    [dailyPrices, sourceDate],
  )

  const preview = useMemo(
    () => copyPrices(dailyPrices, sourceDate, destDate, false),
    [dailyPrices, sourceDate, destDate],
  )

  const conflicts = preview.conflicts
  const sameDate = sourceDate === destDate
  const canCopy = !sameDate && sourceCount > 0

  const executeCopy = (shouldOverwrite: boolean) => {
    const { result } = copyPrices(
      dailyPrices,
      sourceDate,
      destDate,
      shouldOverwrite,
    )
    onApplyCopy({
      destDate,
      overwrite: shouldOverwrite,
      copiedRows: result,
    })
    setConfirmOverwriteOpen(false)
    onOpenChange(false)
  }

  const handleSubmit = () => {
    if (!canCopy) return
    if (overwrite && conflicts > 0) {
      setConfirmOverwriteOpen(true)
      return
    }
    executeCopy(overwrite)
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Sao chép bảng giá</DialogTitle>
            <DialogDescription>
              Sao chép giá chung và giá riêng khách hàng từ ngày nguồn sang ngày
              đích dưới dạng bản nháp. Dữ liệu chỉ lưu khi bạn bấm &quot;Lưu tất
              cả&quot;.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="copy-source-date">Ngày nguồn</Label>
              <DatePicker
                id="copy-source-date"
                value={sourceDate}
                onChange={(d) => {
                  if (d) {
                    setSourceDate(d)
                    setOverwrite(false)
                  }
                }}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="copy-dest-date">Ngày đích</Label>
              <DatePicker
                id="copy-dest-date"
                value={destDate}
                onChange={(d) => {
                  if (d) {
                    setDestDate(d)
                    setOverwrite(false)
                  }
                }}
              />
            </div>

            <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
              {sameDate ? (
                <span>Ngày nguồn và ngày đích đang trùng nhau.</span>
              ) : sourceCount === 0 ? (
                <span>
                  Không có giá nào được lưu ở ngày {formatDate(sourceDate)}.
                </span>
              ) : (
                <span>
                  Tìm thấy{' '}
                  <strong className="font-medium text-foreground tabular-nums">
                    {sourceCount}
                  </strong>{' '}
                  mức giá từ ngày {formatDate(sourceDate)}
                  {conflicts > 0
                    ? ` (${conflicts} giá đã có ở ngày ${formatDate(destDate)}).`
                    : '.'}
                </span>
              )}
            </div>

            {!sameDate && sourceCount > 0 && conflicts > 0 ? (
              <div className="flex items-center gap-2.5 pt-1">
                <Checkbox
                  id="copy-overwrite"
                  checked={overwrite}
                  onCheckedChange={(checked) => setOverwrite(checked === true)}
                />
                <Label
                  htmlFor="copy-overwrite"
                  className="cursor-pointer font-normal"
                >
                  Ghi đè {conflicts} giá đã có
                </Label>
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="cursor-pointer"
              onClick={() => onOpenChange(false)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              className="cursor-pointer"
              disabled={!canCopy}
              onClick={handleSubmit}
            >
              <Copy className="size-4" aria-hidden="true" />
              Sao chép
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmOverwriteOpen}
        onOpenChange={setConfirmOverwriteOpen}
        title="Xác nhận ghi đè giá?"
        description={`Thao tác này sẽ ghi đè ${conflicts} mức giá đã có ở ngày ${formatDate(destDate)} vào bản nháp.`}
        confirmLabel="Ghi đè"
        tone="destructive"
        onConfirm={() => executeCopy(true)}
      />
    </>
  )
}
