import { useMutation, useQueryClient } from '@tanstack/react-query'
import { deleteLink } from '@/api/linkEditorApi'
import type { EventType } from '@/api/schedulingApi'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'

export function DeleteLinkDialog({ link, onClose }: { link: EventType; onClose: () => void }) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => deleteLink(link.id),
    onSuccess: () => show({ title: 'Booking link deleted', tone: 'success' }),
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ['scheduling-event-types'] })
      onClose()
    },
  })

  return (
    <ConfirmDialog title="Delete this booking link?" confirmLabel="Delete link" busy={remove.isPending} onConfirm={() => remove.mutate()} onClose={onClose}>
      <p>
        “{link.title}” will be deleted and its address will stop working. A link that already has bookings can't be deleted: switch it off instead.
      </p>
    </ConfirmDialog>
  )
}
