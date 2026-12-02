import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'

/**
 * Where Google's window ends up when the page that finishes the connection can't tell the app that opened it.
 * It closes itself when it can; the app that opened it is already checking for the result.
 */
export function GoogleReturnPage() {
  const navigate = useNavigate()
  useEffect(() => {
    const timer = window.setTimeout(() => window.close(), 800)
    return () => window.clearTimeout(timer)
  }, [])
  return (
    <div className="flex min-h-dvh items-center justify-center px-6">
      <div className="w-full max-w-sm space-y-3 rounded-2xl bg-[var(--surface)] p-6 text-center ring-1 ring-[var(--border)]">
        <h1 className="text-[16px] font-semibold text-[var(--text-h)]">You can close this window</h1>
        <p className="text-[13px] text-[var(--text-muted)]">Go back to the app: it checks by itself whether Google was connected.</p>
        <Button variant="secondary" onClick={() => navigate('/admin/integrations', { replace: true })}>
          Open Integrations
        </Button>
      </div>
    </div>
  )
}
