import { useMemo, useRef } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  Check,
  History,
  Pencil,
} from 'lucide-react'
import { CurrencyInput } from '@/components/shared/CurrencyInput'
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
import { previousDailyPrice } from '@/lib/calc'
import { formatDate, formatVnd, labels } from '@/lib/format'
import type { DailyPrice, Seafood } from '@/mock/types'
import {
  formatUpdatedAt,
  getRowInputState,
  PriceDiff,
  priceKey,
} from './priceUtils'

export interface EditablePriceTableProps {
  seafoodList: Seafood[]
  dailyPrices: DailyPrice[]
  selectedDate: string
  drafts: Record<string, number>
  rawTexts: Record<string, string>
  clearedKeys: Set<string>
  onPriceChange: (key: string, savedPrice: number | null, vnd: number | null) => void
  onRawInput: (key: string, raw: string) => void
  onBlurEmpty: (key: string, raw: string) => void
  onOpenHistory: (seafood: Seafood) => void
}

function renderGeneralStatusBadge(params: {
  isInvalid: boolean
  hasDraft: boolean
  savedPrice: number | null
  prevPrice: number | null
}) {
  if (params.isInvalid) {
    return (
      <StatusBadge tone="error" icon={AlertCircle}>
        Không hợp lệ
      </StatusBadge>
    )
  }
  if (params.hasDraft) {
    return (
      <StatusBadge tone="warning" icon={Pencil}>
        Chưa lưu
      </StatusBadge>
    )
  }
  if (params.savedPrice === null) {
    return (
      <StatusBadge tone="warning" icon={AlertTriangle}>
        Chưa có giá
      </StatusBadge>
    )
  }
  if (params.prevPrice !== null && params.savedPrice !== params.prevPrice) {
    return (
      <StatusBadge tone="info" icon={ArrowUpDown}>
        Đổi giá
      </StatusBadge>
    )
  }
  return (
    <StatusBadge tone="success" icon={Check}>
      Giữ giá
    </StatusBadge>
  )
}

export function EditablePriceTable({
  seafoodList,
  dailyPrices,
  selectedDate,
  drafts,
  rawTexts,
  clearedKeys,
  onPriceChange,
  onRawInput,
  onBlurEmpty,
  onOpenHistory,
}: EditablePriceTableProps) {
  const desktopInputRefs = useRef<Array<HTMLInputElement | null>>([])
  const mobileInputRefs = useRef<Array<HTMLInputElement | null>>([])

  const savedMap = useMemo(() => {
    const map = new Map<string, DailyPrice>()
    for (const row of dailyPrices) {
      if (row.customerId === null && row.priceDate === selectedDate) {
        map.set(row.seafoodId, row)
      }
    }
    return map
  }, [dailyPrices, selectedDate])

  const rows = useMemo(() => {
    return seafoodList.map((sf) => {
      const key = priceKey(sf.id, null)
      const savedRow = savedMap.get(sf.id) ?? null
      const savedPrice = savedRow ? savedRow.unitPrice : null
      const prevRow = previousDailyPrice(dailyPrices, {
        seafoodId: sf.id,
        customerId: null,
        before: selectedDate,
      })
      const inputState = getRowInputState(
        key,
        savedPrice,
        drafts,
        rawTexts,
        clearedKeys,
      )
      return {
        seafood: sf,
        key,
        savedRow,
        savedPrice,
        prevRow,
        ...inputState,
      }
    })
  }, [
    seafoodList,
    savedMap,
    dailyPrices,
    selectedDate,
    drafts,
    rawTexts,
    clearedKeys,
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
    <>
      <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="px-4">Hải sản</TableHead>
              <TableHead className="px-4 text-right">Giá gần nhất</TableHead>
              <TableHead className="px-4 text-right">Giá hôm nay</TableHead>
              <TableHead className="px-4 text-right">Chênh lệch</TableHead>
              <TableHead className="px-4">Trạng thái</TableHead>
              <TableHead className="px-4">Cập nhật</TableHead>
              <TableHead className="w-16 px-4 text-center">Lịch sử</TableHead>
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
                <TableCell className="px-4 py-3 text-right">
                  {row.prevRow ? (
                    <div>
                      <div className="font-medium text-foreground tabular-nums">
                        {formatVnd(row.prevRow.unitPrice)}
                      </div>
                      <div className="text-xs text-muted-foreground tabular-nums">
                        {formatDate(row.prevRow.priceDate)}
                      </div>
                    </div>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="px-4 py-3">
                  <div className="ml-auto w-48">
                    <CurrencyInput
                      key={`${selectedDate}|${row.key}`}
                      ref={(el) => {
                        desktopInputRefs.current[idx] = el
                      }}
                      id={`general-price-${row.seafood.id}`}
                      aria-label={`Giá hôm nay ${row.seafood.name}`}
                      unit="thousand"
                      value={row.inputValue}
                      invalid={row.isInvalid}
                      placeholder="Nhập giá"
                      onInput={(e) =>
                        onRawInput(row.key, e.currentTarget.value)
                      }
                      onChange={(vnd) =>
                        onPriceChange(row.key, row.savedPrice, vnd)
                      }
                      onBlur={(e) =>
                        onBlurEmpty(row.key, e.currentTarget.value)
                      }
                      onKeyDown={(e) => handleKeyDown(desktopInputRefs, idx, e)}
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
                <TableCell className="px-4 py-3 text-right">
                  <PriceDiff
                    current={row.effectivePrice}
                    reference={row.prevRow?.unitPrice ?? null}
                  />
                </TableCell>
                <TableCell className="px-4 py-3">
                  {renderGeneralStatusBadge({
                    isInvalid: row.isInvalid,
                    hasDraft: row.hasDraft,
                    savedPrice: row.savedPrice,
                    prevPrice: row.prevRow?.unitPrice ?? null,
                  })}
                </TableCell>
                <TableCell className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                  {formatUpdatedAt(row.savedRow?.updatedAt)}
                </TableCell>
                <TableCell className="px-4 py-3 text-center">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="cursor-pointer"
                    aria-label={`Lịch sử giá ${row.seafood.name}`}
                    onClick={() => onOpenHistory(row.seafood)}
                  >
                    <History className="size-4" aria-hidden="true" />
                  </Button>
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
              <div className="flex shrink-0 items-center gap-1.5">
                {renderGeneralStatusBadge({
                  isInvalid: row.isInvalid,
                  hasDraft: row.hasDraft,
                  savedPrice: row.savedPrice,
                  prevPrice: row.prevRow?.unitPrice ?? null,
                })}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 cursor-pointer"
                  aria-label={`Lịch sử giá ${row.seafood.name}`}
                  onClick={() => onOpenHistory(row.seafood)}
                >
                  <History className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`mobile-general-price-${row.seafood.id}`}>
                Giá hôm nay
              </Label>
              <CurrencyInput
                key={`mobile|${selectedDate}|${row.key}`}
                ref={(el) => {
                  mobileInputRefs.current[idx] = el
                }}
                id={`mobile-general-price-${row.seafood.id}`}
                unit="thousand"
                value={row.inputValue}
                invalid={row.isInvalid}
                placeholder="Nhập giá"
                onInput={(e) => onRawInput(row.key, e.currentTarget.value)}
                onChange={(vnd) => onPriceChange(row.key, row.savedPrice, vnd)}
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
                <div className="text-muted-foreground">Giá gần nhất</div>
                {row.prevRow ? (
                  <div className="mt-0.5 font-medium text-foreground tabular-nums">
                    {formatVnd(row.prevRow.unitPrice)}{' '}
                    <span className="font-normal text-muted-foreground">
                      ({formatDate(row.prevRow.priceDate)})
                    </span>
                  </div>
                ) : (
                  <div className="mt-0.5 text-muted-foreground">—</div>
                )}
              </div>
              <div className="text-right">
                <div className="text-muted-foreground">Chênh lệch</div>
                <div className="mt-0.5 flex justify-end">
                  <PriceDiff
                    current={row.effectivePrice}
                    reference={row.prevRow?.unitPrice ?? null}
                  />
                </div>
              </div>
              <div className="col-span-2 flex items-center justify-between text-muted-foreground">
                <span>Cập nhật</span>
                <span className="tabular-nums">
                  {formatUpdatedAt(row.savedRow?.updatedAt)}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
