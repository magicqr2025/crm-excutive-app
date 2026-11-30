import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import * as api from '@/api/ticketsApi'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { Section, TeamHeader, ToggleRow } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'

type Kind = 'categories' | 'products'

/** Admin: the categories and products a ticket can be filed under. */
export function TicketSetupPage() {
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <TeamHeader title="Ticket Setup" subtitle="What tickets can be filed under." backTo="/admin" />
      <div className="mx-auto grid w-full max-w-5xl items-start gap-3 px-4 pb-10 pt-4 md:px-6 lg:grid-cols-2">
        <MasterList kind="categories" title="Categories" hint="Tickets by topic, e.g. Billing or Login." noun="category" />
        <MasterList kind="products" title="Products & features" hint="What a ticket is about, e.g. Inbox or Automation." noun="product or feature" />
      </div>
    </div>
  )
}

/** A change to the list. The ticket screens read the same lists, so they refresh too. */
function useMasterChange<T>(fn: (vars: T) => Promise<unknown>, done?: () => void) {
  const queryClient = useQueryClient()
  const { show } = useToast()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => done?.(),
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
    onSettled: () => Promise.all(['crm-ticket-masters', 'crm-tickets'].map((key) => queryClient.invalidateQueries({ queryKey: [key] }))),
  })
}

function MasterList({ kind, title, hint, noun }: { kind: Kind; title: string; hint: string; noun: string }) {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  // Its own key: this list includes the switched-off entries the ticket form must not offer.
  const query = useQuery({ queryKey: ['crm-ticket-masters', kind, 'all', businessId], queryFn: () => api.fetchAllTicketMasters(kind) })
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<api.TicketMaster | null>(null)
  const [deleting, setDeleting] = useState<api.TicketMaster | null>(null)

  const create = useMasterChange(
    (value: string) => api.createTicketMaster(kind, value),
    () => setName(''),
  )
  const toggle = useMasterChange((v: { id: string; isActive: boolean }) => api.updateTicketMaster(kind, v.id, { isActive: v.isActive }))
  const remove = useMasterChange(
    (id: string) => api.deleteTicketMaster(kind, id),
    () => setDeleting(null),
  )

  function add(e: FormEvent) {
    e.preventDefault()
    if (name.trim() && !create.isPending) create.mutate(name.trim())
  }

  return (
    <Section title={title} hint={hint}>
      <form onSubmit={add} className="flex gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder={`New ${noun}`} aria-label={`New ${noun}`} className="h-11" />
        <Button type="submit" className="h-11 shrink-0 gap-1" disabled={!name.trim() || create.isPending}>
          <Plus size={15} /> Add
        </Button>
      </form>

      {query.isLoading ? (
        <PageLoader />
      ) : query.isError ? (
        <div className="space-y-2 py-4 text-center">
          <p role="alert" className="text-[13px] text-[var(--error)]">
            {errorText(query.error)}
          </p>
          <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : !query.data?.length ? (
        <p className="py-4 text-center text-[13px] text-[var(--text-muted)]">Nothing here yet.</p>
      ) : (
        <ul className="space-y-2">
          {query.data.map((item) => (
            <li key={item.id} className="rounded-xl ring-1 ring-[var(--border)]">
              <div className="flex items-center gap-1 pl-3 pr-1 pt-1">
                <p className="min-w-0 flex-1 break-words text-[14px] font-medium text-[var(--text-h)]">{item.name}</p>
                {!item.is_active && <Badge>Inactive</Badge>}
                <Button variant="ghost" className="h-11 w-11 shrink-0 justify-center p-0" onClick={() => setEditing(item)} aria-label={`Rename ${item.name}`}>
                  <Pencil size={15} />
                </Button>
                <Button variant="ghost" className="h-11 w-11 shrink-0 justify-center p-0 text-[var(--error)]" onClick={() => setDeleting(item)} aria-label={`Delete ${item.name}`}>
                  <Trash2 size={15} />
                </Button>
              </div>
              <ToggleRow
                title="Active"
                text="Offered when a ticket is raised."
                checked={item.is_active}
                disabled={toggle.isPending}
                onChange={(isActive) => toggle.mutate({ id: item.id, isActive })}
              />
            </li>
          ))}
        </ul>
      )}

      {editing && <RenameDialog kind={kind} item={editing} noun={noun} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog title={`Delete “${deleting.name}”?`} confirmLabel="Delete" busy={remove.isPending} onConfirm={() => remove.mutate(deleting.id)} onClose={() => setDeleting(null)}>
          <p>If any ticket already uses this {noun}, it can't be deleted. Switch it off instead.</p>
        </ConfirmDialog>
      )}
    </Section>
  )
}

function RenameDialog({ kind, item, noun, onClose }: { kind: Kind; item: api.TicketMaster; noun: string; onClose: () => void }) {
  const [name, setName] = useState(item.name)
  const rename = useMasterChange((value: string) => api.updateTicketMaster(kind, item.id, { name: value }), onClose)
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || rename.isPending) return
    if (name.trim() === item.name) return onClose()
    rename.mutate(name.trim())
  }

  return (
    <Dialog open onClose={onClose} variant="sheet">
      <Dialog.Header>
        <Dialog.Title>Rename {noun}</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <form onSubmit={save}>
        <Dialog.Body>
          <Field label="Name *">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
          </Field>
        </Dialog.Body>
        <Dialog.Footer>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!name.trim() || rename.isPending}>
            {rename.isPending ? 'Saving…' : 'Save'}
          </Button>
        </Dialog.Footer>
      </form>
    </Dialog>
  )
}
