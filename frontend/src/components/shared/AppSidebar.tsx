import * as React from 'react'
import { Link, useLocation } from 'react-router'
import {
  AlertTriangle,
  Anchor,
  DatabaseBackup,
  FileSpreadsheet,
  Fish,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Tags,
  User,
  Users,
  type LucideIcon,
} from 'lucide-react'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { useSessionUser } from '@/app/session'
import { cn } from '@/lib/utils'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Tổng quan',
    items: [{ label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Quản lý danh mục',
    items: [
      { label: 'Khách & xưởng', to: '/partners', icon: Users },
      { label: 'Danh mục hải sản', to: '/seafood', icon: Fish },
    ],
  },
  {
    label: 'Giao dịch',
    items: [
      { label: 'Bảng giá hằng ngày', to: '/prices', icon: Tags },
      { label: 'Phiếu khách', to: '/sales', icon: ReceiptText },
      { label: 'Phiếu cua chết', to: '/dead-seafood', icon: AlertTriangle },
    ],
  },
  {
    label: 'Tài chính',
    items: [
      { label: 'Bảng kê theo kỳ', to: '/statements', icon: FileSpreadsheet },
    ],
  },
  {
    label: 'Hệ thống',
    items: [
      { label: 'Sao lưu & dữ liệu', to: '/backup', icon: DatabaseBackup },
    ],
  },
]

function isRouteActive(pathname: string, target: string): boolean {
  return pathname === target || pathname.startsWith(`${target}/`)
}

export interface SidebarNavContentProps {
  collapsed?: boolean
  onNavigate?: () => void
  onToggleCollapse?: () => void
}

export function SidebarNavContent({
  collapsed = false,
  onNavigate,
  onToggleCollapse,
}: SidebarNavContentProps) {
  const { pathname } = useLocation()
  const user = useSessionUser()

  return (
    <TooltipProvider delayDuration={0}>
      <div className="flex h-full flex-col bg-[var(--sidebar)] text-[var(--sidebar-foreground)]">
        {/* Brand header */}
        <div
          className={cn(
            'flex h-16 shrink-0 items-center border-b border-[var(--sidebar-border)] px-4',
            collapsed ? 'justify-center px-2' : 'gap-3',
          )}
        >
          <Link
            to="/dashboard"
            onClick={onNavigate}
            className="flex items-center gap-3 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[var(--sidebar-ring)]"
          >
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--primary)] text-white">
              <Anchor className="size-5" aria-hidden="true" />
            </div>
            {!collapsed ? (
              <span className="truncate text-base font-semibold tracking-tight text-white">
                Hải Sản SMS
              </span>
            ) : null}
          </Link>
        </div>

        {/* Navigation groups */}
        <nav
          aria-label="Điều hướng chính"
          className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              {!collapsed ? (
                <p className="px-2.5 pb-1 text-[11px] font-medium tracking-wider text-slate-400 uppercase">
                  {group.label}
                </p>
              ) : (
                <div className="mx-2 my-1 h-px bg-[var(--sidebar-border)]" />
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isRouteActive(pathname, item.to)
                  const Icon = item.icon
                  const linkEl = (
                    <Link
                      to={item.to}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      className={cn(
                        'flex items-center rounded-lg text-sm transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-[var(--sidebar-ring)]',
                        collapsed
                          ? 'justify-center px-2 py-2.5'
                          : 'gap-3 px-2.5 py-2',
                        active
                          ? 'bg-[var(--sidebar-active)] font-medium text-white'
                          : 'text-slate-300 hover:bg-[var(--sidebar-hover)] hover:text-white',
                      )}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      {!collapsed ? (
                        <span className="truncate">{item.label}</span>
                      ) : null}
                    </Link>
                  )

                  return (
                    <li key={item.to}>
                      {collapsed ? (
                        <Tooltip>
                          <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                          <TooltipContent side="right">
                            {item.label}
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        linkEl
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Bottom admin profile and collapse toggle */}
        <div className="shrink-0 border-t border-[var(--sidebar-border)] p-3">
          <div
            className={cn(
              'flex items-center gap-2',
              collapsed ? 'flex-col' : 'justify-between',
            )}
          >
            <div
              className={cn(
                'flex min-w-0 items-center rounded-lg px-2 py-1.5',
                collapsed ? 'justify-center' : 'flex-1 gap-2.5',
              )}
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--sidebar-hover)] text-slate-200">
                <User className="size-4" aria-hidden="true" />
              </div>
              {!collapsed ? (
                <p
                  title={user.username}
                  className="truncate text-sm font-medium text-white"
                >
                  {user.username}
                </p>
              ) : null}
            </div>

            {onToggleCollapse ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={onToggleCollapse}
                    data-testid="sidebar-collapse-toggle"
                    aria-label={
                      collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'
                    }
                    className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-300 transition-colors duration-150 outline-none hover:bg-[var(--sidebar-hover)] hover:text-white focus-visible:ring-2 focus-visible:ring-[var(--sidebar-ring)]"
                  >
                    {collapsed ? (
                      <PanelLeftOpen className="size-4" aria-hidden="true" />
                    ) : (
                      <PanelLeftClose className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right">
                  {collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
                </TooltipContent>
              </Tooltip>
            ) : null}
          </div>
        </div>
      </div>
    </TooltipProvider>
  )
}

export interface AppSidebarProps {
  collapsed?: boolean
  onToggleCollapse?: () => void
}

export function AppSidebar({ collapsed, onToggleCollapse }: AppSidebarProps) {
  const [internalCollapsed, setInternalCollapsed] = React.useState(false)
  const isCollapsed = collapsed ?? internalCollapsed
  const handleToggle =
    onToggleCollapse ?? (() => setInternalCollapsed((prev) => !prev))

  return (
    <aside
      aria-label="Thanh bên"
      className={cn(
        'hidden border-r border-[var(--sidebar-border)] bg-[var(--sidebar)] text-[var(--sidebar-foreground)] transition-[width] duration-200 lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:flex-col',
        isCollapsed ? 'w-[72px]' : 'w-[240px]',
      )}
    >
      <SidebarNavContent
        collapsed={isCollapsed}
        onToggleCollapse={handleToggle}
      />
    </aside>
  )
}
