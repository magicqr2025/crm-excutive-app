import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, FileText, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import { botLabel, fetchBots } from '@/api/botsApi'
import { deleteTemplate, fetchTemplates, syncTemplates, type MessageTemplate, type TemplateStatus } from '@/api/templatesApi'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { formatDate } from '@/lib/dateFormat'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/useAuthStore'
import { TemplatePreview } from './TemplatePreview'

const STATUS: Record<TemplateStatus, { label: string; tone: 'success' | 'warning' | 'error' }> = {
  APPROVED: { label: 'Approved', tone: 'success' },
  PENDING: { label: 'Pending', tone: 'warning' },
  REJECTED: { label: 'Rejected', tone: 'error' },
}

const title = (value: string) => value.charAt(0) + value.slice(1).toLowerCase()

const rejectionText = (t: MessageTemplate) => t.rejectionReason || 'No reason is saved yet. Tap Sync to fetch it.'

/** Admin: the WhatsApp message templates, their approval status, and syncing them from WhatsApp. */
export function TemplatesPage() {
  const navigate = useNavigate()
  const { show } = useToast()
  const queryClient = useQueryClient()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const query = useQuery({ queryKey: ['templates', businessId], queryFn: fetchTemplates })
  const bots = useQuery({ queryKey: ['bots', businessId], queryFn: fetchBots })
  const connected = (bots.data ?? []).filter((b) => b.meta)
  const [botId, setBotId] = useState('')
  const bot = connected.find((b) => b.id === botId) ?? connected[0]

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<TemplateStatus | ''>('')
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<MessageTemplate | null>(null)

  // The chat's template picker reads the same templates.
  const refresh = () => Promise.all(['templates', 'inbox-templates'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
  const sync = useMutation({
    mutationFn: (id: string) => syncTemplates(id),
    onSuccess: (synced) => show({ title: `Synced ${synced.length} template${synced.length === 1 ? '' : 's'} from WhatsApp`, tone: 'success' }),
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: (id: string) => deleteTemplate(id),
    onSuccess: () => {
      show({ title: 'Template deleted', tone: 'success' })
      setViewingId(null)
    },
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
    onSettled: () => {
      setDeleting(null)
      return refresh()
    },
  })

  const templates = query.data ?? []
  const term = search.trim().toLowerCase()
  const matching = templates.filter((t) => !term || t.name.toLowerCase().includes(term) || t.templateId.includes(term))
  const visible = matching.filter((t) => !status || t.status === status)
  const viewing = templates.find((t) => t.id === viewingId) ?? null

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <PageHeader title="Templates" />
      <div className="mx-auto w-full max-w-4xl space-y-3 px-3 pb-10 pt-3 md:px-6">
        <div className="relative">
          <Search size={17} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or ID…" aria-label="Search templates" className="h-11 rounded-full pl-10" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" className="h-11 justify-center gap-2 rounded-full" onClick={() => bot && sync.mutate(bot.id)} disabled={!bot || sync.isPending}>
            <RefreshCw size={16} className={sync.isPending ? 'animate-spin motion-reduce:animate-none' : ''} /> {sync.isPending ? 'Syncing…' : 'Sync'}
          </Button>
          <Button className="h-11 justify-center gap-2 rounded-full" onClick={() => navigate('/admin/templates/new')} disabled={!bot}>
            <Plus size={17} /> New template
          </Button>
        </div>
        {bots.data && !bot && (
          <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
            No WhatsApp number is connected, so templates can't be synced. Connect one in the admin web app: Control Panel → Integrations → WhatsApp.
          </p>
        )}
        {connected.length > 1 && (
          <ChoiceField label="Sync from" value={bot?.id ?? ''} onChange={setBotId} options={connected.map((b) => ({ value: b.id, label: botLabel(b) }))} />
        )}
        <div className="grid grid-cols-4 border-b border-[var(--border)]" role="group" aria-label="Filter by status">
          {(['', 'APPROVED', 'PENDING', 'REJECTED'] as const).map((value) => (
            <button
              key={value || 'all'}
              type="button"
              aria-pressed={status === value}
              onClick={() => setStatus(value)}
              className={cn('-mb-px flex min-h-13 min-w-0 flex-col items-center justify-center border-b-[3px] py-1.5', status === value ? 'border-[var(--accent)] text-[var(--accent-strong)]' : 'border-transparent text-[var(--text-muted)]')}
            >
              <span className="text-[17px] font-bold leading-tight">{value ? matching.filter((t) => t.status === value).length : matching.length}</span>
              <span className="truncate text-[12px] font-semibold">{value ? STATUS[value].label : 'All'}</span>
            </button>
          ))}
        </div>
        {status === 'PENDING' && <p className="text-[12px] text-[var(--text-muted)]">Pending also includes templates WhatsApp has paused or disabled.</p>}

        {query.isLoading ? (
          <PageLoader />
        ) : query.isError && !query.data ? (
          <div className="space-y-3 py-10 text-center">
            <p role="alert" className="text-[13px] text-[var(--error)]">
              {errorText(query.error)}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center text-[13px] text-[var(--text-muted)]">
            <FileText size={24} aria-hidden />
            {templates.length === 0 ? 'No templates yet. Tap Sync to get them from WhatsApp.' : 'No templates match.'}
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {visible.map((t) => (
              <li key={t.id} className="min-w-0">
                <button type="button" onClick={() => setViewingId(t.id)} className="flex h-full w-full flex-col gap-1.5 rounded-2xl bg-[var(--surface)] p-3.5 text-left ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)]">
                  <span className="flex w-full items-start justify-between gap-2">
                    <span className="min-w-0 break-all text-[14.5px] font-semibold text-[var(--text-h)]">{t.name}</span>
                    <Badge tone={STATUS[t.status].tone}>{STATUS[t.status].label}</Badge>
                  </span>
                  <span className="line-clamp-2 break-words text-[13px] text-[var(--text-muted)]">{t.body || 'No text'}</span>
                  {t.status === 'REJECTED' && <span className="line-clamp-2 break-words text-[12px] text-[var(--error)]">{rejectionText(t)}</span>}
                  <span className="mt-auto flex w-full items-center gap-2 pt-1 text-[11.5px] text-[var(--text-muted)]">
                    <span className="min-w-0 flex-1 truncate">
                      {title(t.category)} · {title(t.type.toUpperCase())}
                      {!t.metaManaged && ' · CRM only'} · {formatDate(t.updatedAt)}
                    </span>
                    <ChevronRight size={16} aria-hidden className="shrink-0" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="px-1 text-center text-[12px] text-[var(--text-muted)]">A template on WhatsApp can't be edited. To change one, create a new template.</p>
      </div>

      {viewing && (
        <Dialog open onClose={() => setViewingId(null)}>
          <Dialog.Header className="gap-2">
            <Dialog.Title className="min-w-0 break-all">{viewing.name}</Dialog.Title>
            <Dialog.CloseButton onClose={() => setViewingId(null)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-3">
            <p className="flex flex-wrap items-center gap-2 text-[12.5px] text-[var(--text-muted)]">
              <Badge tone={STATUS[viewing.status].tone}>{STATUS[viewing.status].label}</Badge>
              {title(viewing.category)}
              <span className="break-all font-mono">ID {viewing.templateId}</span>
            </p>
            {viewing.status === 'REJECTED' && (
              <div className="rounded-lg bg-[var(--error-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
                <p className="font-semibold">Why WhatsApp rejected it</p>
                <p className="break-words">{rejectionText(viewing)}</p>
                <p className="mt-1 text-[var(--text-muted)]">A rejected template can't be changed. Create a new one with the fix, under a different name.</p>
              </div>
            )}
            <TemplatePreview template={viewing} />
          </Dialog.Body>
          <Dialog.Footer>
            <Button variant="secondary" className="mr-auto gap-1.5 text-[var(--error)]" onClick={() => setDeleting(viewing)}>
              <Trash2 size={15} /> Delete
            </Button>
            <Button onClick={() => setViewingId(null)}>Close</Button>
          </Dialog.Footer>
        </Dialog>
      )}

      {deleting && (
        <ConfirmDialog title="Delete this template?" confirmLabel="Delete template" busy={remove.isPending} onConfirm={() => remove.mutate(deleting.id)} onClose={() => setDeleting(null)}>
          {deleting.metaManaged ? (
            <>
              <p>
                <span className="break-all font-semibold">{deleting.name}</span> will be <span className="font-semibold">deleted from WhatsApp too</span>. This can't be undone, and you can't use this name again for 30 days.
              </p>
              <p className="mt-2">Campaigns, bots and sequences that send it will stop being able to.</p>
            </>
          ) : (
            <p>
              <span className="break-all font-semibold">{deleting.name}</span> is saved only in the CRM and will be deleted. This can't be undone.
            </p>
          )}
        </ConfirmDialog>
      )}
    </div>
  )
}
