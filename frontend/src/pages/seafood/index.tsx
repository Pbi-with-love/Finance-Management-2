import { EmptyState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'

export default function SeafoodPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Danh mục hải sản" />
      <EmptyState title="Trang đang được thiết kế" />
    </div>
  )
}
