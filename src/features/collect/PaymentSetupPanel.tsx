import { useState } from 'react'
import { Building2, Link2, Landmark, QrCode, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import type { PaymentSetup } from '@/api/collectApi'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { SaveBar, Section, ToggleRow } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { usePaymentSetupForEdit, useSavePaymentSetup } from './collectQueries'
import { LinkShare } from './LinkShare'
import { LogoField, UpiQrField } from './SetupImages'
import { qrMismatch, type QrReading } from './upiText'
import { destinationChanges, draftOfSetup, inputOfDraft, setupProblems, TEXT_LIMITS, type SetupDraft, type TextKey } from './setupForm'
import { usePayOrigin } from './usePayOrigin'

export function PaymentSetupPanel() {
  const query = usePaymentSetupForEdit()
  // The form starts only from a fresh read: saving a stale or missing copy would overwrite the real details.
  if (query.isError && query.data === undefined) return <LoadFailed message={errorText(query.error)} onRetry={() => void query.refetch()} />
  if (!query.isFetchedAfterMount) return <PageLoader />
  if (query.isError) return <LoadFailed message={errorText(query.error)} onRetry={() => void query.refetch()} />
  return <SetupForm saved={query.data ?? null} />
}

function LoadFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="space-y-3 py-10 text-center">
      <p role="alert" className="text-[13px] text-[var(--error)]">
        {message}
      </p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}

function SetupForm({ saved }: { saved: PaymentSetup | null }) {
  const { show } = useToast()
  const save = useSavePaymentSetup()
  const origin = usePayOrigin()
  const baseline = draftOfSetup(saved)
  const [draft, setDraft] = useState<SetupDraft>(baseline)
  const [reading, setReading] = useState<QrReading>(null)
  const [uploads, setUploads] = useState(0)
  const [confirming, setConfirming] = useState(false)

  const set = <K extends keyof SetupDraft>(key: K, value: SetupDraft[K]) => setDraft((d) => ({ ...d, [key]: value }))
  const trackUpload = (busy: boolean) => setUploads((n) => n + (busy ? 1 : -1))
  const problems = setupProblems(draft)
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline)
  const canSave = dirty && uploads === 0 && Object.keys(problems).length === 0 && !save.isPending
  const changes = destinationChanges(baseline, draft)
  const noWayToPay = !draft.upi_id.trim() && !draft.account_number.trim()
  const openUrl = saved && origin ? `${origin}/pay/${saved.slug}` : null

  function submit() {
    save.mutate(inputOfDraft(draft), {
      onSuccess: (result) => {
        setDraft(draftOfSetup(result))
        setConfirming(false)
        show({ title: 'Payment details saved', tone: 'success' })
      },
      onError: (e) => {
        setConfirming(false)
        show({ title: errorText(e), tone: 'error' })
      },
    })
  }

  const text = (key: TextKey, label: string, extra: { hint?: string; error?: string; inputMode?: 'tel' | 'email' | 'numeric' } = {}) => (
    <Field label={label} hint={extra.hint} error={extra.error}>
      <Input value={draft[key]} onChange={(e) => set(key, e.target.value)} maxLength={TEXT_LIMITS[key]} inputMode={extra.inputMode} className="h-11 rounded-xl" />
    </Field>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-3 py-3 md:px-6">
          {saved ? (
            <Section icon={<Share2 size={18} />} title="Your general payment link" hint="Share it with any client. They enter the amount, pay, and send you the reference.">
              {!saved.enabled ? (
                <p className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3 py-2 text-[13px] text-[var(--warning)]">
                  Payment pages are off, so this link and all payment links don't work. Turn them on below and save.
                </p>
              ) : openUrl ? (
                <LinkShare url={openUrl} message={`Please make your payment here: ${openUrl}`} />
              ) : (
                <p className="text-[13px] text-[var(--text-muted)]">Preparing the link…</p>
              )}
            </Section>
          ) : (
            <p className="rounded-2xl border border-dashed border-[var(--border)] px-4 py-3 text-[13px] text-[var(--text-muted)]">Save your details below to get your payment link.</p>
          )}

          <p className="text-[12.5px] text-[var(--text-muted)]">
            <span aria-hidden className="text-[var(--error)]">*</span> Important fields. For payments, fill the UPI ID, or the starred bank fields, or both. Link expiry is always needed.
          </p>

          <div className="rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]">
            <ToggleRow title="Payment pages on" text="When off, clients can't open any payment link, and new links can't be created." checked={draft.enabled} onChange={(v) => set('enabled', v)} />
          </div>

          {noWayToPay && (
            <p className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3 py-2 text-[13px] text-[var(--warning)]">
              Add a UPI ID or a bank account number. Without one, payment links can't be created.
            </p>
          )}

          <Section icon={<Building2 size={18} />} title="Business details" hint="Shown at the top of every payment page.">
            {text('business_name', 'Business name', { hint: saved ? undefined : 'Left empty, your business name is used.' })}
            <div className="grid gap-4 sm:grid-cols-2">
              {text('support_phone', 'Support phone', { inputMode: 'tel' })}
              {text('support_email', 'Support email', { inputMode: 'email' })}
            </div>
            {text('address', 'Address')}
            {text('gstin', 'GSTIN')}
            <LogoField value={draft.logo_url} onChange={(url) => set('logo_url', url)} onBusy={trackUpload} />
          </Section>

          <Section icon={<QrCode size={18} />} title="UPI" hint="When there is an amount, the payment page makes a QR from the UPI ID. The QR you upload is shown until there is an amount.">
            <div className="grid gap-4 sm:grid-cols-2">
              {text('upi_id', 'UPI ID *', { hint: 'e.g. yourbusiness@okbank', error: problems.upi_id })}
              {text('upi_name', 'Name shown in UPI apps')}
            </div>
            <UpiQrField
              value={draft.qr_image_url}
              upiId={draft.upi_id}
              reading={reading}
              onBusy={trackUpload}
              onChange={(url, found) => {
                setReading(found)
                const read = found && found !== 'unreadable' ? found : null
                // An empty UPI ID is filled from the QR; one already typed is never overwritten (a mismatch is flagged instead).
                setDraft((d) => ({ ...d, qr_image_url: url, upi_id: d.upi_id || read?.upi_id || '', upi_name: d.upi_name || read?.name || '' }))
              }}
            />
          </Section>

          <Section icon={<Landmark size={18} />} title="Bank account" hint="For clients who pay by bank transfer.">
            <div className="grid gap-4 sm:grid-cols-2">
              {text('account_holder', 'Account holder *')}
              {text('bank_name', 'Bank name')}
              {text('account_number', 'Account number *', { inputMode: 'numeric' })}
              {text('ifsc', 'IFSC *')}
              {text('branch', 'Branch')}
            </div>
          </Section>

          <Section icon={<Link2 size={18} />} title="Links" hint="Used for new payment links.">
            <Field label="Link expires after (hours) *" hint="The default. It can be changed for each link." error={problems.expiryHours}>
              <Input type="number" inputMode="numeric" min={1} value={draft.expiryHours} onChange={(e) => set('expiryHours', e.target.value)} className="h-11 rounded-xl" />
            </Field>
            <Field label="Message shown to clients" hint="Optional, e.g. “Payments are verified within 1 working day.”">
              <Textarea rows={2} value={draft.instructions} onChange={(e) => set('instructions', e.target.value)} maxLength={TEXT_LIMITS.instructions} className="rounded-xl" />
            </Field>
          </Section>
        </div>
      </div>

      <SaveBar note={uploads > 0 ? 'Uploading a picture…' : dirty ? 'You have unsaved changes.' : 'Everything is saved.'}>
        {dirty && (
          <Button
            variant="secondary"
            onClick={() => {
              setDraft(baseline)
              setReading(null)
            }}
            disabled={save.isPending || uploads > 0}
          >
            Discard
          </Button>
        )}
        <Button onClick={() => (changes.length > 0 ? setConfirming(true) : submit())} disabled={!canSave}>
          {save.isPending ? 'Saving…' : 'Save details'}
        </Button>
      </SaveBar>

      {confirming && (
        <ConfirmDialog title="Change where clients pay?" confirmLabel="Save details" busy={save.isPending} onConfirm={submit} onClose={() => setConfirming(false)}>
          <p>Every payment page, including links already sent, will show these new details. Check them carefully.</p>
          <ul className="mt-3 space-y-2">
            {changes.map((c) => (
              <li key={c.label} className="rounded-lg bg-[var(--surface-hover)] px-3 py-2">
                <span className="block text-[12px] text-[var(--text-muted)]">{c.label}</span>
                <span className="block break-all font-medium text-[var(--text-h)]">
                  {c.isPicture ? (c.to ? (c.from ? 'New picture' : 'Picture added') : 'Picture removed') : `${c.from || 'empty'} → ${c.to || 'empty'}`}
                </span>
              </li>
            ))}
          </ul>
          {qrMismatch(reading, draft.upi_id) && <p className="mt-3 font-medium text-[var(--error)]">Warning: the QR picture and the typed UPI ID are different.</p>}
        </ConfirmDialog>
      )}
    </div>
  )
}
