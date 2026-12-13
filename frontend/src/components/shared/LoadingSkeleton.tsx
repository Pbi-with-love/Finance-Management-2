import { Skeleton } from '@/components/ui/skeleton'

export interface LoadingSkeletonProps {
  variant: 'table' | 'cards' | 'form'
  rows?: number
}

export function LoadingSkeleton({ variant, rows }: LoadingSkeletonProps) {
  const count = rows ?? (variant === 'cards' ? 4 : 5)

  if (variant === 'cards') {
    return (
      <div
        role="status"
        aria-label="Đang tải dữ liệu"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-3 rounded-xl border border-border bg-card p-4"
          >
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-7 w-32" />
            <Skeleton className="h-3 w-20" />
          </div>
        ))}
      </div>
    )
  }

  if (variant === 'form') {
    return (
      <div
        role="status"
        aria-label="Đang tải biểu mẫu"
        className="space-y-4 rounded-xl border border-border bg-card p-6"
      >
        {Array.from({ length: count }).map((_, idx) => (
          <div key={idx} className="space-y-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <div
      role="status"
      aria-label="Đang tải bảng dữ liệu"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex items-center gap-4 border-b border-border bg-muted/40 px-4 py-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-4 w-36" />
        <Skeleton className="ml-auto h-4 w-20" />
        <Skeleton className="h-4 w-24" />
      </div>
      <div className="divide-y divide-border">
        {Array.from({ length: count }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-4 px-4 py-3.5">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-44" />
            <Skeleton className="ml-auto h-4 w-16" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
    </div>
  )
}
