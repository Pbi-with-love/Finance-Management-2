import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  AlertCircle,
  CheckCircle2,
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
import { SearchInput } from '@/components/shared/SearchInput'
import {
  StatusBadge,
  type StatusBadgeTone,
} from '@/components/shared/StatusBadge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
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
import {
  buildStatementLines,
  findOverlappingStatement,
  matchesStatementFilter,
  nextStatementStart,
  type DraftStatementLine,
} from '@/lib/calc'
import {
  formatDate,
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

  // Tab 1: Create statement state (customer only)
  const [partyId, setPartyId] = useState<string | null>(null)
  const [range, setRange] = useState<DateRangeValue | null>(() =>
    defaultMonthRange(),
  )
  const [previewActive, setPreviewActive] = useState(false)
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false)

  // Tab 2: Statement history state
  const [search, setSearch] = useState('')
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

  const partyName = useMemo(() => {
    if (!partyId) return ''
    return customerMap.get(partyId)?.name ?? ''
  }, [customerMap, partyId])

  const overlap = useMemo(
    () =>
      partyId && range
        ? findOverlappingStatement(store.statements, {
            type: 'CUSTOMER',
            partyId,
            startDate: range.from,
            endDate: range.to,
          })
        : null,
    [partyId, range, store.statements],
  )

  const overlapMessage = overlap
    ? `Kỳ bảng kê trùng với ${overlap.id} (${formatDate(overlap.startDate)} – ${formatDate(overlap.endDate)})`
    : null

  const preview = useMemo(() => {
    if (!previewActive || !partyId || !range) {
      return { lines: [] as DraftStatementLine[], total: 0 }
    }
    return buildStatementLines(store, {
      type: 'CUSTOMER',
      partyId,
      startDate: range.from,
      endDate: range.to,
    })
  }, [partyId, previewActive, range, store])

  const filteredStatements = useMemo(() => {
    return store.statements
      .filter((s) =>
        matchesStatementFilter(s, {
          query: search,
          type: typeFilter,
          status: statusFilter,
        }),
      )
      .sort((a, b) => {
        if (a.closedAt !== b.closedAt) {
          return b.closedAt.localeCompare(a.closedAt)
        }
        return b.id.localeCompare(a.id)
      })
  }, [search, statusFilter, store.statements, typeFilter])

  const detailLines = useMemo(() => {
    if (!detailStatement) return []
    return store.statementItems.filter(
      (item) => item.statementId === detailStatement.id,
    )
  }, [detailStatement, store.statementItems])

  const handlePartyChange = (nextId: string | null) => {
    setPartyId(nextId)
    setPreviewActive(false)
    if (!nextId) return
    const next = nextStatementStart(store.statements, {
      type: 'CUSTOMER',
      partyId: nextId,
    })
    if (next !== null && range && next > range.from) {
      setRange({ from: next, to: range.to >= next ? range.to : next })
    }
  }

  const handleRangeChange = (nextRange: DateRangeValue | null) => {
    setRange(nextRange)
    setPreviewActive(false)
  }

  const handleConfirmCloseStatement = () => {
    if (!partyId || !range) return
    try {
      const stmt = store.closeStatement({
        type: 'CUSTOMER',
        partyId,
        startDate: range.from,
        endDate: range.to,
      })
      toast.success(`Đã chốt bảng kê ${stmt.id}`)
      setCloseConfirmOpen(false)
      setPreviewActive(false)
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
                  <div className="space-y-2 md:col-span-6 lg:col-span-5">
                    <Label htmlFor="statement-party">
                      {labels.statementType.CUSTOMER}
                    </Label>
                    <CustomerCombobox
                      id="statement-party"
                      value={partyId}
                      onChange={handlePartyChange}
                    />
                  </div>

                  <div className="space-y-2 md:col-span-6 lg:col-span-5">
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
                      disabled={!partyId || !range || Boolean(overlap)}
                      onClick={() => setPreviewActive(true)}
                      className="w-full cursor-pointer"
                    >
                      Xem trước
                    </Button>
                  </div>
                </div>

                {!partyId || !range ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Chọn khách hàng và kỳ đối soát để xem trước bảng kê.
                  </p>
                ) : null}

                <p className="mt-3 text-xs text-muted-foreground">
                  Bảng kê xưởng được tạo từ{' '}
                  <Link
                    to="/dead-seafood"
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    trang Cua chết
                  </Link>
                </p>
              </section>

              {overlapMessage ? (
                <Alert
                  variant="destructive"
                  className="border-destructive/40 bg-[var(--destructive-bg)] print:hidden"
                >
                  <AlertCircle aria-hidden="true" />
                  <AlertDescription className="tabular-nums">
                    {overlapMessage}
                  </AlertDescription>
                </Alert>
              ) : null}

              {/* Preview Section */}
              {previewActive && partyId && range ? (
                <div className="space-y-4">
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
                        fileName={`bang-ke-${partyName}-${range.from}-${range.to}`}
                      />
                      <Button
                        type="button"
                        disabled={preview.lines.length === 0 || Boolean(overlap)}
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
                    type="CUSTOMER"
                    partyName={partyName}
                    startDate={range.from}
                    endDate={range.to}
                    lines={preview.lines}
                    total={preview.total}
                  />
                </div>
              ) : null}
            </TabsContent>

            <TabsContent value="history" className="space-y-4 print:hidden">
              <FilterBar
                onReset={() => {
                  setSearch('')
                  setTypeFilter('ALL')
                  setStatusFilter('ALL')
                }}
              >
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Tìm theo tên đối tác hoặc mã BK…"
                />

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
                disabled={!partyId || !range || Boolean(overlap)}
                onClick={() => setPreviewActive(true)}
                className="w-full cursor-pointer"
              >
                Xem trước
              </Button>
            ) : (
              <Button
                type="button"
                disabled={preview.lines.length === 0 || Boolean(overlap)}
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

      {/* Confirm closing statement */}
      <ConfirmDialog
        open={closeConfirmOpen}
        onOpenChange={setCloseConfirmOpen}
        title="Xác nhận chốt bảng kê"
        description={
          range ? (
            <div className="space-y-1">
              <p>
                {labels.statementType.CUSTOMER}:{' '}
                <span className="font-medium text-foreground">
                  {partyName}
                </span>
              </p>
              <p className="tabular-nums">
                Kỳ đối soát:{' '}
                <span className="font-medium text-foreground">
                  {formatDate(range.from)} – {formatDate(range.to)}
                </span>
              </p>
              <p className="tabular-nums">
                Số loại:{' '}
                <span className="font-medium text-foreground">
                  {new Set(preview.lines.map((l) => l.seafoodName)).size}
                </span>
              </p>
              <p className="tabular-nums">
                Tổng tiền:{' '}
                <span className="font-semibold text-foreground">
                  {formatVnd(preview.total)}
                </span>
              </p>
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
