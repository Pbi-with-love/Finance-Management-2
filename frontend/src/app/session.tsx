import { AlertCircle, Loader2, RotateCcw } from 'lucide-react'
import {
  Link,
  Navigate,
  replace,
  useActionData,
  useNavigation,
  useRouteError,
  useRouteLoaderData,
  useSubmit,
  type LoaderFunctionArgs,
} from 'react-router'
import { ErrorState } from '@/components/shared/ErrorState'
import { Button } from '@/components/ui/button'
import { api, ApiError, UNREACHABLE_MESSAGE } from '@/lib/api'
import { getSession, loginPath, type SessionUser } from '@/lib/session'

export interface AppLoaderData {
  user: SessionUser
}

export function useSessionUser(): SessionUser {
  const data = useRouteLoaderData('app') as AppLoaderData | undefined
  if (!data?.user) {
    throw new Error('useSessionUser must be used within app route')
  }
  return data.user
}

export async function appLoader({ request }: LoaderFunctionArgs) {
  const session = await getSession()
  if (!session.user) {
    const url = new URL(request.url)
    return replace(loginPath(`${url.pathname}${url.search}${url.hash}`))
  }
  return { user: session.user } satisfies AppLoaderData
}

export async function logoutAction() {
  try {
    await api('/api/auth/logout', { method: 'POST' })
    return replace('/login')
  } catch (err) {
    return {
      error: err instanceof ApiError ? err.message : UNREACHABLE_MESSAGE,
    }
  }
}

export function SessionLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div
        role="status"
        className="flex items-center gap-2.5 text-sm text-muted-foreground"
      >
        <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
        <span>Đang kiểm tra phiên đăng nhập…</span>
      </div>
    </div>
  )
}

export function SessionErrorBoundary() {
  const err = useRouteError()
  const message = err instanceof ApiError ? err.message : 'Có lỗi xảy ra'

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <ErrorState
          description={message}
          onRetry={() => window.location.reload()}
        />
      </div>
    </div>
  )
}

export function LogoutPage() {
  const actionData = useActionData() as { error?: string } | undefined
  const submit = useSubmit()
  const navigation = useNavigation()
  const isRetrying = navigation.formAction === '/logout'

  if (!actionData?.error) {
    return <Navigate to="/dashboard" replace />
  }

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <div
        role="alert"
        className="flex w-full max-w-md flex-col items-center justify-center gap-4 rounded-xl border border-destructive/30 bg-card px-6 py-10 text-center shadow-sm"
      >
        <div className="flex size-11 items-center justify-center rounded-full bg-[var(--destructive-bg)] text-[var(--destructive)]">
          <AlertCircle className="size-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <p className="text-base font-semibold text-foreground">
            Chưa đăng xuất được
          </p>
          <p className="max-w-sm text-sm text-muted-foreground">
            {actionData.error}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={isRetrying}
            onClick={() => submit(null, { method: 'post', action: '/logout' })}
            className="cursor-pointer"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Thử lại
          </Button>
          <Button asChild variant="outline">
            <Link to="/dashboard">Về tổng quan</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
