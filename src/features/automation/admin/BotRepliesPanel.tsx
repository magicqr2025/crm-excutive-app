import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Copy, Eye, History, MessageSquareReply, Trash2 } from 'lucide-react'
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
import { blockLabel } from './blockLabels'
import { useBotReplies } from './useBotReplies'

const MAX_CHIPS = 4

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
  const queryClient = useQueryClient()
  const query = useBotReplies(botId)
  const [search, setSearch] = useState('')
  const [viewing, setViewing] = useState<BotReply | null>(null)
  const [copying, setCopying] = useState<BotReply | null>(null)
  const [deleting, setDeleting] = useState<BotReply | null>(null)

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
      <p className="text-[12.5px] text-[var(--text-muted)]">To create a bot or change what it does, use the admin web app.</p>
      {replies.length > 3 && <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or keyword…" aria-label="Search bot replies" className="h-11" />}
      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-center text-[13px] text-[var(--text-muted)]">
          <MessageSquareReply size={24} aria-hidden />
          {term ? 'No bot reply matches your search.' : 'No bot replies on this number yet.'}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visible.map((reply) => (
            <li key={reply.id} className="flex min-w-0 flex-col gap-2 rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
              <p className="break-words text-[14.5px] font-semibold text-[var(--text-h)]">{reply.referenceName}</p>
              <Keywords words={reply.keywords} max={MAX_CHIPS} />
              <p className="text-[12px] text-[var(--text-muted)]">
                {matchText(reply)} · {reply.folder} · updated {formatDate(reply.updatedAt)}
              </p>
              <div className="mt-auto grid grid-cols-4 gap-1.5 pt-1">
                {[
                  { label: 'View', icon: Eye, run: () => setViewing(reply), tone: '' },
                  { label: 'Runs', icon: History, run: () => onViewRuns(reply.id), tone: '' },
                  { label: 'Copy', icon: Copy, run: () => setCopying(reply), tone: '' },
                  { label: 'Delete', icon: Trash2, run: () => setDeleting(reply), tone: 'text-[var(--error)]' },
                ].map((action) => (
                  <Button key={action.label} variant="secondary" className={`h-12 flex-col justify-center gap-0.5 px-1 text-[11.5px] ${action.tone}`} onClick={action.run}>
                    <action.icon size={15} /> {action.label}
                  </Button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      {viewing && <ReplyDialog reply={viewing} onClose={() => setViewing(null)} />}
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

function ReplyDialog({ reply, onClose }: { reply: BotReply; onClose: () => void }) {
  const steps = (reply.flow?.nodes ?? []).filter((n) => n.type === 'message' && n.data.blockType)
  return (
    <Dialog open onClose={onClose}>
      <Dialog.Header className="gap-2">
        <Dialog.Title className="min-w-0 break-words">{reply.referenceName}</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <Dialog.Body className="space-y-3">
        <Keywords words={reply.keywords} />
        <p className="text-[12.5px] text-[var(--text-muted)]">
          {matchText(reply)} · Folder: {reply.folder} · ID: <span className="font-mono">{reply.uniqueId}</span>
        </p>
        <h3 className="text-[13px] font-semibold text-[var(--text-h)]">Steps ({steps.length})</h3>
        {steps.length === 0 ? (
          <p className="text-[13px] text-[var(--text-muted)]">No steps in this flow yet.</p>
        ) : (
          <ul className="space-y-2">
            {steps.map((node) => (
              <li key={node.id} className="rounded-xl px-3 py-2 ring-1 ring-[var(--border)]">
                <p className="text-[13px] font-medium text-[var(--text-h)]">{blockLabel(node.data.blockType!)}</p>
                {node.data.text && <p className="mt-0.5 line-clamp-4 whitespace-pre-line break-words text-[12.5px] text-[var(--text-muted)]">{node.data.text}</p>}
              </li>
            ))}
          </ul>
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
