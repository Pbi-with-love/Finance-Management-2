import { EmptyState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'

export default function StatementsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Bảng kê theo kỳ" />
      <EmptyState title="Trang đang được thiết kế" />
    </div>
  )
}
