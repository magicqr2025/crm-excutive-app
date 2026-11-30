import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { useActiveProducts, useDeals, useUpdateSubscription } from '@/api/queries'
import type { CrmSubscription, UpdateSubscriptionInput } from '@/api/crmApi'
import { useTeam } from '@/features/team/teamQueries'
import { errorText, SELECT_CLASSES, staffName } from '@/features/team/teamUtils'
import { DURATION_OPTIONS, endForDuration, formatAmount } from '../subscriptionUi'
import { chipClass } from '@/features/reports/reportStyles'

/** Admin only: change a running or expired subscription. */
export function EditSubscriptionDialog({ subscription: sub, onClose }: { subscription: CrmSubscription; onClose: () => void }) {
  const { show } = useToast()
  const update = useUpdateSubscription()
  const { data: team = [] } = useTeam()
  const { data: products = [] } = useActiveProducts()
  const { data: dealsData } = useDeals(sub.contact_id)
  const deals = (dealsData?.deals ?? []).filter((d) => d.contact_id === sub.contact_id)

  const [startDate, setStartDate] = useState(sub.start_date)
  const [endDate, setEndDate] = useState(sub.end_date)
  const [months, setMonths] = useState<number | null>(null)
  const [salespersonId, setSalespersonId] = useState(sub.salesperson_id)
  const [productId, setProductId] = useState(sub.product_id ?? '')
  const [dealId, setDealId] = useState(sub.deal_id ?? '')
  const [amount, setAmount] = useState(sub.amount === null ? '' : String(sub.amount))
  const [notes, setNotes] = useState(sub.notes ?? '')
  const [submitError, setSubmitError] = useState<string | null>(null)

  const nextAmount = amount.trim() === '' ? null : Number(amount)
  const amountError =
    nextAmount !== null && (!Number.isFinite(nextAmount) || nextAmount < 0)
      ? 'Enter a valid amount'
      : sub.paid_amount > 0 && (nextAmount === null || nextAmount < sub.paid_amount)
        ? `Can't be less than the ${formatAmount(sub.paid_amount)} already received`
        : undefined
  const rangeInvalid = startDate !== '' && endDate !== '' && endDate <= startDate

  // Only what was changed is sent, so an untouched field (say, a salesperson who has since left) can't block the save.
  const patch: UpdateSubscriptionInput = {
    ...(startDate !== sub.start_date ? { startDate } : {}),
    ...(endDate !== sub.end_date ? { endDate } : {}),
    ...(salespersonId !== sub.salesperson_id ? { salespersonId } : {}),
    ...(productId !== (sub.product_id ?? '') ? { productId: productId || null } : {}),
    ...(dealId !== (sub.deal_id ?? '') ? { dealId: dealId || null } : {}),
    ...(nextAmount !== sub.amount ? { amount: nextAmount } : {}),
    ...(notes.trim() !== (sub.notes ?? '') ? { notes: notes.trim() || null } : {}),
  }
  const valid = startDate !== '' && endDate !== '' && !rangeInvalid && !amountError && Object.keys(patch).length > 0

  function pickDuration(next: number) {
    setMonths(next)
    if (startDate) setEndDate(endForDuration(startDate, next))
  }

  function save() {
    setSubmitError(null)
    update.mutate(
      { id: sub.id, patch },
      {
        onSuccess: () => {
          show({ title: 'Subscription updated', tone: 'success' })
          onClose()
        },
        onError: (err) => setSubmitError(errorText(err)),
      },
    )
  }

  const close = () => !update.isPending && onClose()

  return (
    <Dialog open onClose={close}>
      <Dialog.Header>
        <Dialog.Title>Edit subscription</Dialog.Title>
        <Dialog.CloseButton onClose={close} />
      </Dialog.Header>
      <Dialog.Body className="space-y-4">
        <p className="text-[13px] text-[var(--text-muted)]">
          <span className="font-medium text-[var(--text-h)]">{sub.name ?? 'Unknown customer'}</span>. The customer can't be changed.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start date *">
            <Input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value)
                // Keep the chosen duration when the start moves.
                if (months !== null && e.target.value) setEndDate(endForDuration(e.target.value, months))
              }}
            />
          </Field>
          <Field label="End date *" error={rangeInvalid ? 'Must be after the start date' : undefined}>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value)
                setMonths(null)
              }}
            />
          </Field>
        </div>
        <Field label="Duration" hint="Fills the end date from the start date">
          <div className="flex flex-wrap gap-2">
            {DURATION_OPTIONS.map((o) => (
              <button key={o.months} type="button" aria-pressed={months === o.months} onClick={() => pickDuration(o.months)} className={chipClass(months === o.months)}>
                {o.label}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Salesperson *" hint="They get the renewal reminders.">
          <select value={salespersonId} onChange={(e) => setSalespersonId(e.target.value)} className={SELECT_CLASSES}>
            {/* The current person stays listed while the staff list loads, or if they are no longer in it. */}
            {!team.some((m) => m.user_id === sub.salesperson_id) && <option value={sub.salesperson_id}>{sub.salesperson_name ?? 'Current salesperson'}</option>}
            {team
              .filter((m) => m.status === '1' || m.user_id === sub.salesperson_id)
              .map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {staffName(m)}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Product" hint="Optional">
          <select value={productId} onChange={(e) => setProductId(e.target.value)} className={SELECT_CLASSES}>
            <option value="">No product</option>
            {sub.product_id && !products.some((p) => p.id === sub.product_id) && <option value={sub.product_id}>{sub.product_name ?? 'Current product'}</option>}
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Deal" hint="Optional">
          <select value={dealId} onChange={(e) => setDealId(e.target.value)} className={SELECT_CLASSES}>
            <option value="">No deal</option>
            {sub.deal_id && !deals.some((d) => d.id === sub.deal_id) && <option value={sub.deal_id}>Current deal</option>}
            {deals.map((d) => (
              <option key={d.id} value={d.id}>
                {d.deal_name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Amount (₹)" hint="What this term costs" error={amountError}>
          <Input type="number" inputMode="decimal" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 4999" />
        </Field>
        <Field label="Notes" hint="Optional">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={1000} />
        </Field>
        {submitError && (
          <p role="alert" className="text-[13px] text-[var(--error)]">
            {submitError}
          </p>
        )}
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="secondary" onClick={close} disabled={update.isPending}>
          Close
        </Button>
        <Button onClick={save} disabled={!valid || update.isPending}>
          {update.isPending ? 'Saving…' : 'Save changes'}
        </Button>
      </Dialog.Footer>
    </Dialog>
  )
}
