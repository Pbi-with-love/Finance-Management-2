import * as React from 'react'
import { AlertCircle, Anchor, Eye, EyeOff } from 'lucide-react'
import {
  Form,
  replace,
  useActionData,
  useLoaderData,
  useNavigation,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from 'react-router'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, ApiError, UNREACHABLE_MESSAGE } from '@/lib/api'
import { getSession, safeReturnPath } from '@/lib/session'

interface LoginLoaderData {
  expired: boolean
}

interface LoginActionData {
  error: string
  attempt: number
}

export async function loginLoader({ request }: LoaderFunctionArgs) {
  const session = await getSession()
  if (session.user) {
    const next = new URL(request.url).searchParams.get('next')
    return replace(safeReturnPath(next))
  }
  return { expired: session.expired } satisfies LoginLoaderData
}

export async function loginAction({ request }: ActionFunctionArgs) {
  const formData = await request.formData()
  const username = String(formData.get('username') ?? '')
  const password = String(formData.get('password') ?? '')

  try {
    await api('/api/auth/login', {
      method: 'POST',
      body: { username, password },
    })
    const next = new URL(request.url).searchParams.get('next')
    return replace(safeReturnPath(next))
  } catch (err) {
    return {
      error: err instanceof ApiError ? err.message : UNREACHABLE_MESSAGE,
      attempt: Date.now(),
    } satisfies LoginActionData
  }
}

export default function LoginPage() {
  const loaderData = useLoaderData() as LoginLoaderData
  const actionData = useActionData() as LoginActionData | undefined
  const navigation = useNavigation()

  const usernameRef = React.useRef<HTMLInputElement>(null)
  const passwordRef = React.useRef<HTMLInputElement>(null)
  const [showPassword, setShowPassword] = React.useState(false)

  const isSubmitting = navigation.state !== 'idle'

  React.useEffect(() => {
    usernameRef.current?.focus()
  }, [])

  React.useEffect(() => {
    if (actionData?.attempt) {
      passwordRef.current?.focus()
    }
  }, [actionData?.attempt])

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <Card className="w-full max-w-[380px] gap-6 py-6 shadow-sm">
        <CardHeader className="items-center justify-items-center text-center">
          <div className="flex flex-col items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-[var(--primary)] text-white">
              <Anchor className="size-5" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              Hải Sản SMS
            </h1>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {actionData?.error ? (
            <Alert
              variant="destructive"
              className="border-destructive/40 bg-[var(--destructive-bg)] text-[var(--destructive)]"
            >
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertDescription>{actionData.error}</AlertDescription>
            </Alert>
          ) : loaderData.expired ? (
            <Alert
              role="status"
              className="border-[var(--warning)]/40 bg-[var(--warning-bg)] text-foreground"
            >
              <AlertCircle
                className="size-4 text-[var(--warning)]"
                aria-hidden="true"
              />
              <AlertDescription className="text-foreground">
                Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.
              </AlertDescription>
            </Alert>
          ) : null}

          <Form
            method="post"
            className="space-y-4"
            onSubmit={(event) => {
              if (isSubmitting) {
                event.preventDefault()
              }
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="login-username">Tên đăng nhập</Label>
              <Input
                ref={usernameRef}
                id="login-username"
                name="username"
                type="text"
                required
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="login-password">Mật khẩu</Label>
              <div className="relative">
                <Input
                  ref={passwordRef}
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex w-9 cursor-pointer items-center justify-center rounded-r-md text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full cursor-pointer"
            >
              {isSubmitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
            </Button>
          </Form>
        </CardContent>
      </Card>
    </div>
  )
}
