import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type FinancialSummaryTone =
  | 'default'
  | 'success'
  | 'warning'
  | 'error'
  | 'info'

export interface FinancialSummaryItem {
  label: string
  value: ReactNode
  hint?: string
  tone?: FinancialSummaryTone
}

export interface FinancialSummaryProps {
  items: FinancialSummaryItem[]
  layout?: 'grid' | 'stack'
  className?: string
}

const TONE_TEXT: Record<FinancialSummaryTone, string> = {
  default: 'text-foreground',
  success: 'text-[var(--success)]',
  warning: 'text-[var(--warning)]',
  error: 'text-[var(--destructive)]',
  info: 'text-[var(--info)]',
}

export function FinancialSummary({
  items,
  layout = 'grid',
  className,
}: FinancialSummaryProps) {
  if (layout === 'stack') {
    return (
      <div
        className={cn(
          'divide-y divide-border rounded-xl border border-border bg-card',
          className,
        )}
      >
        {items.map((item, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-4 px-4 py-3"
          >
            <div className="min-w-0">
              <div className="text-sm text-muted-foreground">{item.label}</div>
              {item.hint ? (
                <div className="text-xs text-muted-foreground/80">
                  {item.hint}
                </div>
              ) : null}
            </div>
            <div
              className={cn(
                'shrink-0 text-right text-sm font-semibold tabular-nums',
                TONE_TEXT[item.tone ?? 'default'],
              )}
            >
              {item.value}
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4',
        className,
      )}
    >
      {items.map((item, idx) => (
        <div
          key={idx}
          className="space-y-1.5 rounded-xl border border-border bg-card p-4"
        >
          <p className="text-xs font-medium text-muted-foreground">
            {item.label}
          </p>
          <div
            className={cn(
              'text-metric tabular-nums',
              TONE_TEXT[item.tone ?? 'default'],
            )}
          >
            {item.value}
          </div>
          {item.hint ? (
            <p className="text-xs text-muted-foreground">{item.hint}</p>
          ) : null}
        </div>
      ))}
    </div>
  )
}
