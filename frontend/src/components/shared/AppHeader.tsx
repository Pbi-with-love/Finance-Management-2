import * as React from 'react'
import { Calendar, ChevronDown, LogOut, Menu } from 'lucide-react'
import { useNavigation, useSubmit } from 'react-router'
import { useSessionUser } from '@/app/session'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { formatDateLong, todayBusinessDate } from '@/lib/format'
import { SidebarNavContent } from './AppSidebar'
import { Breadcrumbs } from './Breadcrumbs'

export function AppHeader() {
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const user = useSessionUser()
  const submit = useSubmit()
  const navigation = useNavigation()
  const isLoggingOut = navigation.formAction === '/logout'
  const initials = user.username.slice(0, 2).toUpperCase()

  const businessDateLabel = React.useMemo(
    () => formatDateLong(todayBusinessDate()),
    [],
  )

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 md:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Mở menu điều hướng"
              className="shrink-0 cursor-pointer lg:hidden"
            >
              <Menu className="size-5" />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            showCloseButton={false}
            className="w-[260px] border-r border-[var(--sidebar-border)] bg-[var(--sidebar)] p-0 text-[var(--sidebar-foreground)]"
          >
            <SheetTitle className="sr-only">Menu điều hướng</SheetTitle>
            <SheetDescription className="sr-only">
              Điều hướng giữa các phân hệ của Hải Sản SMS
            </SheetDescription>
            <SidebarNavContent onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>

        <Breadcrumbs />
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <div className="hidden items-center gap-1.5 text-xs text-muted-foreground tabular-nums sm:inline-flex md:text-sm">
          <Calendar className="size-4 shrink-0" aria-hidden="true" />
          <span>{businessDateLabel}</span>
        </div>

        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              disabled={isLoggingOut}
              aria-label={`Tài khoản ${user.username}`}
              className="h-auto cursor-pointer gap-2 rounded-md px-2 py-1"
            >
              <span
                aria-hidden="true"
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--primary-light)] text-xs font-semibold text-[var(--primary)]"
              >
                {initials}
              </span>
              <span className="max-w-[120px] truncate text-sm font-medium text-foreground">
                {user.username}
              </span>
              <ChevronDown
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-medium break-all">
              {user.username}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              disabled={isLoggingOut}
              onSelect={() => submit(null, { method: 'post', action: '/logout' })}
              className="cursor-pointer"
            >
              <LogOut aria-hidden="true" />
              <span>Đăng xuất</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
