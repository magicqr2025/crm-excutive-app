import { useRef, useState } from 'react'
import { Check, ImagePlus, ScanLine, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { errorText } from '@/features/team/teamUtils'
import { IMAGE_RULES, uploadImage } from '@/lib/cloudMedia'
import { useAuthStore } from '@/store/useAuthStore'
import { readUpiQr } from './upiQr'
import { qrMismatch, type QrReading } from './upiText'

function useImagePick(onUploaded: (url: string, file: File) => Promise<void> | void, onBusy: (busy: boolean) => void) {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function pick(file: File | undefined) {
    if (!file || !businessId) return
    setBusy(true)
    onBusy(true)
    setError('')
    try {
      await onUploaded(await uploadImage(businessId, file), file)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
      onBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const element = <input ref={input} type="file" accept={IMAGE_RULES.types.join(',')} hidden onChange={(e) => void pick(e.target.files?.[0])} />
  return { busy, error, element, open: () => input.current?.click() }
}

export function LogoField({ value, onChange, onBusy }: { value: string; onChange: (url: string) => void; onBusy: (busy: boolean) => void }) {
  const upload = useImagePick((url) => onChange(url), onBusy)
  return (
    <div className="space-y-1.5">
      <p className="text-[13px] font-medium text-[var(--text-h)]">Logo</p>
      <div className="flex flex-wrap items-center gap-3">
        {value ? (
          <img src={value} alt="Your logo" className="h-14 w-14 rounded-lg border border-[var(--border)] bg-white object-contain" />
        ) : (
          <span className="flex h-14 w-14 items-center justify-center rounded-lg border border-dashed border-[var(--border)] text-[var(--text-muted)]">
            <ImagePlus size={18} aria-hidden />
          </span>
        )}
        {upload.element}
        <Button variant="secondary" size="sm" className="h-10" onClick={upload.open} disabled={upload.busy}>
          {upload.busy ? 'Uploading…' : value ? 'Change logo' : 'Upload logo'}
        </Button>
        {value && (
          <Button variant="ghost" size="sm" className="h-10" onClick={() => onChange('')} aria-label="Remove logo" disabled={upload.busy}>
            <Trash2 size={14} />
          </Button>
        )}
      </div>
      <p className={upload.error ? 'text-[12px] text-[var(--error)]' : 'text-[12px] text-[var(--text-muted)]'} role={upload.error ? 'alert' : undefined}>
        {upload.error || IMAGE_RULES.hint}
      </p>
    </div>
  )
}

/**
 * The business's own UPI QR, uploaded as a picture (shown on the pay page until there is an amount). The UPI ID is also read out of
 * it and compared with the one typed in, to catch a wrong QR early.
 */
export function UpiQrField({
  value,
  upiId,
  reading,
  onChange,
  onBusy,
}: {
  value: string
  upiId: string
  reading: QrReading
  onChange: (url: string, reading: QrReading) => void
  onBusy: (busy: boolean) => void
}) {
  const upload = useImagePick(async (url, file) => {
    const found = await readUpiQr(file).catch(() => null)
    onChange(url, found ?? 'unreadable')
  }, onBusy)
  const found = reading && reading !== 'unreadable' ? reading : null
  const mismatch = qrMismatch(reading, upiId)

  return (
    <div className="rounded-xl border border-dashed border-[var(--border)] p-3.5">
      {upload.element}
      <div className="flex flex-wrap items-start gap-3.5">
        {value ? (
          <img src={value} alt="Your UPI QR" className="h-32 w-32 shrink-0 rounded-lg border border-[var(--border)] bg-white object-contain p-1" />
        ) : (
          <span className="flex h-32 w-32 shrink-0 items-center justify-center rounded-lg border border-dashed border-[var(--border)] text-[var(--text-muted)]">
            <ScanLine size={26} aria-hidden />
          </span>
        )}
        <div className="min-w-0 flex-1 basis-52">
          <p className="text-[13px] font-medium text-[var(--text-h)]">{value ? 'Your UPI QR' : 'Upload your UPI QR'}</p>
          <p className="mb-2 text-[12px] text-[var(--text-muted)]">
            Upload the QR from your UPI app or bank, as a screenshot or photo. Customers see this picture when there is no amount yet, so check it is the right account.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" className="h-10" onClick={upload.open} disabled={upload.busy}>
              {upload.busy ? 'Uploading…' : value ? 'Change QR' : 'Upload QR picture'}
            </Button>
            {value && (
              <Button variant="ghost" size="sm" className="h-10 gap-1.5" onClick={() => onChange('', null)} disabled={upload.busy}>
                <Trash2 size={14} /> Remove
              </Button>
            )}
          </div>
        </div>
      </div>
      <div aria-live="polite">
        {upload.error && <p className="mt-2.5 text-[12.5px] text-[var(--error)]">{upload.error}</p>}
        {found && !mismatch && (
          <p className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[12.5px] text-[var(--success)]">
            <Check size={14} aria-hidden /> This QR pays <span className="break-all font-semibold">{found.upi_id}</span>
            {found.name ? ` (${found.name})` : ''}. Check that is your account.
          </p>
        )}
        {found && mismatch && (
          <p className="mt-2.5 rounded-lg border border-[var(--error)] p-2.5 text-[12.5px] text-[var(--error)]">
            This QR pays <span className="break-all font-semibold">{found.upi_id}</span>, but the UPI ID typed here is <span className="break-all font-semibold">{upiId}</span>. Make sure they are the same account.
          </p>
        )}
        {reading === 'unreadable' && (
          <p className="mt-2.5 text-[12.5px] text-[var(--warning)]">We couldn't read a UPI ID from this picture. Use a clear, uncropped UPI QR.</p>
        )}
      </div>
    </div>
  )
}
