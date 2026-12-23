import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/useToast'
import { useTrashContacts } from './useContactTrash'

interface DeleteContactsDialogProps {
  /** Give the lead ids a list knows, or the contact ids a contact page knows. */
  leadIds?: string[]
  contactIds?: string[]
  /** The contact's name when only one is being deleted. */
  name?: string
  onClose: () => void
  /** Called after they were moved to Trash (clear the selection, leave the page). */
  onDone: () => void
}

/** The confirmation before contacts go to Trash. Admins only (the server refuses everyone else too). */
export function DeleteContactsDialog({ leadIds, contactIds, name, onClose, onDone }: DeleteContactsDialogProps) {
  const toast = useToast()
  const trash = useTrashContacts()
  const count = (leadIds ?? contactIds ?? []).length
  const subject = count === 1 && name ? name : `${count} contact${count === 1 ? '' : 's'}`
  const close = () => !trash.isPending && onClose()

  function confirm() {
    if (trash.isPending) return
    trash.mutate(
      { leadIds, contactIds },
      {
        onSuccess: ({ trashed }) => {
          toast.show({ title: `${trashed} contact${trashed === 1 ? '' : 's'} moved to Trash`, tone: 'success' })
          onDone()
          onClose()
        },
        onError: (err) => toast.show({ title: err instanceof Error ? err.message : 'Could not delete the contacts', tone: 'error' }),
      },
    )
  }

  return (
    <Dialog open onClose={close} variant="sheet" className="sm:max-w-md">
      <Dialog.Header>
        <Dialog.Title>Delete {count === 1 ? 'contact' : 'contacts'}?</Dialog.Title>
        <Dialog.CloseButton onClose={close} />
      </Dialog.Header>
      <Dialog.Body className="space-y-3">
        <p className="text-[13.5px] text-[var(--text)]">
          Are you sure you want to move <span className="font-semibold text-[var(--text-h)]">{subject}</span> to Trash?
        </p>
        <p className="text-[12.5px] text-[var(--error)]">To delete permanently, go to Trash and delete from there.</p>
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="secondary" onClick={close} disabled={trash.isPending}>
          Cancel
        </Button>
        <Button variant="danger" onClick={confirm} disabled={trash.isPending}>
          <Trash2 size={14} /> {trash.isPending ? 'Deleting…' : 'Move to Trash'}
        </Button>
      </Dialog.Footer>
    </Dialog>
  )
}
