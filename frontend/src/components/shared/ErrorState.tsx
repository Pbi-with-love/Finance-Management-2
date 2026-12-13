import { AlertCircle, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'

export interface ErrorStateProps {
  title?: string
  description?: string
  onRetry?: () => void
}

export function ErrorState({
  title = 'Không tải được dữ liệu',
  description = 'Kiểm tra kết nối mạng rồi thử lại',
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-3 rounded-xl border border-destructive/30 bg-card px-6 py-12 text-center"
    >
      <div className="flex size-11 items-center justify-center rounded-full bg-[var(--destructive-bg)] text-[var(--destructive)]">
        <AlertCircle className="size-5" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <p className="text-card-title text-foreground">{title}</p>
        <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      </div>
      {onRetry ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="mt-1 cursor-pointer"
        >
          <RotateCcw className="size-4" />
          Thử lại
        </Button>
      ) : null}
    </div>
  )
}
