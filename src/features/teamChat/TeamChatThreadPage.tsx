import { Fragment, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Archive, ArrowLeft, AtSign, FileText, Hash, ListChecks, Paperclip, Send, Settings2, X } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { PageLoader } from '@/components/ui/Spinner'
import { Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { avatarColor, cn } from '@/lib/utils'
import { formatClock, formatDayLabel } from '@/features/inbox/inboxFormat'
import { fetchChatAttachment, lookupTeammates, type ChatAttachment, type ChatLookupItem, type ChatMessage, type ChatTagInput } from '@/api/chatApi'
import { taskTypeLabel } from '@/features/tasks/taskUi'
import type { TaskType } from '@/api/crmApi'
import { useAuthStore, useCan } from '@/store/useAuthStore'
import { ChannelDialog } from './admin/ChannelDialog'
import { AssignTaskDialog } from './AssignTaskDialog'
import { useChatChannels, useChatMe, useChatMessages, useMarkChatRead, useSendChatMessage } from './useTeamChat'

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

// The attachment endpoint needs the session header, so files are fetched as Blobs.
function ImageThumb({ attachment }: { attachment: ChatAttachment }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    let objectUrl: string | null = null
    fetchChatAttachment(attachment.id)
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch(() => {})
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [attachment.id])
  if (!url) return <div className="h-28 w-44 animate-pulse rounded-lg bg-[var(--surface-hover)]" />
  return <img src={url} alt={attachment.file_name} className="max-h-60 max-w-full rounded-lg object-cover" />
}

function FileChip({ attachment }: { attachment: ChatAttachment }) {
  const { show } = useToast()
  async function open() {
    try {
      const blob = await fetchChatAttachment(attachment.id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = attachment.file_name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (err) {
      show({ title: err instanceof Error ? err.message : 'Could not open the file', tone: 'error' })
    }
  }
  return (
    <button
      type="button"
      onClick={open}
      className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-[var(--border)] px-2.5 py-1.5 text-[12.5px] text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
    >
      <FileText size={14} className="shrink-0 text-[var(--text-muted)]" />
      <span className="truncate">{attachment.file_name}</span>
      <span className="shrink-0 text-[var(--text-muted)]">· {formatSize(attachment.size)}</span>
    </button>
  )
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Highlights the @names a message mentions; yours stands out more.
function MessageBody({ body, mentions, meId }: { body: string; mentions: ChatMessage['refs']; meId: string | undefined }) {
  const staff = mentions.filter((r) => r.kind === 'staff')
  if (staff.length === 0) return <>{body}</>
  const tokens = staff.map((r) => `@${r.label.replace(/\s+/g, '')}`)
  const parts = body.split(new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'g'))
  return (
    <>
      {parts.map((part, i) => {
        const idx = tokens.indexOf(part)
        if (idx === -1) return part
        const isMe = staff[idx].id === meId
        return (
          <span key={i} className={cn('rounded px-0.5 font-semibold', isMe ? 'bg-[var(--accent)] text-[var(--ink)]' : 'bg-[var(--accent-bg)] text-[var(--accent-strong)]')}>
            {part}
          </span>
        )
      })}
    </>
  )
}

function MessageItem({
  message,
  mine,
  showName,
  channelNames,
  meId,
  onMakeTask,
}: {
  message: ChatMessage
  mine: boolean
  showName: boolean
  channelNames: boolean
  meId: string | undefined
  onMakeTask?: () => void
}) {
  const tasks = message.refs.filter((r) => r.kind === 'task')
  const tags = message.refs.filter((r) => r.kind !== 'task' && r.kind !== 'staff')
  return (
    <div className={cn('flex', mine ? 'justify-end pl-10' : 'justify-start pr-10')}>
      <div
        className={cn(
          'relative min-w-24 max-w-full rounded-xl px-2.5 pb-1 pt-1.5 text-[14.5px] text-[var(--text-h)] shadow-[0_1px_1.5px_rgba(0,0,0,0.14)]',
          // Yours is tinted; the tint is mixed into the surface so the wallpaper never shows through.
          mine ? 'bg-[color-mix(in_srgb,var(--accent)_18%,var(--surface))]' : 'bg-[var(--surface)]',
          showName && (mine ? 'rounded-tr-none' : 'rounded-tl-none'),
        )}
      >
        {showName && (
          <span
            aria-hidden
            className={cn(
              'absolute top-0 h-2.5 w-2',
              mine
                ? '-right-2 bg-[color-mix(in_srgb,var(--accent)_18%,var(--surface))] [clip-path:polygon(0_0,100%_0,0_100%)]'
                : '-left-2 bg-[var(--surface)] [clip-path:polygon(0_0,100%_0,100%_100%)]',
            )}
          />
        )}
        {!mine && showName && channelNames && (
          <p className="mb-0.5 text-[12px] font-semibold" style={{ color: avatarColor(message.author_name) }}>
            {message.author_name}
          </p>
        )}
        {message.attachments.length > 0 && (
          <div className="mb-1 flex flex-wrap gap-2">
            {message.attachments.map((a) =>
              a.mime_type.startsWith('image/') ? <ImageThumb key={a.id} attachment={a} /> : <FileChip key={a.id} attachment={a} />,
            )}
          </div>
        )}
        {message.body && (
          <p className="whitespace-pre-wrap break-words leading-snug">
            <MessageBody body={message.body} mentions={message.refs} meId={meId} />
          </p>
        )}
        {tasks.map((t) => (
          <div key={t.id} className="mt-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-bg)] p-2.5">
            <div className="flex items-start gap-2">
              <ListChecks size={15} className="mt-0.5 shrink-0 text-[var(--accent-strong)]" />
              <div className="min-w-0">
                <p className="text-[13px] font-medium">{t.label}</p>
                {t.task && (
                  <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                    {taskTypeLabel(t.task.task_type as TaskType)} · Assigned to {t.task.assignee_name} · {t.task.status.replace('_', ' ')}
                  </p>
                )}
              </div>
            </div>
          </div>
        ))}
        {tags.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <span
                key={`${t.kind}-${t.id}`}
                className="inline-flex max-w-full items-center rounded-md border border-[var(--border)] px-1.5 py-0.5 text-[12px] font-medium text-[var(--text-muted)]"
              >
                {t.kind === 'staff' ? '@' : ''}
                {t.label}
              </span>
            ))}
          </div>
        )}
        <div className="mt-0.5 flex items-center justify-end gap-2.5">
          {onMakeTask && message.body && (
            <button type="button" onClick={onMakeTask} className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-strong)] hover:underline">
              <ListChecks size={11} /> Make task
            </button>
          )}
          <span className="text-[10.5px] leading-none text-[var(--text-muted)]">{formatClock(message.created_at)}</span>
        </div>
      </div>
    </div>
  )
}

export function TeamChatThreadPage() {
  const { channelId } = useParams<{ channelId: string }>()
  const navigate = useNavigate()
  const { show } = useToast()
  const scrollRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const canAddTask = useCan('tasks', 'add')
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [assigning, setAssigning] = useState<{ title: string } | null>(null)
  const [tags, setTags] = useState<{ token: string; ref: ChatTagInput }[]>([])
  const [trigger, setTrigger] = useState<{ query: string; start: number } | null>(null)
  const [results, setResults] = useState<ChatLookupItem[]>([])

  // Typeahead: the "@word" being typed before the caret, matched against teammates in this channel.
  useEffect(() => {
    if (!trigger || !channelId) return
    let cancelled = false
    const timer = setTimeout(() => {
      lookupTeammates(channelId, trigger.query)
        .then((list) => !cancelled && setResults(list))
        .catch(() => !cancelled && setResults([]))
    }, 150)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [trigger, channelId])

  function onTextChange(value: string, caret: number) {
    setText(value)
    const m = /(^|\s)@([^\s@]{0,30})$/.exec(value.slice(0, caret))
    setTrigger(m ? { query: m[2], start: caret - m[2].length - 1 } : null)
    if (!m) setResults([])
  }

  function chooseMention(item: ChatLookupItem) {
    if (!trigger) return
    const token = `@${item.label.split(' · ')[0].replace(/\s+/g, '')}`
    const caret = trigger.start + 1 + trigger.query.length
    setText(`${text.slice(0, trigger.start)}${token} ${text.slice(caret)}`)
    setTags((cur) => [...cur.filter((t) => t.token !== token), { token, ref: { kind: 'staff', id: item.id } }])
    setTrigger(null)
    setResults([])
    requestAnimationFrame(() => areaRef.current?.focus())
  }

  // The "@" button does what typing "@" does.
  function insertAt() {
    const el = areaRef.current
    const caret = el?.selectionStart ?? text.length
    const before = text.slice(0, caret)
    const lead = before.length > 0 && !/\s$/.test(before) ? ' ' : ''
    const next = `${before}${lead}@${text.slice(caret)}`
    const pos = before.length + lead.length + 1
    onTextChange(next, pos)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(pos, pos)
    })
  }

  const { data: me } = useChatMe()
  const { data: channels, isLoading: loadingChannels } = useChatChannels()
  const { data, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } = useChatMessages(channelId)
  const send = useSendChatMessage()
  const markRead = useMarkChatRead()

  const channel = channels?.find((c) => c.id === channelId)
  // Pages are newest-first; the thread reads oldest-first.
  const messages = (data?.pages.flatMap((p) => p.data) ?? []).slice().reverse()
  const newest = messages[messages.length - 1]
  const unread = channel?.unread_count ?? 0
  // An admin may post in any channel without being a member (the first post adds them). Never in others' direct messages.
  const canPost = !channel?.is_archived && (channel?.is_member !== false || (isAdmin && !channel?.is_direct))
  const canAssign = canPost && canAddTask

  // Clear the unread badge when opened, and again whenever more arrive while it's open.
  useEffect(() => {
    if (channelId && newest && unread > 0) markRead.mutate({ channelId, messageId: newest.id })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelId, newest?.id, unread])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [newest?.id, channelId])

  function submit() {
    const body = text.trim()
    if (!channelId || (!body && files.length === 0) || send.isPending) return
    send.mutate(
      { channelId, body, files, refs: tags.filter((t) => body.includes(t.token)).map((t) => t.ref) },
      {
        onSuccess: () => {
          setText('')
          setFiles([])
          setTags([])
          setTrigger(null)
          setResults([])
        },
        onError: (err) => show({ title: err instanceof Error ? err.message : 'Failed to send message', tone: 'error' }),
      },
    )
  }

  if (loadingChannels) return <PageLoader />

  if (!channel) {
    return (
      <div className="mx-auto flex h-full w-full max-w-lg flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-[14px] font-medium text-[var(--text-h)]">This chat isn't available</p>
        <p className="text-[13px] text-[var(--text-muted)]">It may be archived, or you aren't a member.</p>
        <button type="button" onClick={() => navigate('/team-chat')} className="text-[13px] font-semibold text-[var(--accent)] hover:underline">
          Back to Team Chat
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-lg flex-col bg-[var(--bg)]">
      <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border)] bg-[var(--surface)] py-2 pl-1 pr-1.5 shadow-[var(--shadow-sm)]">
        <button
          type="button"
          onClick={() => navigate('/team-chat')}
          aria-label="Back to Team Chat"
          className="flex h-10 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
        >
          <ArrowLeft size={20} />
        </button>
        {channel.is_direct ? (
          <Avatar name={channel.name} size={40} />
        ) : (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
            {channel.is_archived ? <Archive size={16} /> : <Hash size={17} />}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15.5px] font-semibold leading-tight text-[var(--text-h)]">{channel.name}</p>
          {!channel.is_direct && (
            <p className="truncate text-[12px] text-[var(--text-muted)]">
              {[`${channel.member_count} member${channel.member_count === 1 ? '' : 's'}`, channel.is_archived && 'Archived', channel.description].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        {isAdmin && !channel.is_direct && (
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            disabled={!me}
            aria-label="Channel settings"
            title="Channel settings"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
          >
            <Settings2 size={19} />
          </button>
        )}
      </div>

      <div ref={scrollRef} className="chat-wall min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-3">
        {hasNextPage && (
          <button
            type="button"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
            className="mx-auto block rounded-full bg-[var(--surface)] px-4 py-1.5 text-[12px] font-semibold text-[var(--accent-strong)] shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)]"
          >
            {isFetchingNextPage ? 'Loading…' : 'Load earlier messages'}
          </button>
        )}
        {isLoading ? (
          <PageLoader />
        ) : messages.length === 0 ? (
          <p className="mx-auto my-8 w-fit rounded-full bg-[var(--surface)] px-4 py-2 text-[12.5px] text-[var(--text-muted)] ring-1 ring-[var(--border)]">No messages yet. Say hello.</p>
        ) : (
          messages.map((m, i) => {
            const before = messages[i - 1]
            const newDay = !before || new Date(before.created_at).toDateString() !== new Date(m.created_at).toDateString()
            // The first message of a run by one person gets the tail and, in a channel, the name.
            const first = newDay || before.author_id !== m.author_id
            return (
              <Fragment key={m.id}>
                {newDay && (
                  <div className="sticky top-0 z-[1] flex justify-center py-1.5">
                    <span className="rounded-lg bg-[var(--surface)] px-3 py-1 text-[11.5px] font-semibold text-[var(--text-muted)] shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)]">{formatDayLabel(m.created_at)}</span>
                  </div>
                )}
                <div className={first && i > 0 ? 'pt-1.5' : undefined}>
                  <MessageItem message={m} mine={m.author_id === me?.id} showName={first} channelNames={!channel.is_direct} meId={me?.id} onMakeTask={canAssign ? () => setAssigning({ title: m.body }) : undefined} />
                </div>
              </Fragment>
            )
          })
        )}
      </div>

      {canPost ? (
        <div className="chat-wall relative shrink-0 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
          {trigger && results.length > 0 && (
            <ul className="absolute bottom-full left-3 right-3 z-10 mb-1 max-h-52 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-lg">
              {results.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault()
                      chooseMention(item)
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13.5px] text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
                  >
                    <Avatar name={item.label} size={24} />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {files.length > 0 && (
            <div className="mx-2 flex flex-wrap gap-1.5 rounded-2xl bg-[var(--surface)] p-2 shadow-[var(--shadow-sm)]">
              {files.map((f, i) => (
                <span key={`${f.name}-${i}`} className="inline-flex max-w-full items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-[12px]">
                  <span className="truncate">{f.name}</span>
                  <button type="button" aria-label="Remove file" onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}>
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="flex items-end gap-1.5 p-2">
            <input
              ref={fileRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                setFiles((cur) => [...cur, ...Array.from(e.target.files ?? [])])
                e.target.value = ''
              }}
            />
            <div className="flex min-w-0 flex-1 items-end rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-1 shadow-[var(--shadow-sm)]">
              {!channel.is_direct && (
                <button type="button" onClick={insertAt} disabled={send.isPending} aria-label="Mention a teammate" title="Mention a teammate" className="flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-hover)] disabled:opacity-40">
                  <AtSign size={19} />
                </button>
              )}
              <Textarea
                ref={areaRef}
                value={text}
                onChange={(e) => onTextChange(e.target.value, e.target.selectionStart)}
                placeholder="Message"
                aria-label="Message"
                rows={1}
                className="max-h-32 min-h-11 min-w-0 flex-1 resize-none border-0 bg-transparent px-2 py-2.5 shadow-none focus:ring-0 [field-sizing:content]"
              />
              <button type="button" onClick={() => fileRef.current?.click()} disabled={send.isPending} aria-label="Attach a file" title="Attach a file" className="flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-hover)] disabled:opacity-40">
                <Paperclip size={19} />
              </button>
              {canAddTask && (
                <button type="button" onClick={() => setAssigning({ title: '' })} disabled={send.isPending} aria-label="Assign a task" title="Assign a task" className="flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-hover)] disabled:opacity-40">
                  <ListChecks size={19} />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={submit}
              disabled={(!text.trim() && files.length === 0) || send.isPending}
              aria-label="Send"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-[var(--shadow-sm)] disabled:opacity-50"
            >
              <Send size={18} />
            </button>
          </div>
        </div>
      ) : (
        <p className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] p-3 text-center text-[12.5px] text-[var(--text-muted)]">
          {channel.is_archived ? 'This channel is archived.' : "You're not a member of this channel."}
        </p>
      )}
      {settingsOpen && me && <ChannelDialog key={channel.id} channel={channel} meId={me.id} onClose={() => setSettingsOpen(false)} />}
      {me && channelId && <AssignTaskDialog open={assigning !== null} onClose={() => setAssigning(null)} channelId={channelId} meId={me.id} initialTitle={assigning?.title} />}
    </div>
  )
}
