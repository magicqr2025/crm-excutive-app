import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { ContactPicker } from '@/components/ui/ContactPicker'
import { useToast } from '@/components/ui/useToast'
import { useCreatePayment, useDeals } from '@/api/queries'
import type { CrmContact } from '@/api/crmApi'
import { errorText, SELECT_CLASSES, staffName } from '@/features/team/teamUtils'
import { useTeam } from '@/features/team/teamQueries'
import { rupees } from '@/features/performance/performanceUtils'
import { MOP_OPTIONS, newRequestId, todayYmd, formatDate } from '@/features/subscriptions/subscriptionUi'
import { CreditSelect } from './CreditSelect'

/** Admin only: money returned to a client. A refund always comes out of a deal that has received money. */
export function RefundDialog({ contactId, onClose }: { contactId?: string; onClose: () => void }) {
  const [picked, setPicked] = useState<CrmContact | null>(null)
  const clientId = contactId ?? picked?.id ?? null
  return (
    <Dialog open onClose={onClose}>
      <Dialog.Header>
        <Dialog.Title>Record refund</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      {!contactId && (
        <div className="px-5 pt-4">
          <Field label="Client">
            <ContactPicker value={picked} onChange={setPicked} />
          </Field>
        </div>
      )}
      {clientId ? (
        // Keyed by client, so the deal, amount and staff start fresh when the client changes.
        <RefundForm key={clientId} contactId={clientId} onClose={onClose} />
      ) : (
        <>
          {/* Room below the search box for its result list. */}
          <Dialog.Body className="min-h-64">
            <p className="text-[13px] text-[var(--text-muted)]">Choose the client whose money you are returning.</p>
          </Dialog.Body>
          <Dialog.Footer>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          </Dialog.Footer>
        </>
      )}
    </Dialog>
  )
}

function RefundForm({ contactId, onClose }: { contactId: string; onClose: () => void }) {
  const { show } = useToast()
  const create = useCreatePayment()
  const { data, isLoading, isError } = useDeals(contactId)
  const { data: team = [] } = useTeam()
  // Refunds can only go against money already received on a live deal.
  const choices = (data?.deals ?? []).filter((d) => d.contact_id === contactId && d.status !== 'canceled' && d.net_paid_amount > 0)

  const [dealChoice, setDealChoice] = useState('')
  const [amount, setAmount] = useState('')
  const [mop, setMop] = useState('UPI')
  const [date, setDate] = useState(todayYmd)
  const [creditChoice, setCreditChoice] = useState('')
  const [notes, setNotes] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [requestId] = useState(newRequestId)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const dealId = dealChoice || (choices.length === 1 ? choices[0].id : '')
  const deal = choices.find((d) => d.id === dealId) ?? null
  // Starts on the person who closed the deal; the admin can choose someone else.
  const creditId = creditChoice || deal?.offer_by_user_id || ''
  const creditMember = team.find((m) => m.user_id === creditId)
  const amountNum = Number(amount)
  const overLimit = deal !== null && Math.round(amountNum * 100) > Math.round(deal.net_paid_amount * 100)
  const canReview = deal !== null && amountNum > 0 && !overLimit && date !== '' && date <= todayYmd() && creditId !== ''

  function save() {
    if (!deal) return
    setSubmitError(null)
    create.mutate(
      {
        kind: 'refund',
        contactId,
        dealId: deal.id,
        amount: amountNum,
        currency: 'INR',
        mop,
        paymentDate: date,
        creditedStaffId: creditId,
        notes: notes.trim() || undefined,
        clientRequestId: requestId,
      },
      {
        onSuccess: () => {
          show({ title: 'Refund recorded', tone: 'success' })
          onClose()
        },
        // Keep every typed value and the same request id so a retry can't refund twice.
        onError: (err) => setSubmitError(errorText(err)),
      },
    )
  }

  if (confirming && deal) {
    return (
      <>
        <Dialog.Body className="space-y-2">
          <p className="text-[14px] font-semibold text-[var(--text-h)]">
            Refund {rupees(amountNum)} via {mop} on “{deal.deal_name}”?
          </p>
          <p className="text-[13px] text-[var(--text-muted)]">
            The original payment stays on record. This lowers the money received on the deal, and{' '}
            {creditMember ? `${staffName(creditMember)}'s` : "the chosen staff member's"} collected figure for the month of {formatDate(date)}.
          </p>
          {submitError && (
            <p role="alert" className="text-[13px] text-[var(--error)]">
              {submitError}
            </p>
          )}
        </Dialog.Body>
        <Dialog.Footer>
          <Button variant="secondary" onClick={() => setConfirming(false)} disabled={create.isPending}>
            Back
          </Button>
          <Button variant="danger" onClick={save} disabled={create.isPending}>
            {create.isPending ? 'Saving…' : submitError ? 'Try again' : 'Confirm refund'}
          </Button>
        </Dialog.Footer>
      </>
    )
  }

  return (
    <>
      <Dialog.Body className="space-y-4">
        {isLoading ? (
          <p className="text-[13px] text-[var(--text-muted)]">Loading deals…</p>
        ) : isError ? (
          <p role="alert" className="text-[13px] text-[var(--error)]">
            Could not load this client's deals. Close and try again.
          </p>
        ) : choices.length === 0 ? (
          <p className="text-[13px] text-[var(--text-muted)]">No deal for this client has received money, so there is nothing to refund.</p>
        ) : (
          <>
            <Field label="Deal to refund *">
              <select
                value={dealId}
                onChange={(e) => {
                  setDealChoice(e.target.value)
                  setCreditChoice('')
                }}
                className={SELECT_CLASSES}
              >
                <option value="">Select a deal…</option>
                {choices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.deal_name} — {rupees(d.net_paid_amount)} received
                  </option>
                ))}
              </select>
            </Field>
            <div>
              <Field label="Refund amount *" error={overLimit && deal ? `More than the ${rupees(deal.net_paid_amount)} received` : undefined}>
                <Input type="number" inputMode="decimal" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
              </Field>
              {deal && (
                <button type="button" onClick={() => setAmount(String(deal.net_paid_amount))} className="mt-1.5 py-1 text-[12.5px] font-medium text-[var(--accent-strong)]">
                  Refund everything received ({rupees(deal.net_paid_amount)})
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Refund date">
                <Input type="date" value={date} max={todayYmd()} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label="Method">
                <select value={mop} onChange={(e) => setMop(e.target.value)} className={SELECT_CLASSES}>
                  {MOP_OPTIONS.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <CreditSelect
              label="Deduct refund from *"
              value={creditId}
              hint={creditId && !creditChoice ? 'Closed this deal' : undefined}
              onChange={setCreditChoice}
            />
            <Field label="Why is this being refunded?" hint="Optional">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Reference / notes…" />
            </Field>
          </>
        )}
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => setConfirming(true)} disabled={!canReview}>
          Review
        </Button>
      </Dialog.Footer>
    </>
  )
}
