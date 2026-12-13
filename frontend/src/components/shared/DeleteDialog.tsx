import { AlertTriangle } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

export interface DeleteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  itemName: string
  onConfirm: () => void
  blockedReason?: string
}

export function DeleteDialog({
  open,
  onOpenChange,
  itemName,
  onConfirm,
  blockedReason,
}: DeleteDialogProps) {
  const isBlocked = Boolean(blockedReason)

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            {isBlocked ? (
              <AlertTriangle
                className="size-5 shrink-0 text-[var(--warning)]"
                aria-hidden="true"
              />
            ) : null}
            <span>
              {isBlocked ? `Không thể xóa ${itemName}` : `Xóa ${itemName}?`}
            </span>
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isBlocked
              ? blockedReason
              : `Bạn có chắc chắn muốn xóa ${itemName}? Hành động này không thể hoàn tác.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          {isBlocked ? (
            <AlertDialogCancel className="cursor-pointer">Đóng</AlertDialogCancel>
          ) : (
            <>
              <AlertDialogCancel className="cursor-pointer">
                Hủy
              </AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={onConfirm}
                className="cursor-pointer"
              >
                Xóa
              </AlertDialogAction>
            </>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
