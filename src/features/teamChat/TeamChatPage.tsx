import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Archive, ChevronDown, Hash, MessagesSquare, SquarePen } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { PageLoader } from '@/components/ui/Spinner'
import { SearchBox } from '@/components/ui/SearchBox'
import { Dialog } from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/useToast'
import { useHeaderTitle } from '@/store/usePageTitleStore'
import { cn } from '@/lib/utils'
import { formatListTime } from '@/features/inbox/inboxFormat'
import type { ChatChannel } from '@/api/chatApi'
import { useAuthStore } from '@/store/useAuthStore'
import { ChannelDialog } from './admin/ChannelDialog'
import { useChatChannels, useChatMe, useChatPeople, useOpenDirect } from './useTeamChat'
import { messageSummary, speakerPrefix } from './chatPreview'

function ChannelRow({ channel, meId, onOpen }: { channel: ChatChannel; meId: string; onOpen: () => void }) {
  const last = channel.last_message
  const prefix = last ? speakerPrefix(last, meId, channel.is_direct) : null
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 pl-3 text-left hover:bg-[var(--surface-hover)]">
      {channel.is_direct ? (
        <Avatar name={channel.name} size={48} />
      ) : (
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
          {channel.is_archived ? <Archive size={19} /> : <Hash size={21} />}
        </span>
      )}
      <span className="min-w-0 flex-1 border-b border-[var(--border)] py-3 pr-3 [li:last-child_&]:border-b-0">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[15px] font-semibold text-[var(--text-h)]">{channel.name}</span>
          {channel.last_message_at && (
            <span className={cn('shrink-0 text-[11px]', channel.unread_count > 0 ? 'font-semibold text-[var(--success)]' : 'text-[var(--text-muted)]')}>{formatListTime(channel.last_message_at)}</span>
          )}
        </span>
        <span className="mt-0.5 flex items-center justify-between gap-2">
          <span className={cn('truncate text-[13px]', channel.unread_count > 0 ? 'font-semibold text-[var(--text-h)]' : 'text-[var(--text-muted)]')}>
            {last ? `${prefix ? `${prefix}: ` : ''}${messageSummary(last)}` : 'No messages yet'}
          </span>
          {channel.unread_count > 0 && (
            <span className="min-w-5 shrink-0 rounded-full bg-[var(--success)] px-1.5 text-center text-[11px] font-bold leading-5 text-white">{channel.unread_count}</span>
          )}
        </span>
      </span>
    </button>
  )
}

export function TeamChatPage() {
  useHeaderTitle('Team Chat')
  const navigate = useNavigate()
  const { show } = useToast()
  const [search, setSearch] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const { data: me } = useChatMe()
  const { data: channels = [], isLoading, isError, error } = useChatChannels()
  const { data: people = [], isLoading: loadingPeople } = useChatPeople(pickerOpen)
  const openDirect = useOpenDirect()
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const [creating, setCreating] = useState(false)
  const [showArchived, setShowArchived] = useState(false)

  const term = search.trim().toLowerCase()
  const visible = channels.filter((c) => !c.is_archived && (!term || c.name.toLowerCase().includes(term)))
  const groups = visible.filter((c) => !c.is_direct)
  const directs = visible.filter((c) => c.is_direct)
  // Only an admin sees these: it is how a channel is found again and restored.
  const archived = isAdmin ? channels.filter((c) => c.is_archived && (!term || c.name.toLowerCase().includes(term))) : []
  const meId = me?.id ?? ''

  function startDirect(staffId: string) {
    openDirect.mutate(staffId, {
      onSuccess: (channel) => {
        setPickerOpen(false)
        navigate(`/team-chat/${channel.id}`)
      },
      onError: (err) => show({ title: err instanceof Error ? err.message : "Couldn't open the chat", tone: 'error' }),
    })
  }

  const rows = (list: ChatChannel[]) => (
    <ul className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]">
      {list.map((c) => (
        <li key={c.id}>
          <ChannelRow channel={c} meId={meId} onOpen={() => navigate(`/team-chat/${c.id}`)} />
        </li>
      ))}
    </ul>
  )

  const section = (title: string, list: ChatChannel[]) =>
    list.length > 0 && (
      <section className="space-y-1.5">
        <h2 className="px-1 text-[11.5px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
          {title} · {list.length}
        </h2>
        {rows(list)}
      </section>
    )

  return (
    <div className="mx-auto flex h-full w-full max-w-lg flex-col">
      <div className="flex shrink-0 items-center gap-2 p-3 pb-2">
        <div className="min-w-0 flex-1 [&_form]:max-w-none [&_input]:h-11 [&_input]:rounded-full">
          <SearchBox value={search} onSubmit={setSearch} placeholder="Search chats…" />
        </div>
        {isAdmin && (
          <button type="button" onClick={() => setCreating(true)} disabled={!me} aria-label="New channel" title="New channel" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)] disabled:opacity-50">
            <Hash size={19} />
          </button>
        )}
        <button type="button" onClick={() => setPickerOpen(true)} aria-label="New chat" title="New chat" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
          <SquarePen size={19} />
        </button>
      </div>
      {pickerOpen && (
        <Dialog open onClose={() => setPickerOpen(false)} variant="sheet" className="sm:max-w-sm">
          <Dialog.Header>
            <Dialog.Title>New chat</Dialog.Title>
            <Dialog.CloseButton onClose={() => setPickerOpen(false)} />
          </Dialog.Header>
          <Dialog.Body className="px-2 py-2">
            {loadingPeople ? (
              <PageLoader />
            ) : people.length === 0 ? (
              <p className="p-3 text-center text-[13px] text-[var(--text-muted)]">No colleagues to chat with.</p>
            ) : (
              people.map((p) => (
                <button
                  key={p.staff_id}
                  type="button"
                  disabled={openDirect.isPending}
                  onClick={() => startDirect(p.staff_id)}
                  className="flex min-h-13 w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-[var(--surface-hover)] disabled:opacity-50"
                >
                  <Avatar name={p.name} size={38} />
                  <span className="truncate text-[14px] font-medium text-[var(--text-h)]">{p.name}</span>
                </button>
              ))
            )}
          </Dialog.Body>
        </Dialog>
      )}

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-4">
        {isLoading ? (
          <PageLoader />
        ) : isError ? (
          <p className="py-8 text-center text-[13px] text-[var(--error)]">{error instanceof Error ? error.message : "Couldn't load chats."}</p>
        ) : visible.length === 0 && archived.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center text-[13px] text-[var(--text-muted)]">
            <MessagesSquare size={28} aria-hidden />
            {search ? `No chats match “${search}”.` : 'No chats yet. Tap the pencil button to message a colleague.'}
          </div>
        ) : (
          <>
            {section('Channels', groups)}
            {section('Direct messages', directs)}
            {archived.length > 0 && (
              <div className="space-y-2">
                <button
                  type="button"
                  aria-expanded={showArchived}
                  onClick={() => setShowArchived((v) => !v)}
                  className="flex h-10 w-full items-center gap-1.5 px-1 text-[11.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]"
                >
                  <ChevronDown size={14} className={cn('transition-transform', !showArchived && '-rotate-90')} /> Archived ({archived.length})
                </button>
                {showArchived && rows(archived)}
              </div>
            )}
          </>
        )}
      </div>
      {creating && me && <ChannelDialog meId={me.id} onClose={() => setCreating(false)} onCreated={(id) => navigate(`/team-chat/${id}`)} />}
    </div>
  )
}
