import * as React from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { EmptyState } from './EmptyState'
import { LoadingSkeleton } from './LoadingSkeleton'
import { Pagination } from './Pagination'

export interface DataTableColumn<T> {
  key: string
  header: ReactNode
  cell: (row: T) => ReactNode
  align?: 'left' | 'right'
  className?: string
}

type ReactNode = React.ReactNode

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[]
  rows: T[]
  getRowId: (row: T) => string
  onRowClick?: (row: T) => void
  mobileCard?: (row: T) => ReactNode
  renderExpanded?: (row: T) => ReactNode
  selectedIds?: string[]
  onSelectedIdsChange?: (ids: string[]) => void
  isRowSelectable?: (row: T) => boolean
  pageSize?: number
  empty?: ReactNode
  loading?: boolean
}

export function DataTable<T>({
  columns,
  rows,
  getRowId,
  onRowClick,
  mobileCard,
  renderExpanded,
  selectedIds = [],
  onSelectedIdsChange,
  isRowSelectable,
  pageSize = 20,
  empty,
  loading = false,
}: DataTableProps<T>) {
  const [page, setPage] = React.useState(1)
  const [expandedIds, setExpandedIds] = React.useState<Set<string>>(
    () => new Set(),
  )

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const safePage = Math.min(page, pageCount)

  React.useEffect(() => {
    if (page > pageCount) {
      setPage(pageCount)
    }
  }, [page, pageCount])

  if (loading) {
    return <LoadingSkeleton variant="table" />
  }

  if (rows.length === 0) {
    return <>{empty ?? <EmptyState title="Chưa có dữ liệu" />}</>
  }

  const pagedRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize)
  const selectable = Boolean(onSelectedIdsChange)
  const expandable = Boolean(renderExpanded)
  const selectedSet = new Set(selectedIds)

  const selectablePageIds = selectable
    ? pagedRows
        .filter((row) => (isRowSelectable ? isRowSelectable(row) : true))
        .map((row) => getRowId(row))
    : []

  const allPageSelected =
    selectablePageIds.length > 0 &&
    selectablePageIds.every((id) => selectedSet.has(id))
  const somePageSelected =
    !allPageSelected && selectablePageIds.some((id) => selectedSet.has(id))

  const toggleAllOnPage = () => {
    if (!onSelectedIdsChange) return
    if (allPageSelected) {
      const pageSet = new Set(selectablePageIds)
      onSelectedIdsChange(selectedIds.filter((id) => !pageSet.has(id)))
    } else {
      const merged = new Set([...selectedIds, ...selectablePageIds])
      onSelectedIdsChange(Array.from(merged))
    }
  }

  const toggleRowSelection = (id: string) => {
    if (!onSelectedIdsChange) return
    if (selectedSet.has(id)) {
      onSelectedIdsChange(selectedIds.filter((item) => item !== id))
    } else {
      onSelectedIdsChange([...selectedIds, id])
    }
  }

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const totalColSpan =
    columns.length + (selectable ? 1 : 0) + (expandable ? 1 : 0)

  const tableContent = (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            {selectable ? (
              <TableHead className="w-10 px-3">
                <Checkbox
                  aria-label="Chọn tất cả dòng"
                  checked={
                    allPageSelected
                      ? true
                      : somePageSelected
                        ? 'indeterminate'
                        : false
                  }
                  disabled={selectablePageIds.length === 0}
                  onCheckedChange={toggleAllOnPage}
                  className="cursor-pointer"
                />
              </TableHead>
            ) : null}
            {expandable ? <TableHead className="w-10 px-2" /> : null}
            {columns.map((col) => (
              <TableHead
                key={col.key}
                className={cn(
                  'px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase',
                  col.align === 'right' && 'text-right',
                  col.className,
                )}
              >
                {col.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {pagedRows.map((row) => {
            const id = getRowId(row)
            const isSelected = selectedSet.has(id)
            const canSelect = isRowSelectable ? isRowSelectable(row) : true
            const isExpanded = expandedIds.has(id)

            return (
              <React.Fragment key={id}>
                <TableRow
                  data-state={isSelected ? 'selected' : undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(onRowClick && 'cursor-pointer')}
                >
                  {selectable ? (
                    <TableCell
                      className="w-10 px-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Checkbox
                        aria-label={`Chọn dòng ${id}`}
                        checked={isSelected}
                        disabled={!canSelect}
                        onCheckedChange={() => toggleRowSelection(id)}
                        className="cursor-pointer"
                      />
                    </TableCell>
                  ) : null}
                  {expandable ? (
                    <TableCell
                      className="w-10 px-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-expanded={isExpanded}
                        aria-label={
                          isExpanded ? 'Thu gọn chi tiết' : 'Mở rộng chi tiết'
                        }
                        onClick={() => toggleExpand(id)}
                        className="cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronDown className="size-4" />
                        ) : (
                          <ChevronRight className="size-4" />
                        )}
                      </Button>
                    </TableCell>
                  ) : null}
                  {columns.map((col) => (
                    <TableCell
                      key={col.key}
                      className={cn(
                        'px-3 py-2.5',
                        col.align === 'right' && 'text-right tabular-nums',
                        col.className,
                      )}
                    >
                      {col.cell(row)}
                    </TableCell>
                  ))}
                </TableRow>
                {expandable && isExpanded && renderExpanded ? (
                  <TableRow className="bg-muted/25 hover:bg-muted/25">
                    <TableCell colSpan={totalColSpan} className="p-4">
                      {renderExpanded(row)}
                    </TableCell>
                  </TableRow>
                ) : null}
              </React.Fragment>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )

  return (
    <div>
      {mobileCard ? (
        <>
          <div className="space-y-3 md:hidden">
            {pagedRows.map((row) => {
              const id = getRowId(row)
              return (
                <div
                  key={id}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(onRowClick && 'cursor-pointer')}
                >
                  {mobileCard(row)}
                </div>
              )
            })}
          </div>
          <div className="hidden md:block">{tableContent}</div>
        </>
      ) : (
        tableContent
      )}
      {rows.length > pageSize ? (
        <Pagination
          page={safePage}
          pageCount={pageCount}
          onPageChange={setPage}
        />
      ) : null}
    </div>
  )
}
