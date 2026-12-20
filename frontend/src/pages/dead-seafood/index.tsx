import * as React from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import {
  DateRangePicker,
  type DateRangeValue,
} from '@/components/shared/DateRangePicker'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { FilterBar } from '@/components/shared/FilterBar'
import { FinancialSummary } from '@/components/shared/FinancialSummary'
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton'
import { PageHeader } from '@/components/shared/PageHeader'
import { SupplierCombobox } from '@/components/shared/SupplierCombobox'
import { buildStatementLines, findOverlappingStatement } from '@/lib/calc'
import { formatDate, formatVnd } from '@/lib/format'
import { useDemoState, useStore } from '@/mock/store'
import type { Statement } from '@/mock/types'
import { DeadTree } from './DeadTree.tsx'
import { buildDeadTree, type DeadTreePrices } from './deadTree.ts'

function toNumericPrices(
  supplierPrices: Record<string, number | null> | undefined,
): Record<string, number> {
  const result: Record<string, number> = {}
  if (!supplierPrices) return result
  for (const [seafoodId, price] of Object.entries(supplierPrices)) {
    if (typeof price === 'number' && Number.isFinite(price) && price > 0) {
      result[seafoodId] = price
    }
  }
  return result
}

export default function DeadSeafoodPage() {
  const demoState = useDemoState()
  const store = useStore()
  const { customers, suppliers, seafood, sales, saleItems, closeStatement } =
    store

  const [supplierFilter, setSupplierFilter] = React.useState<string | null>(
    null,
  )
  const [dateRangeFilter, setDateRangeFilter] =
    React.useState<DateRangeValue | null>(null)
  const [prices, setPrices] = React.useState<DeadTreePrices>({})
  const [confirmSupplierId, setConfirmSupplierId] = React.useState<
    string | null
  >(null)

  const deadTree = React.useMemo(
    () =>
      buildDeadTree(
        { saleItems, sales, customers, suppliers, seafood },
        {
          supplierId: supplierFilter,
          from: dateRangeFilter?.from ?? null,
          to: dateRangeFilter?.to ?? null,
        },
        prices,
      ),
    [
      saleItems,
      sales,
      customers,
      suppliers,
      seafood,
      supplierFilter,
      dateRangeFilter,
      prices,
    ],
  )

  const supplierNames = React.useMemo(
    () => new Map(suppliers.map((s) => [s.id, s.name])),
    [suppliers],
  )

  const overlapBySupplier = React.useMemo<Record<string, Statement | null>>(() => {
    if (!dateRangeFilter?.from || !dateRangeFilter?.to) return {}
    const result: Record<string, Statement | null> = {}
    for (const supplier of deadTree.suppliers) {
      result[supplier.supplierId] = findOverlappingStatement(
        store.statements,
        {
          type: 'SUPPLIER',
          partyId: supplier.supplierId,
          startDate: dateRangeFilter.from,
          endDate: dateRangeFilter.to,
        },
      )
    }
    return result
  }, [deadTree.suppliers, store.statements, dateRangeFilter])

  const confirmPrices = React.useMemo(
    () =>
      confirmSupplierId ? toNumericPrices(prices[confirmSupplierId]) : {},
    [confirmSupplierId, prices],
  )

  const statementPreview = React.useMemo(() => {
    if (!confirmSupplierId || !dateRangeFilter) return null
    try {
      return buildStatementLines(store, {
        type: 'SUPPLIER',
        partyId: confirmSupplierId,
        startDate: dateRangeFilter.from,
        endDate: dateRangeFilter.to,
        prices: confirmPrices,
      })
    } catch {
      return null
    }
  }, [confirmSupplierId, dateRangeFilter, confirmPrices, store])

  const handlePriceChange = (
    supplierId: string,
    seafoodId: string,
    vnd: number | null,
  ) => {
    setPrices((prev) => ({
      ...prev,
      [supplierId]: {
        ...prev[supplierId],
        [seafoodId]: vnd,
      },
    }))
  }

  const resetFilters = () => {
    setSupplierFilter(null)
    setDateRangeFilter(null)
  }

  const handleConfirmStatement = () => {
    if (!confirmSupplierId || !dateRangeFilter) return
    try {
      const created = closeStatement({
        type: 'SUPPLIER',
        partyId: confirmSupplierId,
        startDate: dateRangeFilter.from,
        endDate: dateRangeFilter.to,
        prices: confirmPrices,
      })
      toast.success(`Đã chốt bảng kê ${created.id}`)
      setConfirmSupplierId(null)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Không thể tạo bảng kê xưởng',
      )
      setConfirmSupplierId(null)
    }
  }

  if (demoState === 'loading') {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Cua chết"
          description="Tổng hợp hàng chết từ phiếu bán theo xưởng, nhập giá và tạo bảng kê xưởng"
        />
        <LoadingSkeleton variant="table" />
      </div>
    )
  }

  if (demoState === 'error') {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Cua chết"
          description="Tổng hợp hàng chết từ phiếu bán theo xưởng, nhập giá và tạo bảng kê xưởng"
        />
        <ErrorState />
      </div>
    )
  }

  if (demoState === 'empty') {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Cua chết"
          description="Tổng hợp hàng chết từ phiếu bán theo xưởng, nhập giá và tạo bảng kê xưởng"
        />
        <EmptyState title="Chưa có dữ liệu hàng chết" />
      </div>
    )
  }

  const confirmSupplierName = confirmSupplierId
    ? (supplierNames.get(confirmSupplierId) ?? confirmSupplierId)
    : ''

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cua chết"
        description="Tổng hợp hàng chết từ phiếu bán theo xưởng, nhập giá và tạo bảng kê xưởng"
      />

      <FilterBar onReset={resetFilters}>
        <div className="sm:w-52">
          <SupplierCombobox
            value={supplierFilter}
            onChange={setSupplierFilter}
            includeInactive
            placeholder="Tất cả xưởng"
          />
        </div>
        <DateRangePicker
          value={dateRangeFilter}
          onChange={setDateRangeFilter}
          presets
        />
      </FilterBar>

      <FinancialSummary
        items={[
          {
            label: 'Tổng',
            value:
              deadTree.total === null
                ? 'Chưa đủ giá'
                : formatVnd(deadTree.total),
          },
        ]}
        className="sm:grid-cols-1 lg:grid-cols-1"
      />

      {deadTree.suppliers.length === 0 ? (
        <EmptyState
          title="Không có dữ liệu hàng chết"
          description="Không có dòng hàng chết nào khớp bộ lọc hiện tại."
        />
      ) : (
        <DeadTree
          tree={deadTree}
          prices={prices}
          onPriceChange={handlePriceChange}
          hasDateRange={Boolean(dateRangeFilter?.from && dateRangeFilter?.to)}
          overlapBySupplier={overlapBySupplier}
          onCreateStatement={(supplierId) => setConfirmSupplierId(supplierId)}
        />
      )}

      <ConfirmDialog
        open={Boolean(confirmSupplierId && dateRangeFilter)}
        onOpenChange={(open) => {
          if (!open) setConfirmSupplierId(null)
        }}
        title="Xác nhận chốt bảng kê xưởng"
        description={
          confirmSupplierId && dateRangeFilter ? (
            <div className="space-y-1">
              <p>
                Xưởng:{' '}
                <span className="font-medium text-foreground">
                  {confirmSupplierName}
                </span>
              </p>
              <p className="tabular-nums">
                Kỳ đối soát:{' '}
                <span className="font-medium text-foreground">
                  {formatDate(dateRangeFilter.from)} –{' '}
                  {formatDate(dateRangeFilter.to)}
                </span>
              </p>
              {statementPreview ? (
                <>
                  <p className="tabular-nums">
                    Số loại:{' '}
                    <span className="font-medium text-foreground">
                      {new Set(statementPreview.lines.map((l) => l.seafoodName)).size}
                    </span>
                  </p>
                  <p className="tabular-nums">
                    Tổng tiền:{' '}
                    <span className="font-semibold text-foreground">
                      {formatVnd(statementPreview.total)}
                    </span>
                  </p>
                </>
              ) : null}
            </div>
          ) : null
        }
        confirmLabel="Chốt bảng kê"
        onConfirm={handleConfirmStatement}
      />
    </div>
  )
}
