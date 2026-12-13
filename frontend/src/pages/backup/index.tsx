import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileJson,
  FileUp,
  Loader2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatDate } from '@/lib/format'
import { useStore } from '@/mock/store'
import type { BackupRecord } from '@/mock/types'
import { cn } from '@/lib/utils'

const IMPORT_STEPS = [
  { num: 1, label: 'Tải tệp' },
  { num: 2, label: 'Kiểm tra cấu trúc' },
  { num: 3, label: 'Xem trước' },
  { num: 4, label: 'Bản ghi lỗi/trùng' },
  { num: 5, label: 'Xác nhận' },
  { num: 6, label: 'Kết quả' },
] as const

type ImportStep = (typeof IMPORT_STEPS)[number]['num']

interface PreviewEntityRow {
  entity: string
  added: number
  duplicate: number
  invalid: number
}

const PREVIEW_ENTITIES: readonly PreviewEntityRow[] = [
  { entity: 'Khách hàng', added: 4, duplicate: 2, invalid: 0 },
  { entity: 'Xưởng', added: 2, duplicate: 1, invalid: 0 },
  { entity: 'Hải sản', added: 3, duplicate: 1, invalid: 0 },
  { entity: 'Bảng giá', added: 18, duplicate: 4, invalid: 1 },
  { entity: 'Phiếu khách', added: 12, duplicate: 3, invalid: 1 },
  { entity: 'Phiếu cua chết', added: 5, duplicate: 1, invalid: 0 },
  { entity: 'Bảng kê', added: 3, duplicate: 1, invalid: 0 },
]

const TOTAL_IMPORT_ADDED = PREVIEW_ENTITIES.reduce((s, r) => s + r.added, 0)
const TOTAL_IMPORT_DUPLICATE = PREVIEW_ENTITIES.reduce(
  (s, r) => s + r.duplicate,
  0,
)
const TOTAL_IMPORT_INVALID = PREVIEW_ENTITIES.reduce((s, r) => s + r.invalid, 0)
const TOTAL_IMPORT_SKIPPED = TOTAL_IMPORT_DUPLICATE + TOTAL_IMPORT_INVALID

interface ConflictSampleRow {
  id: string
  entity: string
  identifier: string
  kind: 'DUPLICATE' | 'INVALID'
  reason: string
}

const CONFLICT_SAMPLE_ROWS: readonly ConflictSampleRow[] = [
  {
    id: 'c-1',
    entity: 'Khách hàng',
    identifier: 'KH001 — Nhà hàng Biển Xanh',
    kind: 'DUPLICATE',
    reason: 'Mã khách hàng đã tồn tại trên hệ thống.',
  },
  {
    id: 'c-2',
    entity: 'Xưởng',
    identifier: 'XU001 — Xưởng Cà Mau',
    kind: 'DUPLICATE',
    reason: 'Mã xưởng đã tồn tại trên hệ thống.',
  },
  {
    id: 'c-3',
    entity: 'Hải sản',
    identifier: 'HS001 — Cua gạch',
    kind: 'DUPLICATE',
    reason: 'Loại hải sản đã có trong danh mục.',
  },
  {
    id: 'c-4',
    entity: 'Bảng giá',
    identifier: 'HS002 · 05/12/2026',
    kind: 'INVALID',
    reason: 'Đơn giá âm (-50.000 ₫) không hợp lệ.',
  },
  {
    id: 'c-5',
    entity: 'Phiếu khách',
    identifier: 'PK0098',
    kind: 'INVALID',
    reason: 'Thiếu mã khách hàng tham chiếu (customerId).',
  },
  {
    id: 'c-6',
    entity: 'Phiếu khách',
    identifier: 'PK0012',
    kind: 'DUPLICATE',
    reason: 'Số phiếu đã tồn tại trên hệ thống.',
  },
]

function formatBackupDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return formatDate(iso.slice(0, 10))
  }
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const parts = formatter.formatToParts(date)
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970'
  const month = parts.find((p) => p.type === 'month')?.value ?? '01'
  const day = parts.find((p) => p.type === 'day')?.value ?? '01'
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00'
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00'
  return `${formatDate(`${year}-${month}-${day}`)} · ${hour}:${minute}`
}

function isJsonFileName(name: string): boolean {
  return /\.json$/i.test(name.trim())
}

export default function BackupPage() {
  const { backups, createBackup } = useStore()

  // Section 1: Sao lưu states
  const [creatingBackup, setCreatingBackup] = useState(false)
  const [exportingAll, setExportingAll] = useState(false)
  const [downloadingLatest, setDownloadingLatest] = useState(false)
  const [downloadingRowId, setDownloadingRowId] = useState<string | null>(null)

  // Section 2: Nhập dữ liệu cũ states (never calls importData)
  const [importStep, setImportStep] = useState<ImportStep>(1)
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [isValidatingSchema, setIsValidatingSchema] = useState(false)
  const [schemaError, setSchemaError] = useState<boolean>(false)
  const importFileInputRef = useRef<HTMLInputElement | null>(null)

  // Section 3: Khôi phục dialog states (never calls restoreData)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [gate1Loading, setGate1Loading] = useState(false)
  const [gate1Done, setGate1Done] = useState(false)
  const [gate2Loading, setGate2Loading] = useState(false)
  const [gate2Done, setGate2Done] = useState(false)
  const [gate2FileName, setGate2FileName] = useState<string | null>(null)
  const [gate2Error, setGate2Error] = useState<string | null>(null)
  const [confirmText, setConfirmText] = useState('')
  const [restoring, setRestoring] = useState(false)
  const [restoreProgress, setRestoreProgress] = useState(0)
  const [restoreDone, setRestoreDone] = useState(false)
  const restoreFileInputRef = useRef<HTMLInputElement | null>(null)

  // Track active timers so we clean them up cleanly on unmount / reset
  const timersRef = useRef<number[]>([])
  const restoreIntervalRef = useRef<number | null>(null)

  const registerTimeout = (fn: () => void, ms: number): number => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id)
      fn()
    }, ms)
    timersRef.current.push(id)
    return id
  }

  const clearRestoreInterval = () => {
    if (restoreIntervalRef.current !== null) {
      window.clearInterval(restoreIntervalRef.current)
      restoreIntervalRef.current = null
    }
  }

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id)
      }
      clearRestoreInterval()
    }
  }, [])

  const sortedBackups = useMemo(
    () =>
      [...backups].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      ),
    [backups],
  )
  const latestBackup = sortedBackups[0] ?? null

  // Section 1 handlers
  const handleCreateBackup = () => {
    if (creatingBackup) return
    setCreatingBackup(true)
    registerTimeout(() => {
      createBackup()
      setCreatingBackup(false)
      toast.success('Đã tạo bản sao lưu mới')
    }, 800)
  }

  const handleExportAll = () => {
    if (exportingAll) return
    setExportingAll(true)
    registerTimeout(() => {
      setExportingAll(false)
      toast.success('Đã xuất toàn bộ dữ liệu (bản mẫu)')
    }, 600)
  }

  const handleDownloadJson = (rowId?: string) => {
    if (rowId) {
      if (downloadingRowId) return
      setDownloadingRowId(rowId)
      registerTimeout(() => {
        setDownloadingRowId(null)
        toast.success('Đã tải tệp sao lưu JSON (bản mẫu)')
      }, 600)
      return
    }
    if (downloadingLatest) return
    setDownloadingLatest(true)
    registerTimeout(() => {
      setDownloadingLatest(false)
      toast.success('Đã tải tệp sao lưu JSON (bản mẫu)')
    }, 600)
  }

  // Section 2 handlers
  const resetImportFlow = () => {
    setImportStep(1)
    setSelectedFileName(null)
    setFileError(null)
    setIsDragging(false)
    setIsValidatingSchema(false)
    setSchemaError(false)
    if (importFileInputRef.current) {
      importFileInputRef.current.value = ''
    }
  }

  const startSchemaCheck = (fileName: string, shouldFail: boolean) => {
    setFileError(null)
    setSelectedFileName(fileName)
    setSchemaError(false)
    setIsValidatingSchema(true)
    setImportStep(2)
    registerTimeout(() => {
      setIsValidatingSchema(false)
      setSchemaError(shouldFail)
    }, 450)
  }

  const handleImportFilePicked = (file: File | undefined) => {
    if (!file) return
    if (!isJsonFileName(file.name)) {
      setFileError(
        `Tệp "${file.name}" không đúng định dạng. Vui lòng chọn tệp có đuôi .json.`,
      )
      return
    }
    startSchemaCheck(file.name, false)
  }

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    handleImportFilePicked(file)
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    handleImportFilePicked(file)
  }

  // Section 3 handlers
  const resetRestoreDialog = () => {
    clearRestoreInterval()
    setGate1Loading(false)
    setGate1Done(false)
    setGate2Loading(false)
    setGate2Done(false)
    setGate2FileName(null)
    setGate2Error(null)
    setConfirmText('')
    setRestoring(false)
    setRestoreProgress(0)
    setRestoreDone(false)
    if (restoreFileInputRef.current) {
      restoreFileInputRef.current.value = ''
    }
  }

  const handleRestoreDialogChange = (open: boolean) => {
    setRestoreOpen(open)
    if (!open) {
      resetRestoreDialog()
    }
  }

  const handleGate1Backup = () => {
    if (gate1Loading || gate1Done || restoring) return
    setGate1Loading(true)
    registerTimeout(() => {
      createBackup()
      setGate1Loading(false)
      setGate1Done(true)
      toast.success('Đã tạo bản sao lưu an toàn trước khi khôi phục')
    }, 500)
  }

  const runGate2Validation = (fileName: string) => {
    setGate2Error(null)
    setGate2Loading(true)
    setGate2Done(false)
    setGate2FileName(fileName)
    registerTimeout(() => {
      setGate2Loading(false)
      setGate2Done(true)
    }, 400)
  }

  const handleGate2FileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!isJsonFileName(file.name)) {
      setGate2Done(false)
      setGate2FileName(null)
      setGate2Error('Chỉ chấp nhận tệp sao lưu có đuôi .json.')
      return
    }
    runGate2Validation(file.name)
  }

  const allThreeGatesPassed =
    gate1Done && gate2Done && confirmText.trim() === 'KHÔI PHỤC'

  const handleConfirmRestore = () => {
    if (!allThreeGatesPassed || restoring || restoreDone) return
    setRestoring(true)
    setRestoreProgress(10)
    clearRestoreInterval()
    let current = 10
    restoreIntervalRef.current = window.setInterval(() => {
      current = Math.min(100, current + 15)
      setRestoreProgress(current)
      if (current >= 100) {
        clearRestoreInterval()
        setRestoring(false)
        setRestoreDone(true)
      }
    }, 110)
  }

  const backupColumns: DataTableColumn<BackupRecord>[] = [
    {
      key: 'id',
      header: 'Mã',
      cell: (row) => (
        <span className="font-medium tabular-nums text-foreground">
          {row.id}
        </span>
      ),
    },
    {
      key: 'createdAt',
      header: 'Thời gian',
      cell: (row) => (
        <span className="tabular-nums text-foreground">
          {formatBackupDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'kind',
      header: 'Loại',
      cell: (row) => (
        <StatusBadge tone={row.kind === 'MANUAL' ? 'info' : 'neutral'}>
          {row.kind === 'MANUAL' ? 'Thủ công' : 'Tự động'}
        </StatusBadge>
      ),
    },
    {
      key: 'sizeKb',
      header: 'Dung lượng',
      align: 'right',
      cell: (row) => (
        <span className="tabular-nums text-muted-foreground">
          {row.sizeKb} KB
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => {
        const isRowLoading = downloadingRowId === row.id
        return (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={Boolean(downloadingRowId)}
            onClick={() => handleDownloadJson(row.id)}
            className="cursor-pointer"
          >
            {isRowLoading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            <span>Tải JSON</span>
          </Button>
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sao lưu & dữ liệu"
        description="Tạo bản sao lưu định kỳ, nhập dữ liệu từ hệ thống cũ và khôi phục dữ liệu an toàn."
      />

      {/* Section 1: Sao lưu */}
      <section
        aria-labelledby="backup-section-heading"
        className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1">
            <h2
              id="backup-section-heading"
              className="text-section-title text-foreground"
            >
              Sao lưu
            </h2>
            <p className="text-sm text-muted-foreground">
              Lần sao lưu gần nhất:{' '}
              <span className="font-medium tabular-nums text-foreground">
                {latestBackup
                  ? `${formatBackupDateTime(latestBackup.createdAt)} (${latestBackup.id} · ${latestBackup.sizeKb} KB)`
                  : 'Chưa có bản sao lưu'}
              </span>
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Button
              type="button"
              disabled={creatingBackup}
              onClick={handleCreateBackup}
              className="cursor-pointer"
            >
              {creatingBackup ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <DatabaseBackup className="size-4" />
              )}
              <span>Tạo bản sao lưu</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={exportingAll}
              onClick={handleExportAll}
              className="cursor-pointer"
            >
              {exportingAll ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <FileJson className="size-4" />
              )}
              <span>Xuất toàn bộ dữ liệu</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={downloadingLatest}
              onClick={() => handleDownloadJson()}
              className="cursor-pointer"
            >
              {downloadingLatest ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Download className="size-4" />
              )}
              <span>Tải JSON</span>
            </Button>
          </div>
        </div>

        <Alert className="border-[var(--info)]/25 bg-[var(--info-bg)]/40 text-foreground">
          <ShieldCheck className="size-4 text-[var(--info)]" />
          <AlertTitle>Bảo mật dữ liệu sao lưu</AlertTitle>
          <AlertDescription className="text-foreground/80">
            Bản sao lưu chỉ chứa dữ liệu nghiệp vụ, không bao giờ chứa mật
            khẩu, API key hay khóa bảo mật.
          </AlertDescription>
        </Alert>

        <div className="space-y-3">
          <h3 className="text-card-title text-foreground">Lịch sử sao lưu</h3>
          <DataTable
            columns={backupColumns}
            rows={sortedBackups}
            getRowId={(row) => row.id}
            pageSize={10}
            mobileCard={(row) => {
              const isRowLoading = downloadingRowId === row.id
              return (
                <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-medium tabular-nums text-foreground">
                        {row.id}
                      </span>
                      <StatusBadge
                        tone={row.kind === 'MANUAL' ? 'info' : 'neutral'}
                      >
                        {row.kind === 'MANUAL' ? 'Thủ công' : 'Tự động'}
                      </StatusBadge>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={Boolean(downloadingRowId)}
                      onClick={() => handleDownloadJson(row.id)}
                      className="cursor-pointer"
                    >
                      {isRowLoading ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Download className="size-3.5" />
                      )}
                      <span>Tải JSON</span>
                    </Button>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5 text-xs text-muted-foreground">
                    <span className="tabular-nums">
                      {formatBackupDateTime(row.createdAt)}
                    </span>
                    <span className="tabular-nums font-medium text-foreground">
                      {row.sizeKb} KB
                    </span>
                  </div>
                </div>
              )
            }}
          />
        </div>
      </section>

      {/* Section 2: Nhập dữ liệu cũ */}
      <section
        aria-labelledby="import-section-heading"
        className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6"
      >
        <div className="space-y-1">
          <h2
            id="import-section-heading"
            className="text-section-title text-foreground"
          >
            Nhập dữ liệu cũ
          </h2>
          <p className="text-sm text-muted-foreground">
            Nhập bổ sung dữ liệu từ tệp JSON. Bản ghi trùng mã sẽ tự động bỏ
            qua và không ghi đè dữ liệu hiện có.
          </p>
        </div>

        {/* Compact 6-step visual stepper (wraps cleanly on 390px) */}
        <ol
          aria-label="Các bước nhập dữ liệu cũ"
          className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6"
        >
          {IMPORT_STEPS.map((s) => {
            const isActive = importStep === s.num
            const isCompleted = importStep > s.num
            const isStepError = isActive && s.num === 2 && schemaError
            return (
              <li
                key={s.num}
                aria-current={isActive ? 'step' : undefined}
                className={cn(
                  'flex min-w-0 items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors',
                  isStepError
                    ? 'border-destructive/50 bg-destructive-bg/40 font-medium text-destructive'
                    : isActive
                      ? 'border-primary bg-primary-light/60 font-medium text-primary'
                      : isCompleted
                        ? 'border-border bg-muted/60 text-foreground'
                        : 'border-border bg-background text-muted-foreground',
                )}
              >
                <span
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums',
                    isStepError
                      ? 'bg-destructive text-white'
                      : isActive
                        ? 'bg-primary text-primary-foreground'
                        : isCompleted
                          ? 'bg-[var(--success)] text-white'
                          : 'bg-muted text-muted-foreground',
                  )}
                >
                  {isCompleted ? '✓' : s.num}
                </span>
                <span className="truncate">{s.label}</span>
              </li>
            )
          })}
        </ol>

        {/* Step 1: Tải tệp */}
        {importStep === 1 ? (
          <div className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setIsDragging(true)
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={cn(
                'flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors',
                isDragging
                  ? 'border-primary bg-primary-light/30'
                  : 'border-border bg-muted/20 hover:border-primary/50',
              )}
            >
              <div className="flex size-11 items-center justify-center rounded-full bg-primary-light text-primary">
                <Upload className="size-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">
                  Kéo thả tệp sao lưu .json vào đây hoặc chọn từ máy
                </p>
                <p className="text-xs text-muted-foreground">
                  Chỉ hỗ trợ định dạng JSON xuất từ hệ thống quản lý hải sản
                </p>
              </div>

              <input
                ref={importFileInputRef}
                id="import-json-file"
                type="file"
                accept=".json"
                onChange={handleFileInputChange}
                className="sr-only"
                aria-label="Chọn tệp dữ liệu JSON"
              />

              <Button
                type="button"
                variant="outline"
                onClick={() => importFileInputRef.current?.click()}
                className="cursor-pointer"
              >
                <FileUp className="size-4" />
                <span>Chọn tệp .json</span>
              </Button>
            </div>

            {fileError ? (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive-bg/40 px-3.5 py-2.5 text-sm text-destructive"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{fileError}</span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setFileError(null)}
                  className="h-auto shrink-0 cursor-pointer px-2 py-1 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  Hủy
                </Button>
              </div>
            ) : null}

            <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:flex-wrap sm:items-center">
              <span className="text-xs text-muted-foreground sm:mr-1">
                Dùng nhanh dữ liệu mô phỏng:
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => startSchemaCheck('du-lieu-cu-hop-le.json', false)}
                className="cursor-pointer"
              >
                Dùng tệp mẫu hợp lệ
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => startSchemaCheck('du-lieu-cu-loi.json', true)}
                className="cursor-pointer"
              >
                Dùng tệp mẫu lỗi
              </Button>
            </div>
          </div>
        ) : null}

        {/* Step 2: Kiểm tra cấu trúc */}
        {importStep === 2 ? (
          <div className="space-y-4">
            {isValidatingSchema ? (
              <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/30 p-5">
                <Loader2 className="size-5 animate-spin text-primary" />
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-foreground">
                    Đang kiểm tra cấu trúc tệp…
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Tệp: {selectedFileName}
                  </p>
                </div>
              </div>
            ) : schemaError ? (
              <Alert variant="destructive" className="bg-destructive-bg/25">
                <AlertCircle className="size-4" />
                <AlertTitle>Cấu trúc tệp không hợp lệ</AlertTitle>
                <AlertDescription className="space-y-2 text-destructive/90">
                  <p>
                    Tệp <span className="font-medium">{selectedFileName}</span>{' '}
                    không đúng cấu trúc dữ liệu chuẩn:
                  </p>
                  <ul className="list-disc space-y-1 pl-4 text-xs">
                    <li>Thiếu trường bắt buộc &quot;seafood&quot; (mảng danh mục hải sản).</li>
                    <li>Trường &quot;saleDate&quot; sai định dạng YYYY-MM-DD tại dòng #8.</li>
                    <li>Giá trị &quot;unitPrice&quot; không phải số hợp lệ tại dòng #14.</li>
                  </ul>
                </AlertDescription>
              </Alert>
            ) : (
              <Alert className="border-[var(--success)]/30 bg-[var(--success-bg)]/40 text-foreground">
                <CheckCircle2 className="size-4 text-[var(--success)]" />
                <AlertTitle>Cấu trúc tệp hợp lệ</AlertTitle>
                <AlertDescription className="text-foreground/80">
                  Tệp <span className="font-medium">{selectedFileName}</span> đã
                  vượt qua bước kiểm tra cấu trúc cho cả 7 nhóm dữ liệu. Nhấn
                  &quot;Tiếp tục&quot; để xem trước chi tiết.
                </AlertDescription>
              </Alert>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => resetImportFlow()}
                  className="cursor-pointer"
                >
                  <ArrowLeft className="size-4" />
                  <span>Quay lại</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={resetImportFlow}
                  className="cursor-pointer text-muted-foreground"
                >
                  Hủy
                </Button>
              </div>

              {!isValidatingSchema && schemaError ? (
                <Button
                  type="button"
                  onClick={resetImportFlow}
                  className="cursor-pointer"
                >
                  <RotateCcw className="size-4" />
                  <span>Thử lại</span>
                </Button>
              ) : null}

              {!isValidatingSchema && !schemaError ? (
                <Button
                  type="button"
                  onClick={() => setImportStep(3)}
                  className="cursor-pointer"
                >
                  <span>Tiếp tục</span>
                  <ArrowRight className="size-4" />
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Step 3: Xem trước */}
        {importStep === 3 ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                Xem trước số lượng bản ghi từ{' '}
                <span className="font-medium text-foreground">
                  {selectedFileName}
                </span>
              </p>
              <StatusBadge tone="warning">
                Trùng mã: Bỏ qua, không ghi đè
              </StatusBadge>
            </div>

            {/* Mobile cards */}
            <div className="space-y-2.5 md:hidden">
              {PREVIEW_ENTITIES.map((row) => (
                <div
                  key={row.entity}
                  className="space-y-2 rounded-lg border border-border bg-background p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">
                      {row.entity}
                    </span>
                    <span className="text-xs tabular-nums text-[var(--success)] font-medium">
                      Mới: {row.added}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      Trùng (Bỏ qua, không ghi đè):{' '}
                      <strong className="tabular-nums text-foreground">
                        {row.duplicate}
                      </strong>
                    </span>
                    <span>
                      Lỗi:{' '}
                      <strong className="tabular-nums text-foreground">
                        {row.invalid}
                      </strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-hidden rounded-xl border border-border md:block">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead>Nhóm dữ liệu</TableHead>
                    <TableHead className="text-right">Mới</TableHead>
                    <TableHead className="text-right">
                      Trùng (Bỏ qua, không ghi đè)
                    </TableHead>
                    <TableHead className="text-right">Lỗi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PREVIEW_ENTITIES.map((row) => (
                    <TableRow key={row.entity}>
                      <TableCell className="font-medium">
                        {row.entity}
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-medium text-[var(--success)]">
                        {row.added}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {row.duplicate}{' '}
                        <span className="text-xs">(Bỏ qua, không ghi đè)</span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-destructive">
                        {row.invalid}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setImportStep(2)}
                  className="cursor-pointer"
                >
                  <ArrowLeft className="size-4" />
                  <span>Quay lại</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={resetImportFlow}
                  className="cursor-pointer text-muted-foreground"
                >
                  Hủy
                </Button>
              </div>
              <Button
                type="button"
                onClick={() => setImportStep(4)}
                className="cursor-pointer"
              >
                <span>Tiếp tục</span>
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>
        ) : null}

        {/* Step 4: Bản ghi lỗi/trùng */}
        {importStep === 4 ? (
          <div className="space-y-4">
            <Alert className="border-[var(--warning)]/30 bg-[var(--warning-bg)]/40 text-foreground">
              <AlertTriangle className="size-4 text-[var(--warning)]" />
              <AlertTitle>Không ghi đè dữ liệu hiện có</AlertTitle>
              <AlertDescription className="text-foreground/80">
                Toàn bộ {TOTAL_IMPORT_DUPLICATE} bản ghi trùng mã và{' '}
                {TOTAL_IMPORT_INVALID} bản ghi lỗi sẽ được bỏ qua hoàn toàn. Các
                bản ghi đang lưu trên hệ thống được giữ nguyên.
              </AlertDescription>
            </Alert>

            <div className="space-y-2.5">
              {CONFLICT_SAMPLE_ROWS.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        {item.entity}
                      </span>
                      <span className="text-sm font-medium text-foreground">
                        {item.identifier}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {item.reason}
                    </p>
                  </div>

                  <StatusBadge
                    tone={item.kind === 'DUPLICATE' ? 'warning' : 'error'}
                    className="self-start sm:self-center"
                  >
                    Bỏ qua, không ghi đè
                  </StatusBadge>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setImportStep(3)}
                  className="cursor-pointer"
                >
                  <ArrowLeft className="size-4" />
                  <span>Quay lại</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={resetImportFlow}
                  className="cursor-pointer text-muted-foreground"
                >
                  Hủy
                </Button>
              </div>
              <Button
                type="button"
                onClick={() => setImportStep(5)}
                className="cursor-pointer"
              >
                <span>Tiếp tục</span>
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>
        ) : null}

        {/* Step 5: Xác nhận */}
        {importStep === 5 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-muted/30 p-4">
                <p className="text-xs text-muted-foreground">
                  Số bản ghi sẽ được thêm mới
                </p>
                <p className="mt-1 text-metric text-[var(--success)]">
                  {TOTAL_IMPORT_ADDED}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Trên tổng số 7 nhóm dữ liệu
                </p>
              </div>

              <div className="rounded-xl border border-border bg-muted/30 p-4">
                <p className="text-xs text-muted-foreground">
                  Số bản ghi bỏ qua (trùng / lỗi)
                </p>
                <p className="mt-1 text-metric text-[var(--warning)]">
                  {TOTAL_IMPORT_SKIPPED}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Bỏ qua, không ghi đè dữ liệu hiện có
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setImportStep(4)}
                  className="cursor-pointer"
                >
                  <ArrowLeft className="size-4" />
                  <span>Quay lại</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={resetImportFlow}
                  className="cursor-pointer text-muted-foreground"
                >
                  Hủy
                </Button>
              </div>
              <Button
                type="button"
                onClick={() => setImportStep(6)}
                className="cursor-pointer"
              >
                <span>Xác nhận nhập dữ liệu</span>
              </Button>
            </div>
          </div>
        ) : null}

        {/* Step 6: Kết quả */}
        {importStep === 6 ? (
          <div className="space-y-4">
            <Alert className="border-[var(--success)]/30 bg-[var(--success-bg)]/40 text-foreground">
              <CheckCircle2 className="size-4 text-[var(--success)]" />
              <AlertTitle>Nhập dữ liệu hoàn tất (mô phỏng)</AlertTitle>
              <AlertDescription className="text-foreground/80">
                Đã nhập{' '}
                <strong className="tabular-nums">{TOTAL_IMPORT_ADDED}</strong>{' '}
                bản ghi mới và bỏ qua{' '}
                <strong className="tabular-nums">{TOTAL_IMPORT_SKIPPED}</strong>{' '}
                bản ghi trùng hoặc lỗi (không ghi đè dữ liệu hiện có).
              </AlertDescription>
            </Alert>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={resetImportFlow}
                className="cursor-pointer"
              >
                <RotateCcw className="size-4" />
                <span>Nhập tệp khác</span>
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      {/* Section 3: Khôi phục */}
      <section
        aria-labelledby="restore-section-heading"
        className="space-y-4 rounded-xl border border-destructive/30 bg-destructive-bg/15 p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldAlert
                className="size-5 shrink-0 text-destructive"
                aria-hidden="true"
              />
              <h2
                id="restore-section-heading"
                className="text-section-title text-foreground"
              >
                Khôi phục
              </h2>
            </div>
            <p className="text-sm text-muted-foreground">
              Khôi phục từ tệp sao lưu sẽ{' '}
              <span className="font-medium text-foreground">
                ghi đè toàn bộ dữ liệu nghiệp vụ hiện tại
              </span>{' '}
              (khách hàng, xưởng, hải sản, bảng giá, phiếu khách, phiếu cua chết
              và bảng kê). Hãy tạo bản sao lưu trước khi thực hiện.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => setRestoreOpen(true)}
            className="shrink-0 cursor-pointer border-destructive/40 bg-card text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            Khôi phục dữ liệu
          </Button>
        </div>
      </section>

      {/* Dialog Khôi phục 3 bước xác nhận */}
      <Dialog open={restoreOpen} onOpenChange={handleRestoreDialogChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Khôi phục dữ liệu từ bản sao lưu</DialogTitle>
            <DialogDescription>
              Thao tác này sẽ thay thế toàn bộ dữ liệu hiện tại bằng dữ liệu
              trong bản sao lưu. Cần hoàn thành đủ 3 bước xác nhận bên dưới.
            </DialogDescription>
          </DialogHeader>

          {restoreDone ? (
            <div className="space-y-4 py-2">
              <Alert className="border-[var(--success)]/30 bg-[var(--success-bg)]/40 text-foreground">
                <CheckCircle2 className="size-4 text-[var(--success)]" />
                <AlertTitle>Khôi phục dữ liệu hoàn tất (mô phỏng)</AlertTitle>
                <AlertDescription className="text-foreground/80">
                  Quy trình khôi phục 3 bước đã hoàn tất ở chế độ bản mẫu; dữ
                  liệu hiện tại trong phiên làm việc vẫn được giữ an toàn.
                </AlertDescription>
              </Alert>
              <Progress value={100} />
            </div>
          ) : (
            <div className="space-y-4 py-1">
              <Alert variant="destructive" className="bg-destructive-bg/25">
                <AlertTriangle className="size-4" />
                <AlertTitle>Cảnh báo thay thế dữ liệu</AlertTitle>
                <AlertDescription>
                  Toàn bộ dữ liệu phát sinh sau thời điểm tạo bản sao lưu sẽ bị
                  mất và không thể hoàn tác nếu thực thi trên hệ thống thật.
                </AlertDescription>
              </Alert>

              {/* Gate 1 */}
              <div className="space-y-2 rounded-lg border border-border bg-card p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">
                    Bước 1: Tạo bản sao lưu hiện tại
                  </span>
                  {gate1Done ? (
                    <StatusBadge tone="success" icon={CheckCircle2}>
                      Đã sao lưu
                    </StatusBadge>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={gate1Loading || gate1Done || restoring}
                  onClick={handleGate1Backup}
                  className="cursor-pointer"
                >
                  {gate1Loading ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <DatabaseBackup className="size-3.5" />
                  )}
                  <span>Sao lưu dữ liệu hiện tại</span>
                </Button>
              </div>

              {/* Gate 2 */}
              <div className="space-y-2 rounded-lg border border-border bg-card p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">
                    Bước 2: Kiểm tra tệp sao lưu
                  </span>
                  {gate2Done ? (
                    <StatusBadge tone="success" icon={CheckCircle2}>
                      Đã kiểm tra
                    </StatusBadge>
                  ) : null}
                </div>

                <input
                  ref={restoreFileInputRef}
                  type="file"
                  accept=".json"
                  onChange={handleGate2FileChange}
                  className="sr-only"
                  aria-label="Chọn tệp sao lưu JSON để kiểm tra"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={gate2Loading || restoring}
                    onClick={() => runGate2Validation('backup-mau-2026.json')}
                    className="cursor-pointer"
                  >
                    {gate2Loading ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <FileJson className="size-3.5" />
                    )}
                    <span>Chọn tệp sao lưu mẫu &amp; kiểm tra</span>
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={gate2Loading || restoring}
                    onClick={() => restoreFileInputRef.current?.click()}
                    className="cursor-pointer text-xs text-muted-foreground"
                  >
                    Chọn từ máy…
                  </Button>
                </div>

                {gate2FileName && gate2Done ? (
                  <p className="text-xs text-muted-foreground">
                    Tệp hợp lệ:{' '}
                    <span className="font-medium text-foreground">
                      {gate2FileName}
                    </span>
                  </p>
                ) : null}

                {gate2Error ? (
                  <p role="alert" className="text-xs text-destructive">
                    {gate2Error}
                  </p>
                ) : null}
              </div>

              {/* Gate 3 */}
              <div className="space-y-2 rounded-lg border border-border bg-card p-3.5">
                <Label htmlFor="restore-confirm-input">
                  Bước 3: Nhập chính xác{' '}
                  <span className="font-semibold text-destructive">
                    KHÔI PHỤC
                  </span>{' '}
                  để xác nhận
                </Label>
                <Input
                  id="restore-confirm-input"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="KHÔI PHỤC"
                  disabled={restoring}
                  autoComplete="off"
                />
              </div>

              {restoring ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Đang mô phỏng khôi phục dữ liệu…</span>
                    <span className="tabular-nums">{restoreProgress}%</span>
                  </div>
                  <Progress value={restoreProgress} />
                </div>
              ) : null}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={restoring}
              onClick={() => handleRestoreDialogChange(false)}
              className="cursor-pointer"
            >
              {restoreDone ? 'Đóng' : 'Hủy'}
            </Button>
            {!restoreDone ? (
              <Button
                type="button"
                variant="destructive"
                disabled={!allThreeGatesPassed || restoring}
                onClick={handleConfirmRestore}
                className="cursor-pointer"
              >
                {restoring ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : null}
                <span>Xác nhận khôi phục</span>
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
