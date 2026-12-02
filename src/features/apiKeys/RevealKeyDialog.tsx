import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'

/**
 * The one time a key's secret is shown. It is kept only in this dialog's parent while it is open, never in the
 * address, the query cache or storage. Closing without having copied it asks once more.
 */
export function RevealKeyDialog({ secret, title, onClose }: { secret: string; title: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const [asking, setAsking] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(secret)
      setCopied(true)
      setCopyFailed(false)
    } catch {
      // Blocked: the key is shown selectable below, so it can still be copied by hand.
      setCopyFailed(true)
    }
  }

  function close() {
    if (!copied && !asking) return setAsking(true)
    onClose()
  }

  return (
    <Dialog open onClose={close} variant="sheet" className="sm:max-w-lg">
      <Dialog.Header>
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.CloseButton onClose={close} />
      </Dialog.Header>
      <Dialog.Body className="space-y-3 text-[13.5px] text-[var(--text)]">
        <p>
          <span className="font-semibold">This is the only time the full key is shown.</span> Put it in the other software's server settings, never in code that runs in a browser or an app.
        </p>
        <code className="block select-all break-all rounded-lg bg-[var(--surface-hover)] p-3 text-[13px] text-[var(--text-h)]">{secret}</code>
        <Button type="button" variant="secondary" onClick={() => void copy()} className="w-full justify-center">
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy key'}
        </Button>
        {copyFailed && <p className="text-[12.5px] text-[var(--warning)]">Copying was blocked here. Press and hold the key above to select it, then copy it yourself.</p>}
        {asking && !copied && (
          <p role="alert" className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text-h)]">
            You haven't copied this key and it can't be shown again. Copy it, or press Close anyway. You can always make a new one with Regenerate.
          </p>
        )}
      </Dialog.Body>
      <Dialog.Footer>
        <Button onClick={close}>{copied ? "I've saved it" : asking ? 'Close anyway' : 'Close'}</Button>
      </Dialog.Footer>
    </Dialog>
  )
}
