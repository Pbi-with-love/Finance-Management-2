import { EmptyState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'

export default function CreateSalePage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Tạo phiếu khách" />
      <EmptyState title="Trang đang được thiết kế" />
    </div>
  )
}
