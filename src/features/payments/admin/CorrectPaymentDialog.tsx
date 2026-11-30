import { useState } from 'react'
import { Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { useUpdatePayment } from '@/api/queries'
import type { CrmPayment, UpdatePaymentInput } from '@/api/crmApi'
import { useTeam } from '@/features/team/teamQueries'
import { errorText, staffName } from '@/features/team/teamUtils'
import { rupees } from '@/features/performance/performanceUtils'
import { CreditSelect } from './CreditSelect'

interface PendingChange {
  patch: UpdatePaymentInput
  summary: string
}

/**
 * Admin only: correct a saved payment or refund (amount or who gets the credit), or void / restore it.
 * Nothing is saved until the change has been read back and confirmed.
 */
export function CorrectPaymentDialog({ payment, onClose }: { payment: CrmPayment; onClose: () => void }) {
  const { show } = useToast()
  const update = useUpdatePayment()
  const { data: team = [] } = useTeam()
  const [amount, setAmount] = useState(String(payment.amount))
  const [creditTo, setCreditTo] = useState(payment.credited_staff_id ?? '')
  const [pending, setPending] = useState<PendingChange | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const isRefund = payment.kind === 'refund'
  const label = isRefund ? 'refund' : 'payment'
  const voided = payment.status === 0
  const amountNum = Number(amount)
  const amountChanged = amountNum > 0 && amountNum !== payment.amount
  const creditChanged = creditTo !== '' && creditTo !== (payment.credited_staff_id ?? '')
  const nameOf = (id: string | null | undefined) => {
    const member = team.find((m) => m.user_id === id)
    return member ? staffName(member) : (payment.credited_staff_id === id && payment.credited_staff_name) || 'no one'
  }
  const month = new Date(payment.payment_date ?? payment.created_at).toLocaleDateString(undefined, {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  })
  const balanceOf = payment.deal_id ? "the deal's balance and " : payment.subscription_id ? "the subscription's balance and " : ''
  const forWhat = payment.deal_name ?? (payment.subscription_name ? `Subscription: ${payment.subscription_name}` : null)

  function review(change: PendingChange) {
    setSubmitError(null)
    setPending(change)
  }

  function apply() {
    if (!pending) return
    setSubmitError(null)
    update.mutate(
      { id: payment.id, patch: pending.patch },
      {
        onSuccess: () => {
          show({ title: `${isRefund ? 'Refund' : 'Payment'} updated`, tone: 'success' })
          onClose()
        },
        onError: (err) => setSubmitError(errorText(err)),
      },
    )
  }

  const close = () => !update.isPending && onClose()

  return (
    <Dialog open onClose={close} variant="sheet" className="sm:max-w-md">
      <Dialog.Header>
        <Dialog.Title>Correct {label}</Dialog.Title>
        <Dialog.CloseButton onClose={close} />
      </Dialog.Header>
      {pending ? (
        <>
          <Dialog.Body className="space-y-2">
            <p className="text-[14px] font-semibold text-[var(--text-h)]">{pending.summary}</p>
            <p className="text-[13px] text-[var(--text-muted)]">
              This changes {balanceOf}the staff member's collected figure for {month}, even if that month is closed.
            </p>
            {submitError && (
              <p role="alert" className="text-[13px] text-[var(--error)]">
                {submitError}
              </p>
            )}
          </Dialog.Body>
          <Dialog.Footer>
            <Button variant="secondary" onClick={() => setPending(null)} disabled={update.isPending}>
              Back
            </Button>
            <Button variant="danger" onClick={apply} disabled={update.isPending}>
              {update.isPending ? 'Saving…' : submitError ? 'Try again' : 'Confirm change'}
            </Button>
          </Dialog.Footer>
        </>
      ) : (
        <Dialog.Body className="space-y-4">
          <p className="text-[13px] text-[var(--text-muted)]">
            <span className="font-medium text-[var(--text-h)]">{payment.contact_name ?? 'Unknown contact'}</span>
            {forWhat ? ` · ${forWhat}` : ''} · {payment.mop} · {rupees(payment.amount)}
            {voided ? ' · voided' : ''}
          </p>

          <div className="space-y-2">
            <Field label="Amount">
              <Input type="number" inputMode="decimal" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Button
              className="w-full justify-center"
              disabled={!amountChanged}
              onClick={() => review({ patch: { amount: amountNum }, summary: `Change this ${label} from ${rupees(payment.amount)} to ${rupees(amountNum)}?` })}
            >
              Review amount change
            </Button>
          </div>

          <div className="space-y-2 border-t border-[var(--border)] pt-4">
            <CreditSelect
              label={isRefund ? 'Refund deducted from' : 'Credited to'}
              value={creditTo}
              keepId={payment.credited_staff_id}
              onChange={setCreditTo}
            />
            <Button
              variant="secondary"
              className="w-full justify-center"
              disabled={!creditChanged}
              onClick={() =>
                review({
                  patch: { creditedStaffId: creditTo },
                  summary: `${isRefund ? 'Deduct this refund from' : 'Credit this payment to'} ${nameOf(creditTo)} instead of ${nameOf(payment.credited_staff_id)}?`,
                })
              }
            >
              Review staff change
            </Button>
          </div>

          <div className="border-t border-[var(--border)] pt-4">
            {voided ? (
              <Button
                variant="secondary"
                className="w-full justify-center gap-1.5"
                onClick={() => review({ patch: { status: 1 }, summary: `Restore this ${label} of ${rupees(payment.amount)}? It will count again.` })}
              >
                <Undo2 size={14} /> Restore this {label}
              </Button>
            ) : (
              <Button
                variant="danger"
                className="w-full justify-center"
                onClick={() => review({ patch: { status: 0 }, summary: `Void this ${label} of ${rupees(payment.amount)}? It will stop counting.` })}
              >
                Void this {label}
              </Button>
            )}
            <p className="mt-2 text-[12px] text-[var(--text-muted)]">Voiding keeps the record but removes it from totals. Nothing is deleted.</p>
          </div>
        </Dialog.Body>
      )}
    </Dialog>
  )
}
