import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

function App() {
  const [status, setStatus] = useState('Đang kết nối…')
  const [pending, setPending] = useState(true)

  async function check() {
    setPending(true)
    setStatus('Đang kết nối…')
    try {
      const response = await fetch('/api/health', { signal: AbortSignal.timeout(60000) })
      const data = await response.json()
      if (response.ok && data.database === 'ok') {
        setStatus('Đã kết nối lúc ' + new Date(data.checkedAt).toLocaleTimeString('vi-VN'))
      } else {
        setStatus('Không thể kết nối PostgreSQL')
      }
    } catch {
      setStatus('Không nhận được phản hồi từ máy chủ')
    } finally {
      setPending(false)
    }
  }

  useEffect(() => { void check() }, [])

  return (
    <main className="mx-auto max-w-xl px-5 py-20">
      <p className="font-semibold text-teal-700">Finance Management</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">Trạng thái hệ thống</h1>
      <section className="mt-8 flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h2 className="font-semibold">PostgreSQL</h2>
          <p role="status" className="mt-1 text-sm text-slate-600">{status}</p>
        </div>
        <button disabled={pending} onClick={check} className="rounded-lg bg-teal-800 px-4 py-2 text-sm font-medium text-white hover:bg-teal-900 disabled:opacity-50">
          Kiểm tra lại
        </button>
      </section>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
