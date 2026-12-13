import * as React from 'react'
import { Link, useBlocker, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { useDemoState, useStore, type SaleInput } from '@/mock/store'
import { SaleForm } from './SaleForm'

export default function CreateSalePage() {
  const { createSale } = useStore()
  const demoState = useDemoState()
  const navigate = useNavigate()
  const [, setSearchParams] = useSearchParams()

  const [isDirty, setIsDirty] = React.useState(false)
  const [cancelConfirmOpen, setCancelConfirmOpen] = React.useState(false)
  const bypassBlockerRef = React.useRef(false)

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty &&
      !bypassBlockerRef.current &&
      currentLocation.pathname !== nextLocation.pathname,
  )

  React.useEffect(() => {
    if (!isDirty) return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isDirty])

  const handleSubmit = (input: SaleInput, action: 'save' | 'saveAndNew') => {
    const created = createSale(input)
    toast.success(`Đã tạo phiếu ${created.id}`)
    if (action === 'save') {
      bypassBlockerRef.current = true
      navigate(`/sales/${created.id}`)
    }
  }

  const handleCancel = () => {
    if (isDirty) {
      setCancelConfirmOpen(true)
      return
    }
    navigate('/sales')
  }

  const handleConfirmDiscard = () => {
    bypassBlockerRef.current = true
    setCancelConfirmOpen(false)
    navigate('/sales')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tạo phiếu khách"
        description="Ghi nhận sản lượng bán, hàng chết và đơn giá cho khách hàng trong ngày."
      />

      {demoState === 'loading' ? (
        <LoadingSkeleton variant="form" />
      ) : demoState === 'error' ? (
        <ErrorState onRetry={() => setSearchParams({})} />
      ) : demoState === 'empty' ? (
        <EmptyState
          title="Chưa có dữ liệu danh mục"
          description="Cần có khách hàng, xưởng và hải sản để tạo phiếu mới."
          action={
            <Button asChild variant="outline" className="cursor-pointer">
              <Link to="/sales">Quay lại danh sách</Link>
            </Button>
          }
        />
      ) : (
        <SaleForm
          mode="create"
          stickyBottomClassName="bottom-0"
          submitLabel="Lưu phiếu"
          showSaveAndNew
          onSubmit={handleSubmit}
          onCancel={handleCancel}
          onDirtyChange={setIsDirty}
        />
      )}

      <ConfirmDialog
        open={cancelConfirmOpen}
        onOpenChange={setCancelConfirmOpen}
        title="Hủy tạo phiếu?"
        description="Các thông tin đã nhập chưa được lưu sẽ bị mất."
        confirmLabel="Hủy bỏ"
        tone="destructive"
        onConfirm={handleConfirmDiscard}
      />

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(open) => {
          if (!open && blocker.state === 'blocked') {
            blocker.reset()
          }
        }}
        title="Rời khỏi trang?"
        description="Phiếu khách đang tạo có thay đổi chưa lưu. Bạn có chắc chắn muốn rời đi?"
        confirmLabel="Rời trang"
        tone="destructive"
        onConfirm={() => {
          if (blocker.state === 'blocked') {
            blocker.proceed()
          }
        }}
      />
    </div>
  )
}
