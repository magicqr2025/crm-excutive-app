import { useState } from 'react'
import { CheckCircle2, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Spinner } from '@/components/ui/Spinner'
import { useContactExportStore } from '@/store/useContactExportStore'

/** The small box in the corner, on every page, while contacts are being exported. */
export function ContactExportProgress() {
  const { status, done, total, error, dismiss } = useContactExportStore()
  // Cancel asks first; the export carries on while the question is open.
  const [confirming, setConfirming] = useState(false)
  // It finished (or stopped) while being asked: nothing left to ask.
  if (confirming && status !== 'running') setConfirming(false)
  if (status === 'idle') return null
  const percent = status === 'done' ? 100 : total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0

  return (
    <div
      role="status"
      className="fixed bottom-20 right-4 z-[60] w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg"
    >
      <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[var(--text-h)]">
        {status === 'running' && <Spinner size={15} />}
        {status === 'done' && <CheckCircle2 size={16} className="text-emerald-600" />}
        <span className="flex-1">
          {status === 'running' ? 'Exporting contacts…' : status === 'done' ? 'Export complete' : 'Export failed'}
        </span>
        {status === 'running' && <span>{percent}%</span>}
        {status !== 'running' && (
          <button type="button" onClick={dismiss} aria-label="Close" className="text-[var(--text-muted)] hover:text-[var(--text-h)]">
            <X size={15} />
          </button>
        )}
      </div>

      {status === 'failed' ? (
        <p className="mt-2 text-[12px] text-red-600">{error}</p>
      ) : (
        <>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-2)]">
            <div className="h-full bg-[var(--accent-strong)] transition-[width]" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-1.5 text-[11.5px] text-[var(--text-muted)]">
            {status === 'done' ? `${total.toLocaleString()} contacts downloaded.` : `${done.toLocaleString()} of ${total.toLocaleString()}`}
          </p>
        </>
      )}

      {status === 'running' && (
        <>
          <p className="mt-2 text-[11.5px] font-medium text-red-600">
            Note: Some pages may work slowly while exporting. Please don't refresh or close this tab.
          </p>
          <div className="mt-2 flex justify-end">
            <Button size="sm" variant="secondary" onClick={() => setConfirming(true)}>
              Cancel
            </Button>
          </div>
        </>
      )}

      <Dialog open={confirming && status === 'running'} onClose={() => setConfirming(false)} className="max-w-sm">
        <Dialog.Header>
          <Dialog.Title>Stop the export?</Dialog.Title>
          <Dialog.CloseButton onClose={() => setConfirming(false)} />
        </Dialog.Header>
        <Dialog.Body className="text-[12.5px] text-[var(--text)]">
          {done.toLocaleString()} of {total.toLocaleString()} contacts are ready. If you stop now, no file is downloaded and you have to start again.
        </Dialog.Body>
        <Dialog.Footer>
          <Button variant="secondary" data-autofocus onClick={() => setConfirming(false)} className="flex-1 justify-center">
            Keep exporting
          </Button>
          <Button
            onClick={() => {
              setConfirming(false)
              dismiss()
            }}
            className="flex-1 justify-center"
          >
            Stop export
          </Button>
        </Dialog.Footer>
      </Dialog>
    </div>
  )
}
