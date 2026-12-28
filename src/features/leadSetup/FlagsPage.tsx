import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Flag as FlagIcon, MoreVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input } from '@/components/ui/Input'
import { createFlag, deleteFlag, fetchFlags, updateFlag, type Flag } from '@/api/leadSetupApi'
import { cn } from '@/lib/utils'
import { ColorPicker, ConfirmDialog, SetupPage } from './setupParts'
import { PALETTE } from './palette'
import { useSetupAction } from './useSetupAction'

const REFRESH = ['setup-flags', 'lead-flags']

export function FlagsPage() {
  const query = useQuery({ queryKey: ['setup-flags'], queryFn: fetchFlags })
  const flags = (query.data ?? []).filter((f) => !f.deleted).sort((a, b) => a.sort_order - b.sort_order)
  const [editing, setEditing] = useState<Flag | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Flag | null>(null)
  // The flag whose Edit / Delete choices are open.
  const [menu, setMenu] = useState<Flag | null>(null)
  const toggle = useSetupAction((input: { id: string; active: boolean }) => updateFlag(input.id, { active: input.active }), 'Flag updated', REFRESH)
  const remove = useSetupAction((flagId: string) => deleteFlag(flagId), 'Flag deleted', REFRESH)

  return (
    <SetupPage bare title="Flags" subtitle="Call flags your team puts on leads." query={query} action={null}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12.5px] text-[var(--text-muted)]">
          {flags.length} flag{flags.length === 1 ? '' : 's'}
        </p>
        <Button className="h-10 rounded-xl" onClick={() => setEditing('new')}>
          <Plus size={16} /> Add flag
        </Button>
      </div>
      {flags.length === 0 ? (
        <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">No flags yet.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {flags.map((flag) => {
            const color = flag.color || PALETTE[9]
            return (
              <li key={flag.id} className="flex items-center gap-2 rounded-2xl bg-[var(--surface)] p-2.5 ring-1 ring-[var(--border)]">
                <span aria-hidden className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', !flag.active && 'opacity-40')} style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}>
                  <FlagIcon size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 break-words text-[14.5px] font-semibold leading-snug text-[var(--text-h)]">{flag.name}</span>
                  <span className="block text-[12px] text-[var(--text-muted)]">
                    {flag.lead_count ?? 0} lead{flag.lead_count === 1 ? '' : 's'}
                    {flag.active ? ' · On' : ' · Off'}
                  </span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={flag.active}
                  aria-label={`${flag.name} can be picked on a lead`}
                  disabled={toggle.isPending}
                  onClick={() => toggle.mutate({ id: flag.id, active: !flag.active })}
                  className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50', flag.active ? 'bg-[var(--accent)]' : 'bg-[var(--border)]')}
                >
                  <span aria-hidden className={cn('absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', flag.active && 'translate-x-5')} />
                </button>
                <button type="button" onClick={() => setMenu(flag)} aria-label={`More for ${flag.name}`} aria-haspopup="dialog" className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
                  <MoreVertical size={18} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <p className="text-center text-[12px] text-[var(--text-muted)]">Switch a flag off to stop it being picked. Leads that already have it keep it.</p>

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
              <Pencil size={17} aria-hidden /> Edit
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
      {editing && <FlagDialog flag={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog
          title="Delete flag?"
          confirmLabel="Delete"
          busy={remove.isPending}
          onClose={() => setDeleting(null)}
          onConfirm={() => remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
        >
          No one will be able to pick “{deleting.name}” any more. Leads that already have it ({deleting.lead_count ?? 0}) keep it.
        </ConfirmDialog>
      )}
    </SetupPage>
  )
}

/** Add a flag (flag = null) or edit one. Also opened from the Flags page. */
export function FlagDialog({ flag, onClose }: { flag: Flag | null; onClose: () => void }) {
  const [name, setName] = useState(flag?.name ?? '')
  const [color, setColor] = useState(flag?.color || PALETTE[3])
  const save = useSetupAction(
    () => (flag ? updateFlag(flag.id, { name: name.trim(), color }) : createFlag({ name: name.trim(), color })),
    flag ? 'Flag updated' : 'Flag added',
    REFRESH,
  )
  const close = () => !save.isPending && onClose()

  function submit(e: FormEvent) {
    e.preventDefault()
    if (name.trim() && !save.isPending) save.mutate(undefined, { onSuccess: onClose })
  }

  return (
    <Dialog open onClose={close} variant="sheet" className="sm:max-w-md">
      <Dialog.Header>
        <Dialog.Title>{flag ? 'Edit flag' : 'Add flag'}</Dialog.Title>
        <Dialog.CloseButton onClose={close} />
      </Dialog.Header>
      <form onSubmit={submit}>
        <Dialog.Body className="space-y-4">
          <Field label="Name *" hint={flag ? 'Changes it on every lead that has it.' : undefined}>
            <Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Hot lead" className="h-11 rounded-xl" />
          </Field>
          <Field label="Colour">
            <ColorPicker value={color} onChange={setColor} />
          </Field>
        </Dialog.Body>
        <Dialog.Footer>
          <Button type="submit" className="h-11 w-full justify-center rounded-xl" disabled={!name.trim() || save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </Dialog.Footer>
      </form>
    </Dialog>
  )
}
