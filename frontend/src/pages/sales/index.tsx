import { EmptyState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'

export default function SalesPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Phiếu khách" />
      <EmptyState title="Trang đang được thiết kế" />
    </div>
  )
}
