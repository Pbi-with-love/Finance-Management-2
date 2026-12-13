import { useState } from 'react'
import {
  AlertTriangle,
  FilePlus2,
  FileSpreadsheet,
  Tag,
} from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { AppHeader } from '@/components/shared/AppHeader'
import { AppSidebar } from '@/components/shared/AppSidebar'
import { Toaster } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'

const MOBILE_QUICK_LINKS = [
  { to: '/sales/create', label: 'Tạo phiếu', icon: FilePlus2 },
  { to: '/prices', label: 'Bảng giá', icon: Tag },
  { to: '/dead-seafood', label: 'Cua chết', icon: AlertTriangle },
  { to: '/statements', label: 'Bảng kê', icon: FileSpreadsheet },
] as const

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const location = useLocation()
  const showMobileNav = location.pathname !== '/sales/create'

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-clip">
      <AppSidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
      />

      <div
        className={cn(
          'flex min-h-screen min-w-0 flex-col transition-[padding-left] duration-200',
          collapsed ? 'lg:pl-[72px]' : 'lg:pl-[240px]',
        )}
      >
        <AppHeader />

        <main
          className={cn(
            'flex-1 min-w-0 px-4 py-6 md:px-6 lg:px-8',
            showMobileNav && 'pb-20 lg:pb-8',
          )}
        >
          <Outlet />
        </main>
      </div>

      {showMobileNav && (
        <nav
          aria-label="Điều hướng nhanh"
          data-testid="mobile-bottom-nav"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card lg:hidden"
        >
          <div className="grid h-16 grid-cols-4">
            {MOBILE_QUICK_LINKS.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'flex min-w-0 flex-col items-center justify-center gap-1 px-1 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                      isActive
                        ? 'font-medium text-primary'
                        : 'text-muted-foreground hover:text-foreground',
                    )
                  }
                >
                  <Icon className="size-5 shrink-0" aria-hidden="true" />
                  <span className="max-w-full truncate">{item.label}</span>
                </NavLink>
              )
            })}
          </div>
        </nav>
      )}

      <Toaster />
    </div>
  )
}
