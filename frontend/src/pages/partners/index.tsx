import { EmptyState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'

export default function PartnersPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Khách & xưởng" />
      <EmptyState title="Trang đang được thiết kế" />
    </div>
  )
}
