import { EmptyState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'

export default function SupplierDetailPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Chi tiết xưởng" />
      <EmptyState title="Trang đang được thiết kế" />
    </div>
  )
}
