import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { useDeleteDeal, useUpdateDeal } from '@/api/queries'
import type { CrmDeal, DealStatus } from '@/api/crmApi'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { useAuthStore } from '@/store/useAuthStore'
import { STATUS_OPTIONS } from './dealUi'

/** Editing one deal, with the admin's delete. Used on a list card and on the deal's own page. */
export function DealEditForm({ deal, onDone, onDeleted }: { deal: CrmDeal; onDone: () => void; onDeleted: () => void }) {
  const { show } = useToast()
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const updateDeal = useUpdateDeal()
  const deleteDeal = useDeleteDeal()
  const [name, setName] = useState(deal.deal_name)
  const [amount, setAmount] = useState(String(deal.deal_amount))
  const [details, setDetails] = useState(deal.deal_details ?? '')
  const [status, setStatus] = useState<DealStatus>(deal.status)
  const [deleting, setDeleting] = useState(false)

  function save() {
    if (!name.trim() || !amount) return
    updateDeal.mutate(
      { id: deal.id, patch: { dealName: name.trim(), dealAmount: Number(amount), dealDetails: details.trim(), status } },
      {
        onSuccess: () => {
          show({ title: 'Deal updated', tone: 'success' })
          onDone()
        },
        onError: (err) => show({ title: err instanceof Error ? err.message : 'Failed to update deal', tone: 'error' }),
      },
    )
  }

  function confirmDelete() {
    deleteDeal.mutate(deal.id, {
      onSuccess: () => {
        show({ title: 'Deal deleted', tone: 'success' })
        setDeleting(false)
        onDeleted()
      },
      onError: (err) => {
        show({ title: err instanceof Error ? err.message : 'Could not delete the deal', tone: 'error' })
        setDeleting(false)
      },
    })
  }

  return (
    <div className="space-y-3">
      <Field label="Deal name">
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Amount">
        <Input type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field label="Status">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as DealStatus)}
          className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-h)]"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Details" hint="Optional">
        <Textarea value={details} onChange={(e) => setDetails(e.target.value)} rows={2} />
      </Field>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" className="flex-1 justify-center" onClick={onDone}>
          Cancel
        </Button>
        <Button size="sm" className="flex-1 justify-center" onClick={save} disabled={!name.trim() || !amount || updateDeal.isPending}>
          {updateDeal.isPending ? 'Saving…' : 'Save Changes'}
        </Button>
      </div>
      {isAdmin && (
        <Button variant="outline" size="sm" className="w-full justify-center gap-1.5 text-[var(--error)]" onClick={() => setDeleting(true)}>
          <Trash2 size={13} /> Delete deal
        </Button>
      )}
      {deleting && (
        <ConfirmDialog title="Delete this deal?" confirmLabel="Delete deal" busy={deleteDeal.isPending} onConfirm={confirmDelete} onClose={() => setDeleting(false)}>
          <p>
            “{deal.deal_name}” for {deal.contact_name ?? 'this contact'} will be removed for good. This can't be undone.
          </p>
          <p className="mt-2 text-[var(--text-muted)]">A deal with any payment record, even a voided one, can't be deleted.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
