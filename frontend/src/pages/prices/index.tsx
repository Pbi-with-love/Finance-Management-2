import { EmptyState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'

export default function PricesPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Bảng giá hằng ngày" />
      <EmptyState title="Trang đang được thiết kế" />
    </div>
  )
}
