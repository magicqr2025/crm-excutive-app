import { useState } from 'react'
import { CalendarClock, Check, Eye, MoreVertical, Play } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/useToast'
import { useSetTaskStatus } from '@/api/queries'
import type { CrmTask, StaffMember, TaskStatus } from '@/api/crmApi'
import { RaisedBadge, RaisePriorityButton } from '@/components/shared/RaisePriority'
import { SubtaskProgressLine } from './TaskSubtasks'
import { TASK_PRIORITY_OPTIONS, TASK_STATUS_LABEL, TASK_STATUS_TONE, formatDeadline, getTaskPermissions, isOpenTask, isTaskOverdue, staffLabel, taskTypeLabel } from './taskUi'

interface TaskCardProps {
  task: CrmTask
  staff: StaffMember[]
  userId: string
  isAdmin: boolean
  onOpen: (task: CrmTask) => void
}

// A task in the list: what, for whom, by when and who has it. The rest and the next step are behind ⋮.
// Tapping the card opens its own page.
export function TaskCard({ task, staff, userId, isAdmin, onOpen }: TaskCardProps) {
  const setStatus = useSetTaskStatus()
  const { show } = useToast()
  const can = getTaskPermissions(task, userId, isAdmin)
  const overdue = isTaskOverdue(task)
  const [open, setOpen] = useState(false)
  const assignee = staffLabel(staff, task.assign_to_staff_id)
  const project = taskTypeLabel(task.task_type)
  const priority = TASK_PRIORITY_OPTIONS.find((o) => o.value === task.priority)?.label

  function move(status: TaskStatus, success: string) {
    setStatus.mutate(
      { id: task.id, status },
      {
        onSuccess: () => show({ title: success, tone: 'success' }),
        onError: (err) => show({ title: err instanceof Error ? err.message : 'Could not update the task', tone: 'error' }),
      },
    )
  }

  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
  const action = 'h-10 flex-1 justify-center rounded-full'

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(task)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen(task)
      }}
      className={`h-full cursor-pointer space-y-2 rounded-2xl bg-[var(--surface)] py-3 pl-3.5 pr-2 ring-1 ${overdue || task.raised ? 'ring-[var(--error)]' : 'ring-[var(--border)]'}`}
    >
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 break-words text-[15px] font-semibold leading-snug text-[var(--text-h)]">{task.title}</p>
          <p className="truncate text-[12.5px] text-[var(--text-muted)]">{task.contact_name || project}</p>
        </div>
        <button
          type="button"
          onClick={(e) => {
            stop(e)
            setOpen((v) => !v)
          }}
          onKeyDown={stop}
          aria-expanded={open}
          aria-label={`More about ${task.title}`}
          className="-mt-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-h)]"
        >
          <MoreVertical size={18} />
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 pr-1.5">
        <p className={`flex min-w-0 items-center gap-1.5 text-[12.5px] font-medium ${overdue ? 'text-[var(--error)]' : 'text-[var(--text-h)]'}`}>
          {task.deadline && (
            <>
              <CalendarClock size={14} className="shrink-0" aria-hidden />
              <span className="truncate">{formatDeadline(task.deadline)}</span>
            </>
          )}
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          <RaisedBadge raised={task.raised} />
          {overdue ? <Badge tone="error">Overdue</Badge> : <Badge tone={TASK_STATUS_TONE[task.status]}>{TASK_STATUS_LABEL[task.status]}</Badge>}
          <span title={`Assigned to ${assignee}`} aria-label={`Assigned to ${assignee}`}>
            <Avatar name={assignee} size={24} />
          </span>
        </div>
      </div>

      <SubtaskProgressLine task={task} className="pr-1.5" />

      {open && (
        // Dialogs and buttons here must not also open the card.
        <div className="space-y-2.5 border-t border-[var(--border)] pr-1.5 pt-2.5" onClick={stop} onKeyDown={stop}>
          <dl className="space-y-1 text-[12.5px]">
            {[
              ['Project', project],
              ['Status', TASK_STATUS_LABEL[task.status]],
              ['Assigned to', assignee],
              ['Created by', staffLabel(staff, task.created_by)],
              ['Priority', priority ?? '—'],
              ...(task.meeting_id ? [['Source', 'From a meeting']] : []),
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-[var(--text-muted)]">{label}</dt>
                <dd className="min-w-0 break-words text-right font-semibold text-[var(--text-h)]">{value}</dd>
              </div>
            ))}
          </dl>
          {(can.start || can.review || can.complete) && (
            <div className="flex gap-2">
              {can.start && (
                <Button size="sm" variant="outline" className={action} disabled={setStatus.isPending} onClick={() => move('ongoing', 'Task started')}>
                  <Play size={13} /> Start
                </Button>
              )}
              {can.review && (
                <Button size="sm" variant="outline" className={action} disabled={setStatus.isPending} onClick={() => move('in_review', 'Sent for review')}>
                  <Eye size={13} /> Review
                </Button>
              )}
              {can.complete && (
                <Button size="sm" className={action} disabled={setStatus.isPending} onClick={() => move('completed', 'Task completed')}>
                  <Check size={13} /> {task.status === 'in_review' ? 'Approve' : 'Complete'}
                </Button>
              )}
            </div>
          )}
          {isOpenTask(task) && (
            <div className="empty:hidden">
              <RaisePriorityButton
                labelled
                entityType="task"
                entityId={task.id}
                itemTitle={task.title}
                assigneeId={task.assign_to_staff_id}
                assigneeName={assignee}
                createdBy={task.created_by}
                raised={task.raised}
                overdue={overdue}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
