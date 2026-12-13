import { EmptyState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'

export default function CustomerDetailPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Chi tiết khách hàng" />
      <EmptyState title="Trang đang được thiết kế" />
    </div>
  )
}
