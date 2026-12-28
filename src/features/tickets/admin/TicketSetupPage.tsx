import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Folder, MoreVertical, Package, Pencil, Plus, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import * as api from '@/api/ticketsApi'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/useAuthStore'

type Kind = 'categories' | 'products'

const LISTS = [
  { kind: 'categories', tab: 'Categories', hint: 'Tickets by topic, e.g. Billing or Login.', noun: 'category', icon: Folder },
  { kind: 'products', tab: 'Products & features', hint: 'What a ticket is about, e.g. Inbox or Automation.', noun: 'product or feature', icon: Package },
] as const

/** Admin: the categories and products a ticket can be filed under. */
export function TicketSetupPage() {
  const [kind, setKind] = useState<Kind>('categories')
  const list = LISTS.find((l) => l.kind === kind) ?? LISTS[0]
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <PageHeader title="Ticket Setup" />
      <div role="tablist" className="flex shrink-0 border-b border-[var(--border)] bg-[var(--surface)]">
        {LISTS.map(({ kind: value, tab, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={kind === value}
            onClick={() => setKind(value)}
            className={cn('flex h-11 flex-1 items-center justify-center gap-2 border-b-2 text-[13.5px] font-semibold', kind === value ? 'border-[var(--accent)] text-[var(--accent-strong)]' : 'border-transparent text-[var(--text-muted)]')}
          >
            <Icon size={16} aria-hidden /> {tab}
          </button>
        ))}
      </div>
      <div className="mx-auto w-full max-w-2xl px-3 pb-10 pt-3 md:px-6">
        {/* Keyed, so what was typed for one list never lands in the other. */}
        <MasterList key={list.kind} kind={list.kind} hint={list.hint} noun={list.noun} icon={list.icon} />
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

function MasterList({ kind, hint, noun, icon: Icon }: { kind: Kind; hint: string; noun: string; icon: typeof Folder }) {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  // Its own key: this list includes the switched-off entries the ticket form must not offer.
  const query = useQuery({ queryKey: ['crm-ticket-masters', kind, 'all', businessId], queryFn: () => api.fetchAllTicketMasters(kind) })
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<api.TicketMaster | null>(null)
  const [deleting, setDeleting] = useState<api.TicketMaster | null>(null)
  // The entry whose Rename / Delete choices are open.
  const [menu, setMenu] = useState<api.TicketMaster | null>(null)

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
    <div className="space-y-2">
      <form onSubmit={add} className="flex gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder={`New ${noun}`} aria-label={`New ${noun}`} className="h-11 rounded-xl" />
        <Button type="submit" className="h-11 shrink-0 gap-1 rounded-xl" disabled={!name.trim() || create.isPending}>
          <Plus size={16} /> Add
        </Button>
      </form>
      <p className="px-1 text-[12px] text-[var(--text-muted)]">{hint}</p>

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
        <>
          <ul className="space-y-2">
            {query.data.map((item) => (
              <li key={item.id} className="flex items-center gap-2.5 rounded-2xl bg-[var(--surface)] p-2.5 ring-1 ring-[var(--border)]">
                <span aria-hidden className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-bg)] text-[var(--accent-strong)]', !item.is_active && 'opacity-40')}>
                  <Icon size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-[14.5px] font-semibold leading-snug text-[var(--text-h)]">{item.name}</span>
                  <span className="block text-[12px] text-[var(--text-muted)]">{item.is_active ? 'Active' : 'Inactive'}</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={item.is_active}
                  aria-label={`${item.name} is offered when a ticket is raised`}
                  disabled={toggle.isPending}
                  onClick={() => toggle.mutate({ id: item.id, isActive: !item.is_active })}
                  className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50', item.is_active ? 'bg-[var(--accent)]' : 'bg-[var(--border)]')}
                >
                  <span aria-hidden className={cn('absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', item.is_active && 'translate-x-5')} />
                </button>
                <button type="button" onClick={() => setMenu(item)} aria-label={`More for ${item.name}`} aria-haspopup="dialog" className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
                  <MoreVertical size={18} />
                </button>
              </li>
            ))}
          </ul>
          <p className="text-center text-[12px] text-[var(--text-muted)]">Active ones are offered when a ticket is raised.</p>
        </>
      )}

      {menu && (
        <Dialog open variant="sheet" onClose={() => setMenu(null)} className="sm:max-w-sm">
          <Dialog.Header>
            <Dialog.Title>{menu.name}</Dialog.Title>
            <Dialog.CloseButton onClose={() => setMenu(null)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setEditing(menu)
                setMenu(null)
              }}
              className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
            >
              <Pencil size={17} aria-hidden /> Rename
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleting(menu)
                setMenu(null)
              }}
              className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-medium text-[var(--error)] hover:bg-[var(--error-bg)]"
            >
              <Trash2 size={17} aria-hidden /> Delete
            </button>
          </Dialog.Body>
        </Dialog>
      )}
      {editing && <RenameDialog kind={kind} item={editing} noun={noun} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog title={`Delete “${deleting.name}”?`} confirmLabel="Delete" busy={remove.isPending} onConfirm={() => remove.mutate(deleting.id)} onClose={() => setDeleting(null)}>
          <p>If any ticket already uses this {noun}, it can't be deleted. Switch it off instead.</p>
        </ConfirmDialog>
      )}
    </div>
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
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className="h-11 rounded-xl" />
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
