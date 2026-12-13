import { useNavigate } from 'react-router'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton'
import { PageHeader } from '@/components/shared/PageHeader'
import { useDemoState } from '@/mock/store'

export default function DashboardPage() {
  const demoState = useDemoState()
  const navigate = useNavigate()

  return (
    <div className="space-y-6">
      <PageHeader title="Tổng quan" />
      {demoState === 'loading' && <LoadingSkeleton variant="cards" />}
      {demoState === 'empty' && (
        <EmptyState
          title="Chưa có dữ liệu"
          description="Chưa có giao dịch nào trong kỳ đã chọn."
        />
      )}
      {demoState === 'error' && (
        <ErrorState onRetry={() => navigate('/dashboard')} />
      )}
      {demoState === 'ready' && (
        <EmptyState title="Trang đang được thiết kế" />
      )}
    </div>
  )
}
