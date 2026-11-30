import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/ui/useToast'
import { deleteTask, type CrmTask } from '@/api/crmApi'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'

/** Admin-only confirmation for permanently deleting a task (the server checks admin too). */
export function DeleteTaskDialog({ task, onClose, onDeleted }: { task: CrmTask; onClose: () => void; onDeleted: () => void }) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => deleteTask(task.id),
    onSuccess: () => {
      show({ title: 'Task deleted', tone: 'success' })
      onDeleted()
      // The task, its discussion and its history are gone: drop them, then refresh the lists and counts.
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] === 'tasks' && q.queryKey[2] === task.id })
      for (const key of ['tasks', 'meetings', 'notifications']) void queryClient.invalidateQueries({ queryKey: [key] })
    },
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
  })

  return (
    <ConfirmDialog title="Delete this task?" confirmLabel="Delete task" busy={remove.isPending} onConfirm={() => remove.mutate()} onClose={onClose}>
      <p>
        <span className="font-semibold break-words">{task.title}</span> will be permanently deleted, along with its discussion. This can't be undone.
      </p>
    </ConfirmDialog>
  )
}
