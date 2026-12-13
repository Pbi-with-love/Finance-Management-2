import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type StatusBadgeTone = 'neutral' | 'success' | 'warning' | 'error' | 'info'

export interface StatusBadgeProps {
  tone: StatusBadgeTone
  icon?: LucideIcon
  children: ReactNode
  className?: string
}

const TONE_CLASSES: Record<StatusBadgeTone, string> = {
  neutral: 'border-border bg-secondary text-secondary-foreground',
  success: 'border-transparent bg-[var(--success-bg)] text-[var(--success)]',
  warning: 'border-transparent bg-[var(--warning-bg)] text-[var(--warning)]',
  error:
    'border-transparent bg-[var(--destructive-bg)] text-[var(--destructive)]',
  info: 'border-transparent bg-[var(--info-bg)] text-[var(--info)]',
}

export function StatusBadge({
  tone,
  icon: Icon,
  children,
  className,
}: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        TONE_CLASSES[tone],
        className,
      )}
    >
      {Icon ? <Icon className="size-3.5 shrink-0" aria-hidden="true" /> : null}
      <span>{children}</span>
    </span>
  )
}
