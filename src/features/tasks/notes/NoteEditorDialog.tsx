import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import * as api from '@/api/taskNotesApi'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input } from '@/components/ui/Input'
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
      <Dialog.Header>
        <Dialog.Title>{note ? 'Edit note' : 'New note'}</Dialog.Title>
        <Dialog.CloseButton onClose={close} />
      </Dialog.Header>
      <Dialog.Body className="space-y-4">
        <Field label="Title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="e.g. Kick-off meeting" className="h-11" />
        </Field>
        <div className="space-y-1.5">
          <p className="text-[13px] font-medium text-[var(--text-h)]">Note</p>
          <div className="[&_.rich-text]:min-h-[220px]">
            <RichTextEditor value={body} onChange={setBody} placeholder="Write the note…" />
          </div>
          {tooLong && <p className="text-[12.5px] text-[var(--error)]">This note is too long. Shorten it, or split it into two.</p>}
        </div>
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="secondary" onClick={close} disabled={save.isPending}>
          Cancel
        </Button>
        <Button onClick={() => save.mutate()} disabled={!valid || !dirty || save.isPending}>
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
