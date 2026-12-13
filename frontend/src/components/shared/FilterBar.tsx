import type { ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface FilterBarProps {
  children: ReactNode
  onReset?: () => void
  className?: string
}

export function FilterBar({ children, onReset, className }: FilterBarProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3 sm:flex-row sm:flex-wrap sm:items-center [&>*]:w-full sm:[&>*]:w-auto',
        className,
      )}
    >
      {children}
      {onReset ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onReset}
          className="cursor-pointer text-muted-foreground hover:text-foreground sm:ml-auto"
        >
          <RotateCcw className="size-3.5" />
          <span>Xóa lọc</span>
        </Button>
      ) : null}
    </div>
  )
}
