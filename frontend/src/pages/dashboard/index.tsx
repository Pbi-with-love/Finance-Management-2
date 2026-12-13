import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  FilePlus2,
  FileSpreadsheet,
  Tag,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import {
  DateRangePicker,
  type DateRangeValue,
} from '@/components/shared/DateRangePicker'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton'
import { PageHeader } from '@/components/shared/PageHeader'
import {
  StatusBadge,
  type StatusBadgeTone,
} from '@/components/shared/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { lineAmount, netQuantity, saleSettlementState } from '@/lib/calc'
import {
  addDays,
  formatDate,
  formatDateLong,
  formatQuantity,
  formatVnd,
  labels,
  todayBusinessDate,
} from '@/lib/format'
import { useDemoState, useStore } from '@/mock/store'
import type { SettlementState } from '@/mock/types'
import {
  dailyNetSales,
  deadCompensation,
  missingPrices,
  netSales,
  outstandingByCustomer,
  settledTotal,
  totalUnallocated,
  unallocatedBySupplier,
} from './metrics'

const CHART_CONFIG = {
  amount: {
    label: 'Doanh thu thuần',
    color: 'var(--chart-1)',
  },
} satisfies ChartConfig

const SETTLEMENT_TONE: Record<SettlementState, StatusBadgeTone> = {
  OPEN: 'neutral',
  CLOSED: 'info',
  SETTLED: 'success',
}

const QUICK_ACTIONS = [
  {
    to: '/sales/create',
    label: 'Tạo phiếu khách',
    icon: FilePlus2,
  },
  {
    to: '/prices',
    label: 'Cập nhật bảng giá',
    icon: Tag,
  },
  {
    to: '/dead-seafood',
    label: 'Tạo phiếu cua chết',
    icon: AlertTriangle,
  },
  {
    to: '/statements',
    label: 'Xem bảng kê',
    icon: FileSpreadsheet,
  },
] as const

function formatCompactVnd(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) {
    const millions = value / 1_000_000
    return `${millions.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`
  }
  if (abs >= 1_000) {
    return `${Math.round(value / 1_000)} k`
  }
  return String(Math.round(value))
}

function formatAxisDayMonth(dateStr: string): string {
  const parts = dateStr.split('-')
  if (parts.length !== 3) return dateStr
  return `${parts[2]}/${parts[1]}`
}

export default function DashboardPage() {
  const store = useStore()
  const demo = useDemoState()
  const navigate = useNavigate()
  const location = useLocation()

  const today = useMemo(() => todayBusinessDate(), [])
  const defaultRange = useMemo<DateRangeValue>(
    () => ({ from: addDays(today, -6), to: today }),
    [today],
  )
  const [range, setRange] = useState<DateRangeValue>(defaultRange)

  const customerMap = useMemo(
    () => new Map(store.customers.map((c) => [c.id, c])),
    [store.customers],
  )
  const supplierMap = useMemo(
    () => new Map(store.suppliers.map((s) => [s.id, s])),
    [store.suppliers],
  )
  const seafoodMap = useMemo(
    () => new Map(store.seafood.map((sf) => [sf.id, sf])),
    [store.seafood],
  )

  const saleTotalsById = useMemo(() => {
    const totals = new Map<string, number>()
    for (const item of store.saleItems) {
      const amount = lineAmount(
        netQuantity(item.soldQuantity, item.deadQuantity),
        item.unitPrice,
      )
      totals.set(item.saleId, (totals.get(item.saleId) ?? 0) + amount)
    }
    return totals
  }, [store.saleItems])

  const periodNetSales = useMemo(
    () => netSales(store, range),
    [store, range],
  )
  const periodDeadComp = useMemo(
    () => deadCompensation(store, range),
    [store, range],
  )
  const currentUnallocated = useMemo(() => totalUnallocated(store), [store])
  const outstandingMap = useMemo(() => outstandingByCustomer(store), [store])
  const totalOutstanding = useMemo(() => {
    let sum = 0
    for (const amount of outstandingMap.values()) {
      sum += amount
    }
    return sum
  }, [outstandingMap])
  const periodSettled = useMemo(
    () => settledTotal(store, range),
    [store, range],
  )

  const salesSeries = useMemo(
    () => dailyNetSales(store, range),
    [store, range],
  )

  const recentSales = useMemo(() => {
    return [...store.sales]
      .sort((a, b) => {
        if (a.saleDate !== b.saleDate) {
          return b.saleDate.localeCompare(a.saleDate)
        }
        return b.id.localeCompare(a.id)
      })
      .slice(0, 5)
  }, [store.sales])

  const recentDeadRecords = useMemo(() => {
    return [...store.seafoodDead]
      .sort((a, b) => {
        if (a.recordDate !== b.recordDate) {
          return b.recordDate.localeCompare(a.recordDate)
        }
        return b.id.localeCompare(a.id)
      })
      .slice(0, 5)
  }, [store.seafoodDead])

  const topOutstandingCustomers = useMemo(() => {
    return Array.from(outstandingMap.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5)
  }, [outstandingMap])

  const unallocatedSuppliers = useMemo(() => {
    return Array.from(unallocatedBySupplier(store).entries()).sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    )
  }, [store])

  const missingTodayPrices = useMemo(
    () => missingPrices(store, today),
    [store, today],
  )

  const headerActions = (
    <>
      <span className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-muted-foreground tabular-nums">
        <Calendar className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{formatDateLong(today)}</span>
      </span>
      <DateRangePicker
        presets
        value={range}
        onChange={(next) => setRange(next ?? defaultRange)}
      />
      <Button asChild className="cursor-pointer">
        <Link to="/sales/create">
          <FilePlus2 className="size-4" aria-hidden="true" />
          Tạo phiếu khách
        </Link>
      </Button>
    </>
  )

  if (demo === 'loading') {
    return (
      <div className="space-y-6">
        <PageHeader title="Tổng quan" actions={headerActions} />
        <LoadingSkeleton variant="cards" />
        <LoadingSkeleton variant="table" />
      </div>
    )
  }

  if (demo === 'empty') {
    return (
      <div className="space-y-6">
        <PageHeader title="Tổng quan" actions={headerActions} />
        <EmptyState
          title="Chưa có dữ liệu hoạt động"
          description="Tạo phiếu khách đầu tiên để theo dõi doanh thu và công nợ."
          action={
            <Button asChild className="cursor-pointer">
              <Link to="/sales/create">Tạo phiếu khách</Link>
            </Button>
          }
        />
      </div>
    )
  }

  if (demo === 'error') {
    return (
      <div className="space-y-6">
        <PageHeader title="Tổng quan" actions={headerActions} />
        <ErrorState
          onRetry={() => navigate(location.pathname, { replace: true })}
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Tổng quan" actions={headerActions} />

      {/* 4 Summary Metric Cards */}
      <section
        aria-label="Chỉ số tổng quan"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-border bg-card p-4">
          <p className="text-sm font-medium text-muted-foreground">
            Doanh thu thuần trong kỳ
          </p>
          <p className="text-metric truncate text-foreground tabular-nums">
            {formatVnd(periodNetSales)}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {formatDate(range.from)} – {formatDate(range.to)}
          </p>
        </div>

        <div className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-border bg-card p-4">
          <p className="text-sm font-medium text-muted-foreground">
            Tiền đối soát cua chết trong kỳ
          </p>
          <p className="text-metric truncate text-foreground tabular-nums">
            {formatVnd(periodDeadComp)}
          </p>
          <p className="text-xs text-muted-foreground">
            Ghi nhận với xưởng trong kỳ
          </p>
        </div>

        <div className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-border bg-card p-4">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium text-muted-foreground">
              Cua chết chưa phân bổ (hiện tại)
            </p>
            {currentUnallocated > 0 ? (
              <AlertTriangle
                className="size-4 shrink-0 text-[var(--warning)]"
                aria-hidden="true"
              />
            ) : null}
          </div>
          <p
            className={
              currentUnallocated > 0
                ? 'text-metric truncate text-[var(--warning)] tabular-nums'
                : 'text-metric truncate text-foreground tabular-nums'
            }
          >
            {formatQuantity(currentUnallocated)}
          </p>
          <p className="text-xs text-muted-foreground">
            Tổng tồn đọng hiện tại
          </p>
        </div>

        <div className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-border bg-card p-4">
          <p className="text-sm font-medium text-muted-foreground">
            Công nợ bảng kê đã chốt (hiện tại)
          </p>
          <p className="text-metric truncate text-foreground tabular-nums">
            {formatVnd(totalOutstanding)}
          </p>
          <div className="space-y-0.5 text-xs">
            <p className="text-muted-foreground">
              Bảng kê khách đã chốt, chưa thu
            </p>
            <p className="font-medium text-foreground tabular-nums">
              Đã thanh toán trong kỳ: {formatVnd(periodSettled)}
            </p>
          </div>
        </div>
      </section>

      {/* Quick Actions Strip */}
      <section aria-label="Thao tác nhanh">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {QUICK_ACTIONS.map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.to}
                to={item.to}
                className="flex min-w-0 cursor-pointer items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm font-medium text-foreground transition-colors outline-none hover:border-primary/40 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--primary-light)] text-[var(--primary)]">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="truncate">{item.label}</span>
              </Link>
            )
          })}
        </div>
      </section>

      {/* Daily Net Sales Trend Card */}
      <section
        aria-label="Biểu đồ doanh thu thuần theo ngày"
        className="rounded-xl border border-border bg-card p-4 md:p-6"
      >
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-section-title text-foreground">
              Xu hướng doanh thu thuần theo ngày
            </h2>
            <p className="text-xs text-muted-foreground tabular-nums">
              Từ {formatDate(range.from)} đến {formatDate(range.to)}
            </p>
          </div>
        </div>

        <ChartContainer
          config={CHART_CONFIG}
          className="aspect-auto h-[240px] w-full"
        >
          <AreaChart
            data={salesSeries}
            margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
          >
            <defs>
              <linearGradient id="netSalesGradient" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="5%"
                  stopColor="var(--color-amount)"
                  stopOpacity={0.28}
                />
                <stop
                  offset="95%"
                  stopColor="var(--color-amount)"
                  stopOpacity={0.02}
                />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={16}
              tickFormatter={formatAxisDayMonth}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={56}
              tickFormatter={formatCompactVnd}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(val) =>
                    typeof val === 'string' ? formatDate(val) : String(val ?? '')
                  }
                  formatter={(value) => (
                    <div className="flex flex-1 items-center justify-between gap-4">
                      <span className="text-muted-foreground">
                        Doanh thu thuần
                      </span>
                      <span className="font-mono font-medium text-foreground tabular-nums">
                        {formatVnd(Number(value))}
                      </span>
                    </div>
                  )}
                />
              }
            />
            <Area
              type="monotone"
              dataKey="amount"
              stroke="var(--color-amount)"
              strokeWidth={2}
              fill="url(#netSalesGradient)"
            />
          </AreaChart>
        </ChartContainer>

        <ul className="sr-only">
          {salesSeries.map((pt) => (
            <li key={pt.date}>
              {formatDate(pt.date)}: {formatVnd(pt.amount)}
            </li>
          ))}
        </ul>
      </section>

      {/* Operational Sections Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 1. Recent Sales */}
        <section className="flex min-w-0 flex-col rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5">
            <h2 className="text-card-title truncate text-foreground">
              Phiếu khách gần đây
            </h2>
            <Link
              to="/sales"
              className="inline-flex shrink-0 items-center gap-1 rounded text-xs font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              Xem tất cả
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
          {recentSales.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              Chưa có phiếu khách nào.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {recentSales.map((sale) => {
                const customerName =
                  customerMap.get(sale.customerId)?.name ?? sale.customerId
                const amount = saleTotalsById.get(sale.id) ?? 0
                const state = saleSettlementState(store, sale.id)
                return (
                  <li key={sale.id}>
                    <Link
                      to={`/sales/${sale.id}`}
                      className="flex min-w-0 items-center justify-between gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-medium text-muted-foreground">
                            {sale.id}
                          </span>
                          <span className="truncate text-sm font-medium text-foreground">
                            {customerName}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatDate(sale.saleDate)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-sm font-medium text-foreground tabular-nums">
                          {formatVnd(amount)}
                        </span>
                        <StatusBadge tone={SETTLEMENT_TONE[state]}>
                          {labels.settlement[state]}
                        </StatusBadge>
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* 2. Recent Dead Seafood */}
        <section className="flex min-w-0 flex-col rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5">
            <h2 className="text-card-title truncate text-foreground">
              Phiếu cua chết gần đây
            </h2>
            <Link
              to="/dead-seafood"
              className="inline-flex shrink-0 items-center gap-1 rounded text-xs font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              Xem tất cả
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
          {recentDeadRecords.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              Chưa có phiếu cua chết nào.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {recentDeadRecords.map((rec) => {
                const supplierName =
                  supplierMap.get(rec.supplierId)?.name ?? rec.supplierId
                const seafoodName =
                  seafoodMap.get(rec.seafoodId)?.name ?? rec.seafoodId
                const amount = lineAmount(rec.deadQuantity, rec.unitPrice)
                return (
                  <li key={rec.id}>
                    <Link
                      to="/dead-seafood"
                      className="flex min-w-0 items-center justify-between gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-medium text-muted-foreground">
                            {rec.id}
                          </span>
                          <span className="truncate text-sm font-medium text-foreground">
                            {supplierName}
                          </span>
                        </div>
                        <p className="truncate text-xs text-muted-foreground tabular-nums">
                          {seafoodName} · {formatDate(rec.recordDate)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-0.5">
                        <span className="text-sm font-medium text-foreground tabular-nums">
                          {formatVnd(amount)}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatQuantity(rec.deadQuantity)}
                        </span>
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* 3. Top Outstanding Customers */}
        <section className="flex min-w-0 flex-col rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5">
            <h2 className="text-card-title truncate text-foreground">
              Khách hàng công nợ cao nhất
            </h2>
            <Link
              to="/statements"
              className="inline-flex shrink-0 items-center gap-1 rounded text-xs font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              Xem bảng kê
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
          {topOutstandingCustomers.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              Không có công nợ chưa thu.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {topOutstandingCustomers.map(([customerId, amount]) => {
                const customerName =
                  customerMap.get(customerId)?.name ?? customerId
                return (
                  <li key={customerId}>
                    <Link
                      to={`/partners/customers/${customerId}`}
                      className="flex min-w-0 items-center justify-between gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <span className="truncate text-sm font-medium text-foreground">
                        {customerName}
                      </span>
                      <span className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
                        {formatVnd(amount)}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* 4. Suppliers with Unallocated Dead Crab */}
        <section className="flex min-w-0 flex-col rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5">
            <h2 className="text-card-title truncate text-foreground">
              Xưởng có cua chết chưa phân bổ
            </h2>
            <Link
              to="/dead-seafood"
              className="inline-flex shrink-0 items-center gap-1 rounded text-xs font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              Phân bổ ngay
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
          {unallocatedSuppliers.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              Tất cả cua chết đã được phân bổ.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {unallocatedSuppliers.map(([supplierId, kg]) => {
                const supplierName =
                  supplierMap.get(supplierId)?.name ?? supplierId
                return (
                  <li key={supplierId}>
                    <Link
                      to={`/partners/suppliers/${supplierId}`}
                      className="flex min-w-0 items-center justify-between gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <span className="truncate text-sm font-medium text-foreground">
                        {supplierName}
                      </span>
                      <StatusBadge tone="warning" className="tabular-nums">
                        {formatQuantity(kg)}
                      </StatusBadge>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* 5. Missing General Prices Today */}
        <section className="flex min-w-0 flex-col rounded-xl border border-border bg-card lg:col-span-2">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5">
            <h2 className="text-card-title truncate text-foreground">
              Hải sản thiếu giá chung hôm nay
            </h2>
            <Link
              to="/prices"
              className="inline-flex shrink-0 items-center gap-1 rounded text-xs font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              Cập nhật bảng giá
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
          {missingTodayPrices.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              Tất cả hải sản đang hoạt động đã có giá chung hôm nay.
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2">
              {missingTodayPrices.map((sf) => (
                <li key={sf.id} className="min-w-0">
                  <Link
                    to="/prices"
                    className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-border bg-card px-3.5 py-2.5 transition-colors outline-none hover:border-primary/40 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="truncate text-sm font-medium text-foreground">
                      {sf.name}
                    </span>
                    <Badge variant="secondary">
                      {labels.category[sf.category]}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
