import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pencil,
  Save,
} from 'lucide-react'
import { useBlocker } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { DatePicker } from '@/components/shared/DatePicker'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton'
import { PageHeader } from '@/components/shared/PageHeader'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { onEntryKeyDown } from '@/lib/entryNav'
import {
  addDays,
  formatDate,
  formatDateLong,
  todayBusinessDate,
} from '@/lib/format'
import { type DailyPriceInput, useDemoState, useStore } from '@/mock/store'
import type { DailyPrice, Seafood } from '@/mock/types'
import { CopyPricesDialog } from './CopyPricesDialog'
import { CustomerPriceTable } from './CustomerPriceTable'
import { EditablePriceTable } from './EditablePriceTable'
import { PriceHistoryDialog } from './PriceHistoryDialog'
import { priceKey } from './priceUtils'

type PriceTab = 'general' | 'customer'

type CopyApplyParams = {
  destDate: string
  overwrite: boolean
  copiedRows: Omit<DailyPrice, 'updatedAt'>[]
}

type PendingGuardAction =
  | { type: 'date'; date: string }
  | { type: 'tab'; tab: PriceTab }
  | { type: 'copy'; params: CopyApplyParams }

export default function PricesPage() {
  const demoState = useDemoState()
  const {
    seafood,
    customers,
    dailyPrices,
    saveDailyPrices,
    removeDailyPrice,
  } = useStore()

  const today = todayBusinessDate()
  const [selectedDate, setSelectedDate] = useState<string>(today)
  const [activeTab, setActiveTab] = useState<PriceTab>('general')
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    null,
  )

  const [drafts, setDrafts] = useState<Record<string, number>>({})
  const [rawTexts, setRawTexts] = useState<Record<string, string>>({})
  const [clearedKeys, setClearedKeys] = useState<Set<string>>(() => new Set())

  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false)
  const [copyDialogOpen, setCopyDialogOpen] = useState(false)
  const [historySeafood, setHistorySeafood] = useState<Seafood | null>(null)
  const [pendingAction, setPendingAction] = useState<PendingGuardAction | null>(
    null,
  )

  const activeSeafood = useMemo(
    () => seafood.filter((s) => s.isActive),
    [seafood],
  )

  const invalidKeys = useMemo(() => {
    const set = new Set<string>()
    for (const [k, raw] of Object.entries(rawTexts)) {
      if (raw.trim() === '') continue
      if (
        !Object.prototype.hasOwnProperty.call(drafts, k) &&
        clearedKeys.has(k)
      ) {
        set.add(k)
      }
    }
    return set
  }, [rawTexts, drafts, clearedKeys])

  const draftCount = Object.keys(drafts).length
  const hasInvalid = invalidKeys.size > 0
  const hasDirtyState =
    demoState === 'ready' && (draftCount > 0 || hasInvalid)

  const blocker = useBlocker(hasDirtyState)

  useEffect(() => {
    if (!hasDirtyState) return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasDirtyState])

  const clearDraftState = useCallback(() => {
    setDrafts({})
    setRawTexts({})
    setClearedKeys(new Set())
  }, [])

  const handlePriceChange = useCallback(
    (key: string, savedPrice: number | null, vnd: number | null) => {
      if (vnd === null) {
        setDrafts((prev) => {
          if (!Object.prototype.hasOwnProperty.call(prev, key)) return prev
          const next = { ...prev }
          delete next[key]
          return next
        })
        setClearedKeys((prev) => {
          if (prev.has(key)) return prev
          const next = new Set(prev)
          next.add(key)
          return next
        })
        return
      }

      setClearedKeys((prev) => {
        if (!prev.has(key)) return prev
        const next = new Set(prev)
        next.delete(key)
        return next
      })
      setDrafts((prev) => {
        if (vnd === savedPrice) {
          if (!Object.prototype.hasOwnProperty.call(prev, key)) return prev
          const next = { ...prev }
          delete next[key]
          return next
        }
        return { ...prev, [key]: vnd }
      })
    },
    [],
  )

  const handleRawInput = useCallback((key: string, raw: string) => {
    setRawTexts((prev) => ({ ...prev, [key]: raw }))
  }, [])

  const handleBlurEmpty = useCallback((key: string, raw: string) => {
    if (raw.trim() !== '') return
    setClearedKeys((prev) => {
      if (!prev.has(key)) return prev
      const next = new Set(prev)
      next.delete(key)
      return next
    })
    setRawTexts((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, key)) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }, [])

  const requestDateChange = (nextDate: string) => {
    if (nextDate === selectedDate) return
    if (hasDirtyState) {
      setPendingAction({ type: 'date', date: nextDate })
      return
    }
    clearDraftState()
    setSelectedDate(nextDate)
  }

  const requestTabChange = (nextTab: string) => {
    const tab = nextTab as PriceTab
    if (tab === activeTab) return
    if (hasDirtyState) {
      setPendingAction({ type: 'tab', tab })
      return
    }
    clearDraftState()
    setActiveTab(tab)
  }

  const handleConfirmPending = () => {
    if (!pendingAction) return
    if (pendingAction.type === 'copy') {
      applyCopy(pendingAction.params)
    } else {
      clearDraftState()
      if (pendingAction.type === 'date') {
        setSelectedDate(pendingAction.date)
      } else {
        setActiveTab(pendingAction.tab)
      }
    }
    setPendingAction(null)
  }

  const handleSaveAll = () => {
    if (draftCount === 0 || hasInvalid) return
    const entries: DailyPriceInput[] = Object.entries(drafts).map(
      ([key, unitPrice]) => {
        const [seafoodId, cust] = key.split('|')
        return {
          seafoodId,
          customerId: cust || null,
          priceDate: selectedDate,
          unitPrice,
        }
      },
    )
    try {
      saveDailyPrices(entries)
      clearDraftState()
      setSaveConfirmOpen(false)
      toast.success(
        `Đã lưu ${entries.length} mức giá ngày ${formatDate(selectedDate)}`,
      )
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Không thể lưu bảng giá',
      )
    }
  }

  const applyCopy = ({ destDate, overwrite, copiedRows }: CopyApplyParams) => {
    const activeSeafoodIds = new Set(activeSeafood.map((s) => s.id))
    const activeCustomerIds = new Set(
      customers.filter((c) => c.isActive).map((c) => c.id),
    )

    const savedDestMap = new Map<string, number>()
    for (const row of dailyPrices) {
      if (row.priceDate === destDate) {
        savedDestMap.set(
          priceKey(row.seafoodId, row.customerId),
          row.unitPrice,
        )
      }
    }

    const nextDrafts: Record<string, number> =
      destDate === selectedDate ? { ...drafts } : {}

    for (const row of copiedRows) {
      if (!activeSeafoodIds.has(row.seafoodId)) continue
      if (
        row.customerId !== null &&
        !activeCustomerIds.has(row.customerId)
      ) {
        continue
      }
      const k = priceKey(row.seafoodId, row.customerId)
      if (destDate === selectedDate && !overwrite && k in nextDrafts) {
        continue
      }
      const savedVal = savedDestMap.get(k)
      if (savedVal !== row.unitPrice) {
        nextDrafts[k] = row.unitPrice
      } else {
        delete nextDrafts[k]
      }
    }

    setDrafts(nextDrafts)
    setRawTexts({})
    setClearedKeys(new Set())
    setSelectedDate(destDate)

    const addedDraftCount = Object.keys(nextDrafts).length
    if (addedDraftCount > 0) {
      toast.info(
        `Đã nạp ${addedDraftCount} giá vào bản nháp ngày ${formatDate(destDate)}`,
      )
    } else {
      toast.info(
        `Bảng giá ngày ${formatDate(destDate)} đã giữ nguyên các giá hiện có`,
      )
    }
  }

  const handleApplyCopy = (params: CopyApplyParams) => {
    if (params.destDate !== selectedDate && hasDirtyState) {
      setPendingAction({ type: 'copy', params })
      return
    }
    applyCopy(params)
  }

  const handleRemoveSavedCustomerPrice = (
    sf: Seafood,
    customerId: string,
    customerName: string,
  ) => {
    removeDailyPrice(sf.id, customerId, selectedDate)
    const key = priceKey(sf.id, customerId)
    setDrafts((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, key)) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
    setRawTexts((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, key)) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
    setClearedKeys((prev) => {
      if (!prev.has(key)) return prev
      const next = new Set(prev)
      next.delete(key)
      return next
    })
    toast.success(`Đã xóa giá riêng ${sf.name} cho ${customerName}`)
  }

  if (demoState === 'loading') {
    return (
      <div className="space-y-6">
        <PageHeader title="Bảng giá hằng ngày" />
        <LoadingSkeleton variant="table" />
      </div>
    )
  }

  if (demoState === 'empty') {
    return (
      <div className="space-y-6">
        <PageHeader title="Bảng giá hằng ngày" />
        <EmptyState
          title="Chưa có hải sản trong danh mục"
          description="Thêm hải sản đang kinh doanh để thiết lập bảng giá hằng ngày."
        />
      </div>
    )
  }

  if (demoState === 'error') {
    return (
      <div className="space-y-6">
        <PageHeader title="Bảng giá hằng ngày" />
        <ErrorState />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bảng giá hằng ngày"
        description={formatDateLong(selectedDate)}
        actions={
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <div className="flex w-full items-center gap-1.5 sm:w-auto">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="shrink-0 cursor-pointer bg-card"
                aria-label="Ngày trước"
                onClick={() => requestDateChange(addDays(selectedDate, -1))}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Button>
              <div className="min-w-0 flex-1 sm:w-40 sm:flex-none">
                <DatePicker
                  id="prices-selected-date"
                  value={selectedDate}
                  onChange={(d) => {
                    if (d) requestDateChange(d)
                  }}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="shrink-0 cursor-pointer bg-card"
                aria-label="Ngày sau"
                onClick={() => requestDateChange(addDays(selectedDate, 1))}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                className="shrink-0 cursor-pointer bg-card"
                onClick={() => requestDateChange(today)}
                disabled={selectedDate === today}
              >
                Hôm nay
              </Button>
            </div>

            <div className="flex w-full items-center gap-2 sm:w-auto">
              <Button
                type="button"
                variant="outline"
                className="flex-1 cursor-pointer bg-card sm:flex-none"
                onClick={() => setCopyDialogOpen(true)}
              >
                <Copy className="size-4" aria-hidden="true" />
                Sao chép giá
              </Button>
              <Button
                type="button"
                className="flex-1 cursor-pointer sm:flex-none"
                disabled={draftCount === 0 || hasInvalid}
                onClick={() => setSaveConfirmOpen(true)}
              >
                <Save className="size-4" aria-hidden="true" />
                Lưu tất cả
              </Button>
            </div>
          </div>
        }
      >
        {draftCount > 0 || hasInvalid ? (
          <div className="flex flex-wrap items-center gap-2" aria-live="polite">
            {draftCount > 0 ? (
              <StatusBadge tone="warning" icon={Pencil}>
                {draftCount} giá chưa lưu
              </StatusBadge>
            ) : null}
            {hasInvalid ? (
              <StatusBadge tone="error" icon={AlertCircle}>
                Có giá nhập không hợp lệ — vui lòng kiểm tra lại
              </StatusBadge>
            ) : null}
          </div>
        ) : null}
      </PageHeader>

      {activeSeafood.length === 0 ? (
        <EmptyState
          title="Chưa có hải sản đang kinh doanh"
          description="Kích hoạt hoặc thêm hải sản để thiết lập bảng giá."
        />
      ) : (
        <Tabs
          value={activeTab}
          onValueChange={requestTabChange}
          data-entry-nav
          onKeyDownCapture={(e) =>
            onEntryKeyDown(e, () => {
              if (draftCount > 0 && !hasInvalid) setSaveConfirmOpen(true)
            })
          }
        >
          <TabsList>
            <TabsTrigger value="general" className="cursor-pointer">
              Giá bán chung
            </TabsTrigger>
            <TabsTrigger value="customer" className="cursor-pointer">
              Giá riêng khách hàng
            </TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="mt-4">
            <EditablePriceTable
              seafoodList={activeSeafood}
              dailyPrices={dailyPrices}
              selectedDate={selectedDate}
              drafts={drafts}
              rawTexts={rawTexts}
              clearedKeys={clearedKeys}
              onPriceChange={handlePriceChange}
              onRawInput={handleRawInput}
              onBlurEmpty={handleBlurEmpty}
              onOpenHistory={setHistorySeafood}
            />
          </TabsContent>

          <TabsContent value="customer" className="mt-4">
            <CustomerPriceTable
              seafoodList={activeSeafood}
              customers={customers}
              dailyPrices={dailyPrices}
              selectedDate={selectedDate}
              customerId={selectedCustomerId}
              onCustomerChange={setSelectedCustomerId}
              drafts={drafts}
              rawTexts={rawTexts}
              clearedKeys={clearedKeys}
              onPriceChange={handlePriceChange}
              onRawInput={handleRawInput}
              onBlurEmpty={handleBlurEmpty}
              onRemoveSavedCustomerPrice={handleRemoveSavedCustomerPrice}
            />
          </TabsContent>
        </Tabs>
      )}

      <ConfirmDialog
        open={saveConfirmOpen}
        onOpenChange={setSaveConfirmOpen}
        title="Lưu bảng giá?"
        description={`Xác nhận lưu ${draftCount} mức giá cho ngày ${formatDate(selectedDate)}?`}
        confirmLabel="Lưu tất cả"
        onConfirm={handleSaveAll}
      />

      <ConfirmDialog
        open={pendingAction !== null}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null)
        }}
        title="Có thay đổi chưa lưu"
        description={
          draftCount > 0
            ? `Bạn có ${draftCount} mức giá chưa lưu. Tiếp tục sẽ hủy các thay đổi này.`
            : 'Có giá nhập chưa hợp lệ. Tiếp tục sẽ hủy các thay đổi này.'
        }
        confirmLabel="Hủy thay đổi"
        tone="destructive"
        onConfirm={handleConfirmPending}
      />

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(open) => {
          if (!open && blocker.state === 'blocked') {
            blocker.reset()
          }
        }}
        title="Rời khỏi trang bảng giá?"
        description="Bạn có thay đổi giá chưa lưu. Nếu rời trang, các thay đổi này sẽ bị mất."
        confirmLabel="Rời trang"
        tone="destructive"
        onConfirm={() => {
          if (blocker.state === 'blocked') {
            blocker.proceed()
          }
        }}
      />

      <CopyPricesDialog
        open={copyDialogOpen}
        onOpenChange={setCopyDialogOpen}
        selectedDate={selectedDate}
        dailyPrices={dailyPrices}
        onApplyCopy={handleApplyCopy}
      />

      <PriceHistoryDialog
        seafood={historySeafood}
        onClose={() => setHistorySeafood(null)}
        selectedDate={selectedDate}
        dailyPrices={dailyPrices}
      />
    </div>
  )
}
