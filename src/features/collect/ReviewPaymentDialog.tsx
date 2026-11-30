import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { ContactPicker } from '@/components/ui/ContactPicker'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import type { PaymentLinkRow } from '@/api/collectApi'
import type { CrmContact } from '@/api/crmApi'
import { errorText } from '@/features/team/teamUtils'
import { formatDate } from '@/lib/dateFormat'
import { useReviewPaymentLink } from './collectQueries'
import { inr, referenceText } from './paymentLinkText'

/**
 * Admin: check the bank / UPI statement, then approve (which records a real payment) or reject. The decision is
 * read back before it is sent, because neither can be taken back here.
 */
export function ReviewPaymentDialog({ link, onClose }: { link: PaymentLinkRow; onClose: () => void }) {
  const { show } = useToast()
  const review = useReviewPaymentLink()
  const [picked, setPicked] = useState<CrmContact | null>(null)
  const [note, setNote] = useState('')
  const [decision, setDecision] = useState<'approve' | 'reject' | null>(null)
  const needsContact = !link.contact_id
  const customer = needsContact ? picked?.name : link.contact_name

  function send() {
    if (!decision) return
    review.mutate(
      { id: link.id, decision, contact_id: needsContact ? picked?.id : undefined, note: note.trim() || undefined },
      {
        onSuccess: () => {
          show({ title: decision === 'approve' ? 'Payment approved and added' : 'Payment rejected', tone: 'success' })
          onClose()
        },
      },
    )
  }

  function choose(next: 'approve' | 'reject') {
    review.reset()
    setDecision(next)
  }

  const rows: [string, string | null][] = [
    ['Amount', inr(link.paid_amount)],
    ['Asked for', link.amount != null && link.amount !== link.paid_amount ? inr(link.amount) : null],
    ['Paid by', [link.payer_name, link.payer_phone].filter(Boolean).join(' · ') || null],
    ['How', referenceText(link)],
    ['Paid on', link.paid_on ? formatDate(link.paid_on, 'UTC') : null],
    ['Sent to us', link.submitted_at ? new Date(link.submitted_at).toLocaleString() : null],
    ['Client note', link.payer_note],
    ['Link made by', link.created_by_name],
  ]

  const close = () => !review.isPending && onClose()

  return (
    <Dialog open onClose={close}>
      <Dialog.Header>
        <Dialog.Title>Check payment</Dialog.Title>
        <Dialog.CloseButton onClose={close} />
      </Dialog.Header>
      {decision ? (
        <>
          <Dialog.Body className="space-y-3">
            {decision === 'approve' ? (
              <>
                <p className="text-[14px] font-semibold text-[var(--text-h)]">
                  Record {inr(link.paid_amount)} as a {link.method === 'upi' ? 'UPI' : 'bank transfer'} payment from {customer}?
                </p>
                <p className="text-[13px] text-[var(--text-muted)]">
                  It is dated {link.paid_on ? formatDate(link.paid_on, 'UTC') : 'today'}.{' '}
                  {link.created_by_name ? `Target credit goes to ${link.created_by_name}, who made the link.` : "Target credit goes to the client's lead owner."} It isn't linked to a deal, so no deal balance changes. If it turns out to be
                  wrong, you can correct or void it on Payments.
                </p>
              </>
            ) : (
              <>
                <p className="text-[14px] font-semibold text-[var(--text-h)]">Reject this payment of {inr(link.paid_amount)}?</p>
                <p className="text-[13px] text-[var(--text-muted)]">No payment is recorded. This can't be undone{link.source === 'staff' ? ", and this link can't be used again." : '.'}</p>
              </>
            )}
            {review.isError && (
              <p role="alert" className="text-[13px] text-[var(--error)]">
                {errorText(review.error)}
              </p>
            )}
          </Dialog.Body>
          <Dialog.Footer>
            <Button variant="secondary" onClick={() => setDecision(null)} disabled={review.isPending}>
              Back
            </Button>
            <Button variant={decision === 'reject' ? 'danger' : 'primary'} onClick={send} disabled={review.isPending}>
              {review.isPending ? 'Saving…' : decision === 'approve' ? 'Confirm approval' : 'Confirm rejection'}
            </Button>
          </Dialog.Footer>
        </>
      ) : (
        <>
          <Dialog.Body className="space-y-4">
            <p className="rounded-lg bg-[var(--surface-hover)] px-3 py-2 text-[12.5px] text-[var(--text-muted)]">
              Match this against your bank or UPI statement first. The app can't check that the money arrived.
            </p>
            <dl className="space-y-2 text-sm">
              {rows
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4">
                    <dt className="shrink-0 text-[var(--text-muted)]">{label}</dt>
                    <dd className="min-w-0 break-words text-right font-medium text-[var(--text-h)]">{value}</dd>
                  </div>
                ))}
            </dl>
            {needsContact && (
              <Field label="Client *" hint="Nobody is linked to this payment, so pick who paid. Needed to approve.">
                <ContactPicker value={picked} onChange={setPicked} />
              </Field>
            )}
            <Field label="Note" hint="Optional">
              <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
            </Field>
          </Dialog.Body>
          <Dialog.Footer>
            <Button variant="outline" className="mr-auto text-[var(--error)]" onClick={() => choose('reject')}>
              Reject
            </Button>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button onClick={() => choose('approve')} disabled={needsContact && !picked}>
              Approve
            </Button>
          </Dialog.Footer>
        </>
      )}
    </Dialog>
  )
}
