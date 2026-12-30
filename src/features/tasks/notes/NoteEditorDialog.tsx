import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Check } from 'lucide-react'
import * as api from '@/api/taskNotesApi'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { RichTextEditor } from '@/components/ui/RichTextEditor'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { noteToHtml } from './noteText'

interface NoteEditorDialogProps {
  /** null = a new note. */
  note: api.ProjectNote | null
  projectId: string
  queryKey: unknown[]
  onClose: () => void
}

/** Write or change a note: a title and a rich-text body. */
export function NoteEditorDialog({ note, projectId, queryKey, onClose }: NoteEditorDialogProps) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  // Notes written before the editor existed are plain text; load them as paragraphs.
  const [startBody] = useState(() => (note ? noteToHtml(note.body) : ''))
  const [title, setTitle] = useState(note?.title ?? '')
  const [body, setBody] = useState(startBody)
  const [discarding, setDiscarding] = useState(false)
  const dirty = title !== (note?.title ?? '') || body !== startBody
  const tooLong = body.length > api.NOTE_BODY_MAX
  const valid = (title.trim() !== '' || body.trim() !== '') && !tooLong

  const save = useMutation({
    mutationFn: () => {
      const input = { title: title.trim(), body }
      return note ? api.updateProjectNote(note.id, input) : api.createProjectNote(projectId, input)
    },
    onSuccess: async () => {
      show({ title: note ? 'Note updated' : 'Note added', tone: 'success' })
      await queryClient.invalidateQueries({ queryKey })
      onClose()
    },
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
  })

  // Typed text is never dropped by a stray tap or the phone's Back button.
  const close = () => {
    if (save.isPending) return
    if (dirty) setDiscarding(true)
    else onClose()
  }

  return (
    <Dialog open onClose={close}>
      <Dialog.Header className="justify-start gap-2.5 px-3 py-3">
        <button type="button" onClick={close} aria-label="Back" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-h)] ring-1 ring-[var(--border)]">
          <ArrowLeft size={18} />
        </button>
        <Dialog.Title className="text-[17px] font-bold">{note ? 'Edit note' : 'New note'}</Dialog.Title>
      </Dialog.Header>
      <Dialog.Body className="flex flex-col gap-3 bg-[var(--bg)] px-3 py-3">
        <label className="block shrink-0 rounded-3xl bg-[var(--surface)] px-4 py-3 ring-1 ring-[var(--border)] focus-within:ring-2 focus-within:ring-[var(--accent)]">
          <span className="block text-[11.5px] font-semibold text-[var(--accent-strong)]">Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="e.g. Kick-off meeting" className="mt-0.5 w-full bg-transparent text-[18px] font-bold text-[var(--text-h)] outline-none placeholder:font-medium placeholder:text-[var(--text-muted)]" />
        </label>
        {/* The shared editor, dressed for a full page: rounded, bigger tools and a tall writing area. */}
        <div className="flex min-h-[320px] flex-1 flex-col [&>div]:flex [&>div]:flex-1 [&>div]:flex-col [&>div]:rounded-3xl [&>div>div:first-child]:justify-between [&>div>div:first-child]:bg-[var(--surface-hover)] [&>div>div:first-child]:px-2 [&>div>div:first-child]:py-1.5 [&>div>div:first-child>button]:h-9 [&>div>div:first-child>button]:w-8 [&>div>div:first-child>button]:rounded-xl [&>div>div:last-child]:flex [&>div>div:last-child]:flex-1 [&>div>div:last-child]:flex-col [&_.rich-text]:flex-1 [&_.rich-text]:px-4 [&_.rich-text]:py-3 [&_.rich-text]:text-[15px]">
          <RichTextEditor value={body} onChange={setBody} placeholder="Write the note…" />
        </div>
        {tooLong && <p className="shrink-0 px-1 text-[12.5px] text-[var(--error)]">This note is too long. Shorten it, or split it into two.</p>}
      </Dialog.Body>
      <Dialog.Footer className="px-3 py-3">
        <Button variant="secondary" className="h-12 flex-1 justify-center rounded-full" onClick={close} disabled={save.isPending}>
          Cancel
        </Button>
        <Button className="h-12 flex-[2] justify-center gap-1.5 rounded-full" onClick={() => save.mutate()} disabled={!valid || !dirty || save.isPending}>
          <Check size={17} aria-hidden />
          {save.isPending ? 'Saving…' : note ? 'Save changes' : 'Add note'}
        </Button>
      </Dialog.Footer>
      {discarding && (
        <ConfirmDialog title="Discard your changes?" confirmLabel="Discard" busy={false} onConfirm={onClose} onClose={() => setDiscarding(false)}>
          <p>What you typed in this note will be lost.</p>
        </ConfirmDialog>
      )}
    </Dialog>
  )
}
