import { EmptyState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'

export default function SaleDetailPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Chi tiết phiếu" />
      <EmptyState title="Trang đang được thiết kế" />
    </div>
  )
}
