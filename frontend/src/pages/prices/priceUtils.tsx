import { Minus, TrendingDown, TrendingUp } from 'lucide-react'
import { formatDate, formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'

export function priceKey(seafoodId: string, customerId: string | null): string {
  return `${seafoodId}|${customerId ?? ''}`
}

export function formatUpdatedAt(iso: string | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  const parts = formatter.formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? ''
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`
}

export interface RowInputState {
  hasDraft: boolean
  inputValue: number | null
  effectivePrice: number | null
  isInvalid: boolean
}

export function getRowInputState(
  key: string,
  savedPrice: number | null,
  drafts: Record<string, number>,
  rawTexts: Record<string, string>,
  clearedKeys: Set<string>,
): RowInputState {
  const hasDraft = Object.prototype.hasOwnProperty.call(drafts, key)
  const isCleared = clearedKeys.has(key)
  const inputValue = hasDraft ? drafts[key] : isCleared ? null : savedPrice
  const rawText = rawTexts[key] ?? ''
  const isInvalid = rawText.trim() !== '' && inputValue === null
  return {
    hasDraft,
    inputValue,
    effectivePrice: inputValue,
    isInvalid,
  }
}

export function PriceDiff({
  current,
  reference,
  className,
}: {
  current: number | null
  reference: number | null
  className?: string
}) {
  if (current === null || reference === null) {
    return <span className={cn('text-muted-foreground', className)}>—</span>
  }
  const diff = current - reference
  if (diff > 0) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1 font-medium text-[var(--info)] tabular-nums',
          className,
        )}
      >
        <TrendingUp className="size-3.5 shrink-0" aria-hidden="true" />
        <span>+{formatVnd(diff)}</span>
      </span>
    )
  }
  if (diff < 0) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1 font-medium text-[var(--warning)] tabular-nums',
          className,
        )}
      >
        <TrendingDown className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{formatVnd(diff)}</span>
      </span>
    )
  }
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-muted-foreground tabular-nums',
        className,
      )}
    >
      <Minus className="size-3.5 shrink-0" aria-hidden="true" />
      <span>0 ₫</span>
    </span>
  )
}

export function formatShortPriceRef(
  unitPrice: number,
  priceDate: string,
): { priceText: string; dateText: string } {
  return {
    priceText: formatVnd(unitPrice),
    dateText: formatDate(priceDate),
  }
}
