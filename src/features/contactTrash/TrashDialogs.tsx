import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { fetchTrashedMoney } from '@/api/contactTrashApi'
import { usePurgeContacts } from './useContactTrash'

/** The confirmation before contacts in Trash are deleted for good. */
export function PurgeDialog({ contactIds, all, count, onClose, onDone }: { contactIds?: string[]; all?: boolean; count: number; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const purge = usePurgeContacts()
  const noun = `${count} contact${count === 1 ? '' : 's'}`
  const close = () => !purge.isPending && onClose()

  function confirm() {
    if (purge.isPending) return
    purge.mutate(
      { contactIds, all },
      {
        onSuccess: ({ deleted, failed }) => {
          if (failed.length) toast.show({ title: `${deleted} deleted, ${failed.length} could not be deleted (${failed.map((f) => f.name).join(', ')})`, tone: 'error' })
          else toast.show({ title: `${deleted} contact${deleted === 1 ? '' : 's'} deleted forever`, tone: 'success' })
          onDone()
          onClose()
        },
        onError: (err) => toast.show({ title: err instanceof Error ? err.message : 'Could not delete the contacts', tone: 'error' }),
      },
    )
  }

  return (
    <Dialog open onClose={close} variant="sheet" className="sm:max-w-md">
      <Dialog.Header>
        <Dialog.Title>Delete forever?</Dialog.Title>
        <Dialog.CloseButton onClose={close} />
      </Dialog.Header>
      <Dialog.Body>
        <p className="text-[13.5px] text-[var(--text)]">
          Are you sure you want to delete <span className="font-semibold text-[var(--text-h)]">{noun}</span> permanently? <span className="font-semibold">This cannot be undone.</span>
        </p>
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="secondary" onClick={close} disabled={purge.isPending}>
          Cancel
        </Button>
        <Button variant="danger" onClick={confirm} disabled={purge.isPending}>
          {purge.isPending ? 'Deleting…' : 'Delete forever'}
        </Button>
      </Dialog.Footer>
    </Dialog>
  )
}

const formatDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const money = (amount: number, currency = 'INR') => `${currency === 'INR' ? '₹' : `${currency} `}${amount.toLocaleString()}`
const label = (text: string | null) => (text ? text.charAt(0).toUpperCase() + text.slice(1).replace(/_/g, ' ') : '—')

function Group({ title, rows, children }: { title: string; rows: number; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-[13px] font-semibold text-[var(--text-h)]">
        {title} <span className="font-normal text-[var(--text-muted)]">({rows})</span>
      </h3>
      {rows === 0 ? <p className="text-[12.5px] text-[var(--text-muted)]">None</p> : <ul className="divide-y divide-[var(--border)] rounded-xl ring-1 ring-[var(--border)]">{children}</ul>}
    </section>
  )
}

/** Read-only list of a trashed contact's payments, deals and subscriptions. */
export function MoneySheet({ contactId, name, onClose }: { contactId: string; name: string; onClose: () => void }) {
  const { data, isLoading, isError } = useQuery({ queryKey: ['contact-trash', 'money', contactId], queryFn: () => fetchTrashedMoney(contactId) })
  return (
    <Dialog open onClose={onClose} variant="sheet" className="sm:max-w-lg">
      <Dialog.Header>
        <Dialog.Title>Money records: {name}</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <Dialog.Body className="space-y-4">
        {isLoading && <PageLoader />}
        {isError && <p className="text-[13px] text-[var(--error)]">Could not load these records. Close this and try again.</p>}
        {data && (
          <>
            <Group title="Payments" rows={data.payments.length}>
              {data.payments.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-3 px-3 py-2.5 text-[13px]">
                  <span className="min-w-0">
                    <span className="block font-medium text-[var(--text-h)]">
                      {p.kind === 'refund' ? '−' : ''}
                      {money(p.amount, p.currency)}
                    </span>
                    <span className="block text-[12px] text-[var(--text-muted)]">
                      {[label(p.kind), p.mop, p.deal_name].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="shrink-0 text-[12px] text-[var(--text-muted)]">{formatDate(p.payment_date)}</span>
                </li>
              ))}
            </Group>
            <Group title="Deals" rows={data.deals.length}>
              {data.deals.map((d) => (
                <li key={d.id} className="flex items-start justify-between gap-3 px-3 py-2.5 text-[13px]">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-[var(--text-h)]">{d.deal_name ?? 'Untitled deal'}</span>
                    <span className="block text-[12px] text-[var(--text-muted)]">{label(d.status)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-medium text-[var(--text-h)]">{money(d.amount)}</span>
                    <span className="block text-[12px] text-[var(--text-muted)]">{formatDate(d.created_at)}</span>
                  </span>
                </li>
              ))}
            </Group>
            {data.subscriptions.length > 0 && (
              <Group title="Subscriptions" rows={data.subscriptions.length}>
                {data.subscriptions.map((s) => (
                  <li key={s.id} className="flex items-start justify-between gap-3 px-3 py-2.5 text-[13px]">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-[var(--text-h)]">{s.product_name ?? 'Subscription'}</span>
                      <span className="block text-[12px] text-[var(--text-muted)]">
                        {label(s.status)} · {formatDate(s.start_date)} – {formatDate(s.end_date)}
                      </span>
                    </span>
                    <span className="shrink-0 font-medium text-[var(--text-h)]">{s.amount === null ? '—' : money(s.amount)}</span>
                  </li>
                ))}
              </Group>
            )}
          </>
        )}
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </Dialog.Footer>
    </Dialog>
  )
}
