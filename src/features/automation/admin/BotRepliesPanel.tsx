import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Copy, Eye, History, MessageSquareReply, MoreVertical, Search, Trash2 } from 'lucide-react'
import { deleteBotReply, duplicateBotReply, type BotReply } from '@/api/botsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { formatDate } from '@/lib/dateFormat'
import { useBotReplies } from './useBotReplies'

const MAX_CHIPS = 3

const matchText = (reply: BotReply) => (reply.config?.matchType === 'string' ? 'Contains the keyword' : 'Exact match')

function Keywords({ words, max }: { words: string[]; max?: number }) {
  if (words.length === 0) return <span className="text-[12.5px] text-[var(--text-muted)]">No keywords</span>
  const shown = max ? words.slice(0, max) : words
  return (
    <span className="flex flex-wrap items-center gap-1">
      {shown.map((k, i) => (
        <Badge key={`${k}-${i}`} tone="accent">
          {k}
        </Badge>
      ))}
      {words.length > shown.length && <span className="text-[11.5px] text-[var(--text-muted)]">+{words.length - shown.length} more</span>}
    </span>
  )
}

/** The keyword automations on a number: look, copy, delete. Their flows are drawn in the admin web app. */
export function BotRepliesPanel({ botId, onViewRuns }: { botId: string; onViewRuns: (id: string) => void }) {
  const { show } = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const query = useBotReplies(botId)
  const [search, setSearch] = useState('')
  const [copying, setCopying] = useState<BotReply | null>(null)
  const [deleting, setDeleting] = useState<BotReply | null>(null)
  const [menuFor, setMenuFor] = useState<BotReply | null>(null)

  const done = () => queryClient.invalidateQueries({ queryKey: ['bot-replies'] })
  const onError = (e: unknown) => show({ title: errorText(e), tone: 'error' })
  const duplicate = useMutation({
    mutationFn: (id: string) => duplicateBotReply(id),
    onSuccess: () => show({ title: 'Bot reply duplicated. The copy is live.', tone: 'success' }),
    onError,
    onSettled: () => {
      setCopying(null)
      return done()
    },
  })
  const remove = useMutation({
    mutationFn: (id: string) => deleteBotReply(id),
    onSuccess: () => show({ title: 'Bot reply deleted', tone: 'success' }),
    onError,
    onSettled: () => {
      setDeleting(null)
      return done()
    },
  })

  const replies = query.data ?? []
  const term = search.trim().toLowerCase()
  const visible = replies.filter((r) => !term || r.referenceName.toLowerCase().includes(term) || r.keywords.some((k) => k.toLowerCase().includes(term)))

  if (query.isLoading) return <PageLoader />
  if (query.isError && !query.data) {
    return (
      <div className="space-y-3 py-10 text-center">
        <p role="alert" className="text-[13px] text-[var(--error)]">
          {errorText(query.error)}
        </p>
        <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {replies.length > 3 && (
        <div className="relative">
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or keyword…" aria-label="Search bot replies" className="h-11 rounded-full pl-10" />
        </div>
      )}
      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-center text-[13px] text-[var(--text-muted)]">
          <MessageSquareReply size={24} aria-hidden />
          {term ? 'No bot reply matches your search.' : 'No bot replies on this number yet.'}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {visible.map((reply) => (
            <li key={reply.id} className="flex min-w-0 flex-col gap-2.5 rounded-2xl bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)]">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-strong)]">
                  <MessageSquareReply size={18} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14.5px] font-semibold text-[var(--text-h)]">{reply.referenceName}</p>
                  <p className="truncate text-[11.5px] text-[var(--text-muted)]">
                    {reply.folder} · updated {formatDate(reply.updatedAt)}
                  </p>
                </div>
                <button type="button" onClick={() => setMenuFor(reply)} aria-label={`More actions for ${reply.referenceName}`} className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-h)] hover:bg-[var(--surface-hover)]">
                  <MoreVertical size={17} />
                </button>
              </div>
              <div className="rounded-xl bg-[var(--surface-hover)] px-2.5 py-2">
                <p className="mb-1 text-[11px] text-[var(--text-muted)]">{matchText(reply)}</p>
                <Keywords words={reply.keywords} max={MAX_CHIPS} />
              </div>
              <div className="mt-auto grid grid-cols-2 gap-2">
                <button type="button" onClick={() => navigate(`/admin/bots/replies/${reply.id}`)} className="flex h-9 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-bg)] text-[13px] font-semibold text-[var(--accent-strong)]">
                  <Eye size={15} /> View
                </button>
                <button type="button" onClick={() => onViewRuns(reply.id)} className="flex h-9 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-bg)] text-[13px] font-semibold text-[var(--accent-strong)]">
                  <History size={15} /> Runs
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-center text-[11.5px] text-[var(--text-muted)]">To create a bot or change what it does, use the admin web app.</p>

      {menuFor && (
        <Dialog open onClose={() => setMenuFor(null)} variant="sheet">
          <Dialog.Header className="gap-2">
            <Dialog.Title className="min-w-0 break-words">{menuFor.referenceName}</Dialog.Title>
            <Dialog.CloseButton onClose={() => setMenuFor(null)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-2">
            <Button
              variant="secondary"
              className="h-12 w-full justify-center gap-2 rounded-full"
              onClick={() => {
                setCopying(menuFor)
                setMenuFor(null)
              }}
            >
              <Copy size={16} /> Copy
            </Button>
            <Button
              variant="secondary"
              className="h-12 w-full justify-center gap-2 rounded-full text-[var(--error)]"
              onClick={() => {
                setDeleting(menuFor)
                setMenuFor(null)
              }}
            >
              <Trash2 size={16} /> Delete
            </Button>
          </Dialog.Body>
        </Dialog>
      )}
      {copying && (
        <ConfirmDialog title="Duplicate this bot reply?" confirmLabel="Duplicate" busy={duplicate.isPending} onConfirm={() => duplicate.mutate(copying.id)} onClose={() => setCopying(null)}>
          <p>
            The copy of “{copying.referenceName}” has the <span className="font-semibold">same keywords and is live immediately</span>. This can affect what customers receive. Change its keywords in the admin web app, or delete it.
          </p>
        </ConfirmDialog>
      )}
      {deleting && (
        <ConfirmDialog title="Delete this bot reply?" confirmLabel="Delete" busy={remove.isPending} onConfirm={() => remove.mutate(deleting.id)} onClose={() => setDeleting(null)}>
          <p>“{deleting.referenceName}” will stop answering customers. This can't be undone.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
