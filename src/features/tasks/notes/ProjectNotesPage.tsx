import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, ClipboardCopy, Copy, FolderKanban, NotebookPen, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import * as api from '@/api/taskNotesApi'
import { useTaskTypes } from '@/api/queries'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { RichTextView } from '@/components/ui/RichTextEditor'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { copyText } from '@/lib/share'
import { useAuthStore, useCan, useIsAdminOrManager } from '@/store/useAuthStore'
import { NoteEditorDialog } from './NoteEditorDialog'
import { noteSnippet, noteToHtml, noteToPlainText, noteToWhatsAppText } from './noteText'

const WHATSAPP_MAX = 4096

const byline = (n: api.ProjectNote) =>
  `${n.created_by_name ?? 'Someone'} · ${formatDateTime(n.created_at)}${n.updated_by && n.updated_at !== n.created_at ? ` · edited by ${n.updated_by_name ?? 'someone'} ${formatDateTime(n.updated_at)}` : ''}`

/** The notes of one project: read, write, copy and send on WhatsApp, as far as the role allows. */
export function ProjectNotesPage() {
  const { projectId = '' } = useParams()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const { data: types = [] } = useTaskTypes()
  const projectName = types.find((t) => t.id === projectId)?.name

  const canAdd = useCan('task_notes', 'add')
  const canEdit = useCan('task_notes', 'edit')
  const roleCanDelete = useCan('task_notes', 'delete')
  const isManager = useIsAdminOrManager()
  const canDelete = isManager || roleCanDelete

  const key = ['task-notes', businessId, projectId]
  const query = useQuery({ queryKey: key, queryFn: () => api.fetchProjectNotes(projectId) })
  const notes = useMemo(() => query.data ?? [], [query.data])
  const [search, setSearch] = useState('')
  /** 'new' = writing one; a note = editing it; null = closed. */
  const [editing, setEditing] = useState<api.ProjectNote | 'new' | null>(null)
  const [viewingId, setViewingId] = useState<string | null>(null)
  const viewing = notes.find((n) => n.id === viewingId) ?? null

  const term = search.trim().toLowerCase()
  const visible = useMemo(() => (term ? notes.filter((n) => `${n.title} ${noteToPlainText(n.body)}`.toLowerCase().includes(term)) : notes), [notes, term])

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <PageHeader title="Project notes" />
      <div className="mx-auto w-full max-w-3xl space-y-3 px-3 pb-10 pt-3 sm:px-4">
        <section className="flex items-center gap-3 rounded-3xl bg-[var(--accent-bg)] p-3.5 ring-1 ring-[var(--accent-border)]">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface)] text-[var(--accent-strong)]">
            <FolderKanban size={20} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="break-words text-[16px] font-bold leading-snug text-[var(--text-h)]">{projectName ?? 'Project'}</p>
            <p className="text-[12.5px] text-[var(--text-muted)]">{query.isLoading ? 'Loading…' : `${notes.length} note${notes.length === 1 ? '' : 's'}`}</p>
          </div>
          {canAdd && (
            <button type="button" onClick={() => setEditing('new')} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 text-[13px] font-semibold text-white shadow-sm">
              <Plus size={16} aria-hidden /> New note
            </button>
          )}
        </section>
        {notes.length > 0 && (
          <div className="relative">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notes…" aria-label="Search notes" className="h-11 rounded-full pl-10" />
          </div>
        )}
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
          <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-[var(--border)] px-4 py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--surface-hover)] text-[var(--text-muted)]">
              <NotebookPen size={24} aria-hidden />
            </span>
            <p className="text-[14px] font-semibold text-[var(--text-h)]">{term ? 'No notes match your search.' : 'No notes in this project yet.'}</p>
            {!term && canAdd && <p className="text-[12.5px] text-[var(--text-muted)]">Tap “New note” to write the first one.</p>}
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {visible.map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => setViewingId(n.id)} className="flex h-full w-full flex-col rounded-3xl bg-[var(--surface)] p-4 text-left shadow-sm ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)]">
                  <span className="flex w-full items-start gap-2">
                    <span className="min-w-0 flex-1 break-words text-[15.5px] font-bold leading-snug text-[var(--text-h)]">{n.title || 'Untitled note'}</span>
                    <ChevronRight size={17} aria-hidden className="mt-0.5 shrink-0 text-[var(--text-muted)]" />
                  </span>
                  <span className="mt-1.5 line-clamp-3 break-words text-[13.5px] leading-relaxed text-[var(--text)]">{noteSnippet(n.body) || 'No text'}</span>
                  <span className="mt-3 flex w-full items-center gap-2 border-t border-[var(--border)] pt-2.5">
                    <Avatar name={n.created_by_name ?? 'Someone'} size={28} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold text-[var(--text-h)]">{n.created_by_name ?? 'Someone'}</span>
                      <span className="block text-[11.5px] text-[var(--text-muted)]">
                        {formatDateTime(n.created_at)}
                        {n.updated_by && n.updated_at !== n.created_at ? ` · edited by ${n.updated_by_name ?? 'someone'} ${formatDateTime(n.updated_at)}` : ''}
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {viewing && editing === null && (
        <NoteDialog note={viewing} queryKey={key} projectId={projectId} canAdd={canAdd} canEdit={canEdit} canDelete={canDelete} onEdit={() => setEditing(viewing)} onClose={() => setViewingId(null)} />
      )}
      {editing !== null && (
        <NoteEditorDialog key={editing === 'new' ? 'new' : editing.id} note={editing === 'new' ? null : editing} projectId={projectId} queryKey={key} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}

interface NoteDialogProps {
  note: api.ProjectNote
  queryKey: unknown[]
  projectId: string
  canAdd: boolean
  canEdit: boolean
  canDelete: boolean
  onEdit: () => void
  onClose: () => void
}

/** One note in full, with what can be done to it. */
function NoteDialog({ note, queryKey, projectId, canAdd, canEdit, canDelete, onEdit, onClose }: NoteDialogProps) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  const [deleting, setDeleting] = useState(false)
  const refresh = () => queryClient.invalidateQueries({ queryKey })
  const onError = (e: unknown) => show({ title: errorText(e), tone: 'error' })

  const duplicate = useMutation({
    mutationFn: () => api.createProjectNote(projectId, { title: note.title ? `Copy of ${note.title}`.slice(0, 200) : '', body: note.body }),
    onSuccess: () => {
      show({ title: 'Note duplicated', tone: 'success' })
      onClose()
      return refresh()
    },
    onError,
  })
  const remove = useMutation({
    mutationFn: () => api.deleteProjectNote(note.id),
    onSuccess: () => {
      show({ title: 'Note deleted', tone: 'success' })
      onClose()
      return refresh()
    },
    onError: (e) => {
      setDeleting(false)
      onError(e)
    },
  })

  async function copy() {
    const text = [note.title.trim(), noteToPlainText(note.body)].filter(Boolean).join('\n\n')
    show((await copyText(text)) ? { title: 'Note copied', tone: 'success' } : { title: 'Could not copy the note', tone: 'error' })
  }

  const whatsAppText = noteToWhatsAppText(note.title, note.body)
  const html = noteToHtml(note.body)

  return (
    <Dialog open onClose={onClose}>
      <Dialog.Header className="gap-2">
        <Dialog.Title className="min-w-0 break-words">{note.title || 'Untitled note'}</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <Dialog.Body className="space-y-3">
        <p className="text-[12px] text-[var(--text-muted)]">{byline(note)}</p>
        {html ? <RichTextView html={html} /> : <p className="text-[13px] text-[var(--text-muted)]">This note has no text.</p>}
      </Dialog.Body>
      <Dialog.Footer className="flex-wrap justify-start">
        {whatsAppText.length <= WHATSAPP_MAX ? (
          // With no number, WhatsApp asks who to send it to.
          <a href={`https://wa.me/?text=${encodeURIComponent(whatsAppText)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full bg-[#25D366] px-4 text-[13.5px] font-semibold text-white">
            <WhatsAppIcon size={16} /> WhatsApp
          </a>
        ) : (
          <p className="w-full text-[12px] text-[var(--text-muted)]">Too long to send on WhatsApp in one message. Copy it instead.</p>
        )}
        <Button variant="secondary" className="h-11 gap-1.5" onClick={() => void copy()}>
          <ClipboardCopy size={15} /> Copy
        </Button>
        {canEdit && (
          <Button variant="secondary" className="h-11 gap-1.5" onClick={onEdit}>
            <Pencil size={15} /> Edit
          </Button>
        )}
        {canAdd && (
          <Button variant="ghost" className="h-11 gap-1.5" onClick={() => duplicate.mutate()} disabled={duplicate.isPending}>
            <Copy size={15} /> Duplicate
          </Button>
        )}
        {canDelete && (
          <Button variant="ghost" className="h-11 gap-1.5 text-[var(--error)]" onClick={() => setDeleting(true)}>
            <Trash2 size={15} /> Delete
          </Button>
        )}
      </Dialog.Footer>
      {deleting && (
        <ConfirmDialog title="Delete this note?" confirmLabel="Delete note" busy={remove.isPending} onConfirm={() => remove.mutate()} onClose={() => setDeleting(false)}>
          <p>“{note.title || 'Untitled note'}” will be removed for everyone in this project. This can't be undone.</p>
        </ConfirmDialog>
      )}
    </Dialog>
  )
}
