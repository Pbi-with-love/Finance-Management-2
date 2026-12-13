import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  FileCheck2,
  Lock,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { CustomerCombobox } from '@/components/shared/CustomerCombobox'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import {
  DateRangePicker,
  type DateRangeValue,
} from '@/components/shared/DateRangePicker'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { ExportMenu } from '@/components/shared/ExportMenu'
import { FilterBar } from '@/components/shared/FilterBar'
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton'
import { PageHeader } from '@/components/shared/PageHeader'
import {
  StatusBadge,
  type StatusBadgeTone,
} from '@/components/shared/StatusBadge'
import { SupplierCombobox } from '@/components/shared/SupplierCombobox'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { buildStatementLines, type DraftStatementLine } from '@/lib/calc'
import {
  formatDate,
  formatQuantity,
  formatVnd,
  labels,
  todayBusinessDate,
} from '@/lib/format'
import { useDemoState, useStore } from '@/mock/store'
import type {
  Statement,
  StatementStatus,
  StatementType,
} from '@/mock/types'
import { StatementPreview } from './StatementPreview'
import { lateLines, unallocatedKg } from './statement'

function defaultMonthRange(): DateRangeValue {
  const today = todayBusinessDate()
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return {
    from: `${monthPrefix}-01`,
    to: `${monthPrefix}-${String(lastDay).padStart(2, '0')}`,
  }
}

const STATUS_BADGE_CONFIG: Record<
  StatementStatus,
  { tone: StatusBadgeTone; icon: typeof Lock }
> = {
  CLOSED: { tone: 'info', icon: Lock },
  SETTLED: { tone: 'success', icon: CheckCircle2 },
  CANCELLED: { tone: 'neutral', icon: XCircle },
}

export default function StatementsPage() {
  const demoState = useDemoState()
  const store = useStore()

  const [activeTab, setActiveTab] = useState<'create' | 'history'>('create')

  // Tab 1: Create statement state
  const [statementType, setStatementType] = useState<StatementType>('CUSTOMER')
  const [partyId, setPartyId] = useState<string | null>(null)
  const [range, setRange] = useState<DateRangeValue | null>(() =>
    defaultMonthRange(),
  )
  const [previewActive, setPreviewActive] = useState(false)
  const [includeLate, setIncludeLate] = useState(false)
  const [lateOpen, setLateOpen] = useState(false)
  const [lateConfirmOpen, setLateConfirmOpen] = useState(false)
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false)

  // Tab 2: Statement history state
  const [typeFilter, setTypeFilter] = useState<'ALL' | StatementType>('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | StatementStatus>(
    'ALL',
  )
  const [detailStatement, setDetailStatement] = useState<Statement | null>(null)
  const [settleTarget, setSettleTarget] = useState<Statement | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Statement | null>(null)

  const customerMap = useMemo(
    () => new Map(store.customers.map((c) => [c.id, c])),
    [store.customers],
  )
  const supplierMap = useMemo(
    () => new Map(store.suppliers.map((s) => [s.id, s])),
    [store.suppliers],
  )
  const saleMap = useMemo(
    () => new Map(store.sales.map((s) => [s.id, s])),
    [store.sales],
  )
  const saleItemMap = useMemo(
    () => new Map(store.saleItems.map((i) => [i.id, i])),
    [store.saleItems],
  )

  const partyName = useMemo(() => {
    if (!partyId) return ''
    if (statementType === 'CUSTOMER') {
      return customerMap.get(partyId)?.name ?? ''
    }
    return supplierMap.get(partyId)?.name ?? ''
  }, [customerMap, partyId, statementType, supplierMap])

  const late = useMemo(() => {
    if (!previewActive || !partyId || !range) {
      return { lines: [] as DraftStatementLine[], total: 0 }
    }
    return lateLines(store, {
      type: statementType,
      partyId,
      startDate: range.from,
    })
  }, [partyId, previewActive, range, statementType, store])

  const earliestLateDate = useMemo(() => {
    if (!range || late.lines.length === 0) return range?.from ?? ''
    return late.lines.reduce(
      (min, l) => (l.transactionDate < min ? l.transactionDate : min),
      late.lines[0].transactionDate,
    )
  }, [late.lines, range])

  const effectiveStartDate = useMemo(() => {
    if (!range) return ''
    if (includeLate && late.lines.length > 0) {
      return earliestLateDate
    }
    return range.from
  }, [earliestLateDate, includeLate, late.lines.length, range])

  const preview = useMemo(() => {
    if (!previewActive || !partyId || !range || !effectiveStartDate) {
      return { lines: [] as DraftStatementLine[], total: 0 }
    }
    return buildStatementLines(store, {
      type: statementType,
      partyId,
      startDate: effectiveStartDate,
      endDate: range.to,
    })
  }, [effectiveStartDate, partyId, previewActive, range, statementType, store])

  const supplierUnallocated = useMemo(() => {
    if (
      statementType !== 'SUPPLIER' ||
      !partyId ||
      !range ||
      !effectiveStartDate
    ) {
      return 0
    }
    return unallocatedKg(store, partyId, effectiveStartDate, range.to)
  }, [effectiveStartDate, partyId, range, statementType, store])

  const filteredStatements = useMemo(() => {
    return store.statements
      .filter((s) => {
        if (typeFilter !== 'ALL' && s.type !== typeFilter) return false
        if (statusFilter !== 'ALL' && s.status !== statusFilter) return false
        return true
      })
      .sort((a, b) => {
        if (a.closedAt !== b.closedAt) {
          return b.closedAt.localeCompare(a.closedAt)
        }
        return b.id.localeCompare(a.id)
      })
  }, [statusFilter, store.statements, typeFilter])

  const detailLines = useMemo(() => {
    if (!detailStatement) return []
    return store.statementItems.filter(
      (item) => item.statementId === detailStatement.id,
    )
  }, [detailStatement, store.statementItems])

  const renderSupplierTrace = (line: DraftStatementLine) => {
    if (!line.seafoodDeadId) return null
    const linked = store.seafoodDeadItems.filter(
      (di) => di.seafoodDeadId === line.seafoodDeadId,
    )
    if (linked.length === 0) {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone="neutral">{labels.manualDeadRecord}</StatusBadge>
          <span className="text-xs text-muted-foreground">
            Phiếu {line.seafoodDeadId} chưa gắn đơn khách
          </span>
        </div>
      )
    }

    return (
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">
          Đơn khách liên kết ({line.seafoodDeadId}):
        </p>
        <ul className="space-y-1">
          {linked.map((di) => {
            const saleItem = saleItemMap.get(di.saleItemId)
            const sale = saleItem ? saleMap.get(saleItem.saleId) : undefined
            const customer = sale ? customerMap.get(sale.customerId) : undefined
            return (
              <li
                key={di.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 bg-card px-2.5 py-1.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-medium text-foreground">
                    {customer?.name ?? sale?.customerId ?? 'Khách lẻ'}
                  </span>
                  {sale ? (
                    <Link
                      to={`/sales/${sale.id}`}
                      className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {sale.id}
                    </Link>
                  ) : null}
                  {sale ? (
                    <span className="text-muted-foreground tabular-nums">
                      ({formatDate(sale.saleDate)})
                    </span>
                  ) : null}
                </div>
                <span className="font-medium text-foreground tabular-nums">
                  {formatQuantity(di.allocatedQuantity)}
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    )
  }

  const handleTypeChange = (next: string) => {
    if (next !== 'CUSTOMER' && next !== 'SUPPLIER') return
    setStatementType(next)
    setPartyId(null)
    setPreviewActive(false)
    setIncludeLate(false)
    setLateOpen(false)
  }

  const handlePartyChange = (nextId: string | null) => {
    setPartyId(nextId)
    setPreviewActive(false)
    setIncludeLate(false)
    setLateOpen(false)
  }

  const handleRangeChange = (nextRange: DateRangeValue | null) => {
    setRange(nextRange)
    setPreviewActive(false)
    setIncludeLate(false)
    setLateOpen(false)
  }

  const handleLateCheckboxChange = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      if (!includeLate) {
        setLateConfirmOpen(true)
      }
    } else {
      setIncludeLate(false)
    }
  }

  const handleConfirmCloseStatement = () => {
    if (!partyId || !range || !effectiveStartDate) return
    try {
      const stmt = store.closeStatement({
        type: statementType,
        partyId,
        startDate: effectiveStartDate,
        endDate: range.to,
      })
      toast.success(`Đã chốt bảng kê ${stmt.id}`)
      setCloseConfirmOpen(false)
      setPreviewActive(false)
      setIncludeLate(false)
      setLateOpen(false)
      setActiveTab('history')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không thể chốt bảng kê')
    }
  }

  const handleConfirmSettle = () => {
    if (!settleTarget) return
    try {
      store.settleStatement(settleTarget.id)
      toast.success(`Đã đánh dấu thanh toán bảng kê ${settleTarget.id}`)
      setSettleTarget(null)
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : 'Không thể cập nhật trạng thái',
      )
    }
  }

  const handleConfirmCancel = () => {
    if (!cancelTarget) return
    try {
      store.cancelStatement(cancelTarget.id)
      toast.success(`Đã hủy chốt bảng kê ${cancelTarget.id}`)
      setCancelTarget(null)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không thể hủy chốt bảng kê')
    }
  }

  const renderStatusBadge = (status: StatementStatus) => {
    const config = STATUS_BADGE_CONFIG[status]
    return (
      <StatusBadge tone={config.tone} icon={config.icon}>
        {labels.statementStatus[status]}
      </StatusBadge>
    )
  }

  const renderRowActions = (s: Statement) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setDetailStatement(s)}
        className="cursor-pointer"
      >
        <Eye className="size-3.5" />
        <span>Xem chi tiết</span>
      </Button>
      <ExportMenu
        fileName={`bang-ke-${s.partyName}-${s.startDate}-${s.endDate}`}
      />
      {s.status === 'CLOSED' ? (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSettleTarget(s)}
            className="cursor-pointer"
          >
            <CheckCircle2 className="size-3.5" />
            <span>Đánh dấu đã thanh toán</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setCancelTarget(s)}
            className="cursor-pointer text-destructive hover:bg-[var(--destructive-bg)] hover:text-destructive"
          >
            <XCircle className="size-3.5" />
            <span>Hủy chốt</span>
          </Button>
        </>
      ) : null}
    </div>
  )

  const historyColumns: DataTableColumn<Statement>[] = [
    {
      key: 'id',
      header: 'Mã BK',
      cell: (s) => (
        <span className="font-medium text-foreground tabular-nums">{s.id}</span>
      ),
    },
    {
      key: 'type',
      header: 'Loại',
      cell: (s) => labels.statementType[s.type],
    },
    {
      key: 'partyName',
      header: 'Đối tác',
      cell: (s) => <span className="font-medium">{s.partyName}</span>,
    },
    {
      key: 'period',
      header: 'Kỳ đối soát',
      cell: (s) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatDate(s.startDate)} – {formatDate(s.endDate)}
        </span>
      ),
    },
    {
      key: 'totalAmount',
      header: 'Tổng tiền',
      align: 'right',
      cell: (s) => (
        <span className="font-medium tabular-nums">
          {formatVnd(s.totalAmount)}
        </span>
      ),
    },
    {
      key: 'closedAt',
      header: 'Ngày chốt',
      cell: (s) => (
        <span className="tabular-nums">
          {formatDate(s.closedAt.slice(0, 10))}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      cell: (s) => renderStatusBadge(s.status),
    },
    {
      key: 'actions',
      header: 'Thao tác',
      cell: (s) => renderRowActions(s),
    },
  ]

  const renderHistoryMobileCard = (s: Statement) => (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="font-semibold text-foreground tabular-nums">
              {s.id}
            </span>
            <span>·</span>
            <span>{labels.statementType[s.type]}</span>
          </div>
          <p className="truncate font-medium text-foreground">{s.partyName}</p>
        </div>
        {renderStatusBadge(s.status)}
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
        <div>
          <span className="block">Kỳ đối soát</span>
          <span className="font-medium text-foreground tabular-nums">
            {formatDate(s.startDate)} – {formatDate(s.endDate)}
          </span>
        </div>
        <div className="text-right">
          <span className="block">Ngày chốt</span>
          <span className="font-medium text-foreground tabular-nums">
            {formatDate(s.closedAt.slice(0, 10))}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-border pt-2.5">
        <span className="text-xs text-muted-foreground">Tổng tiền</span>
        <span className="text-sm font-semibold text-foreground tabular-nums">
          {formatVnd(s.totalAmount)}
        </span>
      </div>

      <div className="pt-0.5">{renderRowActions(s)}</div>
    </div>
  )

  return (
    <div className={activeTab === 'create' ? 'space-y-6 pb-20 lg:pb-0' : 'space-y-6'}>
      <div className={detailStatement ? 'print:hidden' : undefined}>
        <div className="print:hidden">
          <PageHeader
            title="Bảng kê theo kỳ"
            description="Tạo bảng kê đối soát công nợ khách hàng và hàng chết xưởng theo kỳ"
          />
        </div>

        {demoState === 'loading' ? (
          <LoadingSkeleton variant="table" />
        ) : demoState === 'error' ? (
          <ErrorState />
        ) : demoState === 'empty' ? (
          <EmptyState title="Chưa có dữ liệu bảng kê" />
        ) : (
          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as 'create' | 'history')}
            className="space-y-4"
          >
            <TabsList className="w-full sm:w-fit print:hidden">
              <TabsTrigger value="create" className="cursor-pointer">
                Tạo bảng kê
              </TabsTrigger>
              <TabsTrigger value="history" className="cursor-pointer">
                Lịch sử chốt sổ
              </TabsTrigger>
            </TabsList>

            <TabsContent value="create" className="space-y-5">
              {/* Configuration Form */}
              <section
                aria-label="Cấu hình tạo bảng kê"
                className="rounded-xl border border-border bg-card p-4 sm:p-5 print:hidden"
              >
                <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
                  <div className="space-y-2 md:col-span-3">
                    <Label>Loại bảng kê</Label>
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      value={statementType}
                      onValueChange={handleTypeChange}
                      className="w-full"
                      aria-label="Loại bảng kê"
                    >
                      <ToggleGroupItem
                        value="CUSTOMER"
                        className="flex-1 cursor-pointer"
                      >
                        {labels.statementType.CUSTOMER}
                      </ToggleGroupItem>
                      <ToggleGroupItem
                        value="SUPPLIER"
                        className="flex-1 cursor-pointer"
                      >
                        {labels.statementType.SUPPLIER}
                      </ToggleGroupItem>
                    </ToggleGroup>
                  </div>

                  <div className="space-y-2 md:col-span-4">
                    <Label htmlFor="statement-party">
                      {labels.statementType[statementType]}
                    </Label>
                    {statementType === 'CUSTOMER' ? (
                      <CustomerCombobox
                        id="statement-party"
                        value={partyId}
                        onChange={handlePartyChange}
                      />
                    ) : (
                      <SupplierCombobox
                        id="statement-party"
                        value={partyId}
                        onChange={handlePartyChange}
                      />
                    )}
                  </div>

                  <div className="space-y-2 md:col-span-3">
                    <Label>Kỳ đối soát</Label>
                    <div className="w-full [&>button]:w-full">
                      <DateRangePicker
                        value={range}
                        onChange={handleRangeChange}
                        presets
                      />
                    </div>
                  </div>

                  <div className="hidden lg:block lg:col-span-2">
                    <Button
                      type="button"
                      disabled={!partyId || !range}
                      onClick={() => setPreviewActive(true)}
                      className="w-full cursor-pointer"
                    >
                      Xem trước
                    </Button>
                  </div>
                </div>

                {!partyId || !range ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Chọn {labels.statementType[statementType].toLowerCase()} và
                    kỳ đối soát để xem trước bảng kê.
                  </p>
                ) : null}
              </section>

              {/* Preview Section */}
              {previewActive && partyId && range ? (
                <div className="space-y-4">
                  {/* Late-entered transactions */}
                  {late.lines.length > 0 ? (
                    <Collapsible
                      open={lateOpen}
                      onOpenChange={setLateOpen}
                      className="rounded-xl border border-border bg-card print:hidden"
                    >
                      <CollapsibleTrigger asChild>
                        <button
                          type="button"
                          className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            {lateOpen ? (
                              <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                            ) : (
                              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                            )}
                            <span className="text-sm font-medium text-foreground">
                              Giao dịch kỳ trước chưa chốt ({late.lines.length})
                            </span>
                          </div>
                          <span className="shrink-0 text-sm font-medium text-muted-foreground tabular-nums">
                            {formatVnd(late.total)}
                          </span>
                        </button>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="border-t border-border px-4 py-3 space-y-3">
                        <ul className="divide-y divide-border rounded-lg border border-border bg-background/40">
                          {late.lines.map((l, idx) => (
                            <li
                              key={
                                l.saleItemId ??
                                l.seafoodDeadId ??
                                `late-${idx}`
                              }
                              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                                <span className="text-muted-foreground tabular-nums">
                                  {formatDate(l.transactionDate)}
                                </span>
                                <span className="font-medium text-foreground">
                                  {l.seafoodName}
                                </span>
                                <span className="text-muted-foreground tabular-nums">
                                  {formatQuantity(l.quantity)}
                                </span>
                              </div>
                              <span className="font-medium text-foreground tabular-nums">
                                {formatVnd(l.amount)}
                              </span>
                            </li>
                          ))}
                        </ul>

                        <div className="flex items-center gap-2.5 pt-1">
                          <Checkbox
                            id="include-late-checkbox"
                            checked={includeLate}
                            onCheckedChange={handleLateCheckboxChange}
                            className="cursor-pointer"
                          />
                          <Label
                            htmlFor="include-late-checkbox"
                            className="cursor-pointer text-sm font-medium"
                          >
                            Gộp giao dịch kỳ trước vào bảng kê này
                          </Label>
                        </div>
                      </CollapsibleContent>
                    </Collapsible>
                  ) : null}

                  {/* Preview Action Bar */}
                  <div className="flex flex-col gap-3 rounded-xl border border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
                    <div className="text-sm text-muted-foreground">
                      <span>Xem trước: </span>
                      <span className="font-medium text-foreground tabular-nums">
                        {preview.lines.length} dòng
                      </span>
                      <span> · Tổng </span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatVnd(preview.total)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <ExportMenu
                        fileName={`bang-ke-${partyName}-${effectiveStartDate}-${range.to}`}
                      />
                      <Button
                        type="button"
                        disabled={preview.lines.length === 0}
                        onClick={() => setCloseConfirmOpen(true)}
                        className="hidden cursor-pointer lg:inline-flex"
                      >
                        <FileCheck2 className="size-4" />
                        <span>Chốt bảng kê</span>
                      </Button>
                    </div>
                  </div>

                  {/* Document Preview */}
                  <StatementPreview
                    type={statementType}
                    partyName={partyName}
                    startDate={effectiveStartDate}
                    endDate={range.to}
                    lines={preview.lines}
                    total={preview.total}
                    renderTrace={
                      statementType === 'SUPPLIER'
                        ? renderSupplierTrace
                        : undefined
                    }
                  />
                </div>
              ) : null}
            </TabsContent>

            <TabsContent value="history" className="space-y-4 print:hidden">
              <FilterBar
                onReset={() => {
                  setTypeFilter('ALL')
                  setStatusFilter('ALL')
                }}
              >
                <Select
                  value={typeFilter}
                  onValueChange={(v) =>
                    setTypeFilter(v as 'ALL' | StatementType)
                  }
                >
                  <SelectTrigger
                    aria-label="Lọc theo loại bảng kê"
                    className="w-full cursor-pointer sm:w-44"
                  >
                    <SelectValue placeholder="Loại bảng kê" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL" className="cursor-pointer">
                      Tất cả loại
                    </SelectItem>
                    <SelectItem value="CUSTOMER" className="cursor-pointer">
                      {labels.statementType.CUSTOMER}
                    </SelectItem>
                    <SelectItem value="SUPPLIER" className="cursor-pointer">
                      {labels.statementType.SUPPLIER}
                    </SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={statusFilter}
                  onValueChange={(v) =>
                    setStatusFilter(v as 'ALL' | StatementStatus)
                  }
                >
                  <SelectTrigger
                    aria-label="Lọc theo trạng thái"
                    className="w-full cursor-pointer sm:w-48"
                  >
                    <SelectValue placeholder="Trạng thái" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL" className="cursor-pointer">
                      Tất cả trạng thái
                    </SelectItem>
                    <SelectItem value="CLOSED" className="cursor-pointer">
                      {labels.statementStatus.CLOSED}
                    </SelectItem>
                    <SelectItem value="SETTLED" className="cursor-pointer">
                      {labels.statementStatus.SETTLED}
                    </SelectItem>
                    <SelectItem value="CANCELLED" className="cursor-pointer">
                      {labels.statementStatus.CANCELLED}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FilterBar>

              <DataTable
                columns={historyColumns}
                rows={filteredStatements}
                getRowId={(s) => s.id}
                mobileCard={renderHistoryMobileCard}
                empty={<EmptyState title="Không có bảng kê phù hợp" />}
              />
            </TabsContent>
          </Tabs>
        )}

        {/* Mobile Sticky Action Bar */}
        {demoState === 'ready' && activeTab === 'create' ? (
          <div className="fixed inset-x-0 bottom-16 z-30 border-t border-border bg-card/95 px-4 py-2.5 backdrop-blur-sm lg:hidden print:hidden">
            {!previewActive ? (
              <Button
                type="button"
                disabled={!partyId || !range}
                onClick={() => setPreviewActive(true)}
                className="w-full cursor-pointer"
              >
                Xem trước
              </Button>
            ) : (
              <Button
                type="button"
                disabled={preview.lines.length === 0}
                onClick={() => setCloseConfirmOpen(true)}
                className="w-full cursor-pointer"
              >
                <FileCheck2 className="size-4" />
                <span>Chốt bảng kê</span>
              </Button>
            )}
          </div>
        ) : null}
      </div>

      {/* Confirm widening period for late transactions */}
      <ConfirmDialog
        open={lateConfirmOpen}
        onOpenChange={setLateConfirmOpen}
        title="Xác nhận gộp giao dịch kỳ trước"
        description={
          range && late.lines.length > 0 ? (
            <div className="space-y-2">
              <p>
                Bảng kê sẽ mở rộng kỳ đối soát từ{' '}
                <span className="font-medium text-foreground tabular-nums">
                  {formatDate(earliestLateDate)}
                </span>{' '}
                đến{' '}
                <span className="font-medium text-foreground tabular-nums">
                  {formatDate(range.to)}
                </span>{' '}
                để bao gồm {late.lines.length} giao dịch kỳ trước chưa chốt.
              </p>
            </div>
          ) : null
        }
        confirmLabel="Gộp vào bảng kê"
        onConfirm={() => {
          setIncludeLate(true)
          setLateConfirmOpen(false)
        }}
      />

      {/* Confirm closing statement */}
      <ConfirmDialog
        open={closeConfirmOpen}
        onOpenChange={setCloseConfirmOpen}
        title="Xác nhận chốt bảng kê"
        description={
          range ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <p>
                  {labels.statementType[statementType]}:{' '}
                  <span className="font-medium text-foreground">
                    {partyName}
                  </span>
                </p>
                <p className="tabular-nums">
                  Kỳ đối soát:{' '}
                  <span className="font-medium text-foreground">
                    {formatDate(effectiveStartDate)} – {formatDate(range.to)}
                  </span>
                </p>
                <p className="tabular-nums">
                  Số dòng:{' '}
                  <span className="font-medium text-foreground">
                    {preview.lines.length}
                  </span>
                </p>
                <p className="tabular-nums">
                  Tổng tiền:{' '}
                  <span className="font-semibold text-foreground">
                    {formatVnd(preview.total)}
                  </span>
                </p>
              </div>

              {statementType === 'SUPPLIER' && supplierUnallocated > 0 ? (
                <Alert className="border-[var(--warning)]/40 bg-[var(--warning-bg)] text-[var(--warning)]">
                  <AlertTriangle className="size-4" />
                  <AlertTitle>Cảnh báo hàng chết chưa phân bổ</AlertTitle>
                  <AlertDescription className="text-[var(--warning)]">
                    {formatQuantity(supplierUnallocated)} hàng chết từ khách
                    trong kỳ chưa được lập phiếu cua chết với xưởng.
                  </AlertDescription>
                </Alert>
              ) : null}
            </div>
          ) : null
        }
        confirmLabel="Chốt bảng kê"
        onConfirm={handleConfirmCloseStatement}
      />

      {/* Read-only Detail Dialog for historical statement */}
      <Dialog
        open={Boolean(detailStatement)}
        onOpenChange={(open) => {
          if (!open) setDetailStatement(null)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl print:static print:max-h-none print:max-w-none print:translate-x-0 print:translate-y-0 print:border-0 print:p-0 print:shadow-none">
          {detailStatement ? (
            <>
              <DialogHeader className="print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <DialogTitle className="tabular-nums">
                      Chi tiết bảng kê {detailStatement.id}
                    </DialogTitle>
                    {renderStatusBadge(detailStatement.status)}
                  </div>
                  <ExportMenu
                    fileName={`bang-ke-${detailStatement.partyName}-${detailStatement.startDate}-${detailStatement.endDate}`}
                  />
                </div>
              </DialogHeader>
              <StatementPreview
                type={detailStatement.type}
                partyName={detailStatement.partyName}
                startDate={detailStatement.startDate}
                endDate={detailStatement.endDate}
                lines={detailLines}
                total={detailStatement.totalAmount}
                renderTrace={
                  detailStatement.type === 'SUPPLIER'
                    ? renderSupplierTrace
                    : undefined
                }
              />
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Confirm settling statement */}
      <ConfirmDialog
        open={Boolean(settleTarget)}
        onOpenChange={(open) => {
          if (!open) setSettleTarget(null)
        }}
        title="Xác nhận thanh toán bảng kê"
        description={
          settleTarget ? (
            <p>
              Đánh dấu bảng kê{' '}
              <span className="font-medium text-foreground tabular-nums">
                {settleTarget.id}
              </span>{' '}
              ({settleTarget.partyName}) số tiền{' '}
              <span className="font-semibold text-foreground tabular-nums">
                {formatVnd(settleTarget.totalAmount)}
              </span>{' '}
              là đã thanh toán?
            </p>
          ) : null
        }
        confirmLabel="Đánh dấu đã thanh toán"
        onConfirm={handleConfirmSettle}
      />

      {/* Confirm cancelling statement */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null)
        }}
        title="Xác nhận hủy chốt bảng kê"
        description={
          cancelTarget ? (
            <p>
              Hủy chốt bảng kê{' '}
              <span className="font-medium text-foreground tabular-nums">
                {cancelTarget.id}
              </span>{' '}
              ({cancelTarget.partyName})? Các giao dịch trong bảng kê này sẽ
              được mở khóa để chốt lại.
            </p>
          ) : null
        }
        confirmLabel="Hủy chốt"
        tone="destructive"
        onConfirm={handleConfirmCancel}
      />
    </div>
  )
}
