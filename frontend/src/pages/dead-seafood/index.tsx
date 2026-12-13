import { EmptyState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'

export default function DeadSeafoodPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Phiếu cua chết" />
      <EmptyState title="Trang đang được thiết kế" />
    </div>
  )
}
