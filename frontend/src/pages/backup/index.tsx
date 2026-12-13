import { EmptyState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'

export default function BackupPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Sao lưu & dữ liệu" />
      <EmptyState title="Trang đang được thiết kế" />
    </div>
  )
}
