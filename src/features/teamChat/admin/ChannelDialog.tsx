import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import * as chatApi from '@/api/chatApi'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { ToggleRow } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'

interface ChannelDialogProps {
  /** The channel being edited; leave out to create one. */
  channel?: chatApi.ChatChannel
  /** The signed-in admin's own staff id. */
  meId: string
  onClose: () => void
  onCreated?: (channelId: string) => void
}

/** Admin: create a channel, or rename it, choose its members and archive or restore it. */
export function ChannelDialog(props: ChannelDialogProps) {
  const { channel, onClose } = props
  // Both read afresh: saving a stale or half-loaded member list would remove people.
  const people = useQuery({ queryKey: ['team-chat', 'people'], queryFn: chatApi.fetchPeople, refetchOnMount: 'always', refetchOnWindowFocus: false })
  const members = useQuery({
    queryKey: ['team-chat', 'members', channel?.id ?? ''],
    queryFn: () => chatApi.fetchMembers(channel!.id),
    enabled: Boolean(channel),
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  })
  const needed = channel ? [people, members] : [people]
  const failed = needed.find((q) => q.isError)
  const ready = !failed && needed.every((q) => q.isFetchedAfterMount)

  return (
    <Dialog open onClose={onClose}>
      <Dialog.Header>
        <Dialog.Title>{channel ? 'Channel settings' : 'New channel'}</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      {ready ? (
        <ChannelForm {...props} people={people.data ?? []} members={members.data ?? []} />
      ) : (
        <Dialog.Body>
          {failed ? (
            <div className="space-y-3 py-8 text-center">
              <p role="alert" className="text-[13px] text-[var(--error)]">
                {errorText(failed.error)}
              </p>
              <Button variant="secondary" size="sm" onClick={() => needed.forEach((q) => void q.refetch())}>
                Try again
              </Button>
            </div>
          ) : (
            <PageLoader />
          )}
        </Dialog.Body>
      )}
    </Dialog>
  )
}

interface Option {
  id: string
  name: string
}

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id))

function ChannelForm({ channel, meId, onClose, onCreated, people, members }: ChannelDialogProps & { people: chatApi.ChatPerson[]; members: chatApi.ChatMember[] }) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  // The people list leaves the viewer out, so "You" is added: an admin can stay in, join or leave.
  const options: Option[] = [{ id: meId, name: 'You' }, ...people.map((p) => ({ id: p.staff_id, name: p.name }))]
  const current = members.map((m) => m.staff_id)
  // The server refuses a member list naming anyone who can no longer be added, e.g. deactivated staff.
  const unavailable = members.filter((m) => !options.some((o) => o.id === m.staff_id))
  const startSelected = current.filter((id) => options.some((o) => o.id === id))

  const [name, setName] = useState(channel?.name ?? '')
  const [description, setDescription] = useState(channel?.description ?? '')
  const [archived, setArchived] = useState(channel?.is_archived ?? false)
  const [selected, setSelected] = useState<string[]>(startSelected)
  const [search, setSearch] = useState('')
  const [confirming, setConfirming] = useState(false)

  const membersChanged = !sameIds(selected, startSelected)
  const detailsChanged = Boolean(channel) && (name.trim() !== channel!.name || description.trim() !== (channel!.description ?? '') || archived !== channel!.is_archived)
  const removed = membersChanged ? members.filter((m) => !selected.includes(m.staff_id)) : []
  const archiving = Boolean(channel) && archived && !channel!.is_archived
  const canSave = name.trim() !== '' && (!channel || detailsChanged || membersChanged)

  const save = useMutation({
    mutationFn: async () => {
      if (!channel) return chatApi.createChannel({ name: name.trim(), description: description.trim() || undefined, memberIds: selected })
      if (detailsChanged) await chatApi.updateChannel(channel.id, { name: name.trim(), description: description.trim() || null, isArchived: archived })
      // Sent only when changed, so renaming never touches the members.
      if (membersChanged) await chatApi.setMembers(channel.id, selected)
      return null
    },
    onSuccess: async (created) => {
      // Waits for the channel list first, so a new channel is there before its page opens.
      await queryClient.invalidateQueries({ queryKey: ['team-chat'] })
      show({ title: channel ? 'Channel saved' : 'Channel created', tone: 'success' })
      onClose()
      if (created) onCreated?.(created.id)
    },
    onError: (e) => {
      // A save can fail half done (details saved, members refused), so read again.
      void queryClient.invalidateQueries({ queryKey: ['team-chat'] })
      setConfirming(false)
      show({ title: errorText(e), tone: 'error' })
    },
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!canSave || save.isPending) return
    if (archiving || removed.length > 0) setConfirming(true)
    else save.mutate()
  }

  const term = search.trim().toLowerCase()
  const visible = options.filter((o) => !term || o.name.toLowerCase().includes(term))
  const toggle = (id: string) => setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <Dialog.Body className="space-y-4">
        <Field label="Channel name *">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Acme onboarding" className="h-11" />
        </Field>
        <Field label="Description" hint="Optional">
          <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
        </Field>

        <div className="space-y-2">
          <p className="text-[13px] font-medium text-[var(--text-h)]">Members ({selected.length})</p>
          <div className="relative">
            <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              // Filters the list below as you type; Enter must not save the channel.
              onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
              placeholder="Search staff…"
              aria-label="Search staff"
              className="h-11 pl-9"
            />
          </div>
          <ul className="max-h-64 overflow-y-auto rounded-xl ring-1 ring-[var(--border)]">
            {visible.length === 0 && <li className="px-3 py-3 text-[13px] text-[var(--text-muted)]">No staff found.</li>}
            {visible.map((o) => (
              <li key={o.id}>
                <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-[var(--surface-hover)]">
                  <input type="checkbox" checked={selected.includes(o.id)} onChange={() => toggle(o.id)} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
                  <Avatar name={o.name} size={28} />
                  <span className="min-w-0 truncate text-[14px] text-[var(--text-h)]">{o.name}</span>
                </label>
              </li>
            ))}
          </ul>
          <p className="text-[12px] text-[var(--text-muted)]">Admins can open and post in every channel without being added.</p>
          {unavailable.length > 0 && (
            <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
              Not in the list: {unavailable.map((m) => m.name).join(', ')}. They can no longer be added, so changing the members removes them.
            </p>
          )}
        </div>

        {channel && (
          <div className="rounded-xl ring-1 ring-[var(--border)]">
            <ToggleRow title="Archived" text="History stays, but nobody can post. Turn off to restore the channel." checked={archived} onChange={setArchived} />
          </div>
        )}
      </Dialog.Body>
      <Dialog.Footer>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={!canSave || save.isPending}>
          {save.isPending ? 'Saving…' : channel ? 'Save' : 'Create channel'}
        </Button>
      </Dialog.Footer>

      {confirming && (
        <ConfirmDialog
          title={archiving ? 'Archive this channel?' : 'Remove members?'}
          confirmLabel={archiving ? 'Archive and save' : 'Remove and save'}
          busy={save.isPending}
          onConfirm={() => save.mutate()}
          onClose={() => setConfirming(false)}
        >
          {archiving && <p>Nobody will be able to post. The history stays, and you can restore the channel later.</p>}
          {removed.length > 0 && (
            <p className={archiving ? 'mt-2' : ''}>
              Removed from this channel: <span className="font-semibold">{removed.map((m) => m.name).join(', ')}</span>.
            </p>
          )}
        </ConfirmDialog>
      )}
    </form>
  )
}
