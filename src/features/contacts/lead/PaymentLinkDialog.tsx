import { useState } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { ContactPicker } from '@/components/ui/ContactPicker'
import { useToast } from '@/components/ui/useToast'
import type { PaymentLinkRow } from '@/api/collectApi'
import type { CrmContact } from '@/api/crmApi'
import { LinkShare } from '@/features/collect/LinkShare'
import { useCreatePaymentLink, usePaymentSetup } from '@/features/collect/collectQueries'
import { inr, paymentMessage } from '@/features/collect/paymentLinkText'
import { usePayOrigin } from '@/features/collect/usePayOrigin'
import { usePayQr } from '@/features/collect/usePayQr'
import { SELECT_CLASS } from '@/features/meetings/meetingUi'
import { buildWhatsAppNumber } from '@/lib/whatsapp'

// Ported from orm-whatsapp's CreatePaymentLinkDialog: make a payment link for an amount, then copy, share or
// WhatsApp it. The pay page is served by the admin web app on the business's own domain.

type ExpiryChoice = 'default' | '24' | '168' | '720' | 'never' | 'date'

interface PaymentLinkDialogProps {
  open: boolean
  onClose: () => void
  /** Fixes the client (the lead page). Without it the form lets you pick one, or none. */
  contactId?: string
  contactName?: string
  phone?: string | null
  countryCode?: string | null
}

export function PaymentLinkDialog(props: PaymentLinkDialogProps) {
  return (
    <Dialog open={props.open} onClose={props.onClose}>
      {props.open && <PaymentLinkForm {...props} />}
    </Dialog>
  )
}

function PaymentLinkForm({ onClose, contactId: fixedContactId, contactName, phone, countryCode }: PaymentLinkDialogProps) {
  const { show } = useToast()
  const { data: setup } = usePaymentSetup()
  const origin = usePayOrigin()
  const create = useCreatePaymentLink()
  const [picked, setPicked] = useState<CrmContact | null>(null)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [expiry, setExpiry] = useState<ExpiryChoice>('default')
  const [expiryDate, setExpiryDate] = useState('')
  const [created, setCreated] = useState<PaymentLinkRow | null>(null)
  const payQr = usePayQr(created)

  const contactId = fixedContactId ?? picked?.id
  const clientName = fixedContactId ? contactName : picked?.name
  const hours = setup?.default_expiry_hours ?? 48
  const notReady = setup !== undefined && (!setup?.enabled || !(setup.upi_id || setup.account_number))

  function expiryHours(): number | null | undefined {
    if (expiry === 'default') return undefined
    if (expiry === 'never') return null
    if (expiry === 'date') {
      const end = new Date(`${expiryDate}T23:59:59`)
      return Math.max(1, Math.ceil((end.getTime() - Date.now()) / 3_600_000))
    }
    return Number(expiry)
  }

  function submit() {
    const amt = amount.trim() ? Number(amount) : undefined
    if (amt !== undefined && !(amt > 0)) return show({ title: 'Enter a valid amount', tone: 'error' })
    if (expiry === 'date' && !expiryDate) return show({ title: 'Pick the expiry date', tone: 'error' })
    create.mutate(
      { contact_id: contactId, amount: amt, note: note.trim() || undefined, expires_in_hours: expiryHours() },
      { onSuccess: setCreated, onError: (e) => show({ title: e instanceof Error ? e.message : 'Could not create the link', tone: 'error' }) },
    )
  }

  if (created) {
    const url = origin ? `${origin}/pay/l/${created.token}` : null
    return (
      <>
        <Dialog.Header>
          <Dialog.Title>Payment link ready</Dialog.Title>
          <Dialog.CloseButton onClose={onClose} />
        </Dialog.Header>
        <Dialog.Body className="space-y-4">
          <div className="text-center">
            <p className="font-mono-num text-[24px] font-semibold text-[var(--text-h)]">{created.amount ? inr(created.amount) : 'Client enters the amount'}</p>
            {clientName && <p className="text-[13px] text-[var(--text-muted)]">For {clientName}</p>}
          </div>
          {url ? (
            <LinkShare url={url} payQr={payQr} message={paymentMessage(url, created.amount, clientName)} whatsappNumber={buildWhatsAppNumber({ phone: fixedContactId ? (phone ?? null) : (picked?.phone ?? null), countryCode: fixedContactId ? countryCode : undefined })} />
          ) : (
            <p className="text-center text-[13px] text-[var(--text-muted)]">Preparing the link…</p>
          )}
          <p className="text-[12.5px] text-[var(--text-muted)]">{created.expires_at ? `Expires ${new Date(created.expires_at).toLocaleString()}.` : 'This link does not expire.'}</p>
        </Dialog.Body>
        <Dialog.Footer>
          <Button onClick={onClose}>Done</Button>
        </Dialog.Footer>
      </>
    )
  }

  return (
    <>
      <Dialog.Header>
        <Dialog.Title>Payment link</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <Dialog.Body className="space-y-4">
        {notReady && (
          <p className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3 py-2 text-[13px] text-[var(--warning)]">
            Payment details aren’t set up yet. An admin needs to add the UPI or bank details first.
          </p>
        )}
        {fixedContactId ? (
          <p className="text-[13px] text-[var(--text-muted)]">
            For <span className="font-medium text-[var(--text-h)]">{contactName}</span>
          </p>
        ) : (
          <Field label="Client" hint="Leave empty for a link anyone can use. You pick the client when approving.">
            <ContactPicker value={picked} onChange={setPicked} />
          </Field>
        )}
        <Field label="Amount (₹)" hint="Leave empty to let the client type the amount.">
          <Input type="number" min="0" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 5000" />
        </Field>
        <Field label="Link expires">
          <select value={expiry} onChange={(e) => setExpiry(e.target.value as ExpiryChoice)} className={SELECT_CLASS}>
            <option value="default">Default ({hours} hours)</option>
            <option value="24">In 1 day</option>
            <option value="168">In 7 days</option>
            <option value="720">In 30 days</option>
            <option value="date">On a date…</option>
            <option value="never">Never</option>
          </select>
        </Field>
        {expiry === 'date' && (
          <Field label="Expiry date *">
            <Input type="date" min={new Date().toISOString().slice(0, 10)} value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
          </Field>
        )}
        <Field label="Note for the client" hint="Optional">
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Advance for the website project" maxLength={300} />
        </Field>
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={create.isPending || notReady}>
          {create.isPending ? 'Creating…' : 'Create link'}
        </Button>
      </Dialog.Footer>
    </>
  )
}
