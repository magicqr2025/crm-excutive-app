import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarClock, Check, Copy, Eye, FolderKanban, MoreVertical, Pencil, Play, Trash2, X, XCircle } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { RaisedBadge, RaisePriorityButton } from '@/components/shared/RaisePriority'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { useSetTaskStatus, useStaffList, useTask, useUpdateTask } from '@/api/queries'
import type { CrmTask, StaffMember, TaskStatus } from '@/api/crmApi'
import { useAuthStore, useCan, useIsAdminOrManager } from '@/store/useAuthStore'
import { cn } from '@/lib/utils'
import { ActionButton } from './TaskCardParts'
import { CancelTaskDialog, ReassignMenu } from './TaskDialogs'
import { DeleteTaskDialog } from './DeleteTaskDialog'
import { TaskComments } from './TaskComments'
import { FormattedText } from './FormattedText'
import { TaskLog } from './TaskLog'
import { TaskSubtasks } from './TaskSubtasks'
import { TaskWorkNotes } from './TaskWorkNotes'
import { ImageThumbs, TaskWorkImages } from './taskImages'
import {
  canChangeSubtasks,
  TASK_PRIORITY_OPTIONS,
  TASK_PRIORITY_TONE,
  TASK_STATUS_LABEL,
  TASK_STATUS_TONE,
  formatDeadline,
  getTaskPermissions,
  isTaskCompletedLate,
  isOpenTask,
  isTaskOverdue,
  staffLabel,
  taskTypeLabel,
} from './taskUi'

const STEPS: { status: TaskStatus; label: string }[] = [
  { status: 'created', label: 'Created' },
  { status: 'ongoing', label: 'In progress' },
  { status: 'in_review', label: 'In review' },
  { status: 'completed', label: 'Completed' },
]

// Where the task is on its way to done. A finished task shows every step ticked.
function StatusStepper({ status }: { status: TaskStatus }) {
  const current = Math.max(0, STEPS.findIndex((s) => s.status === status))
  const finished = status === 'completed'
  return (
    <ol className="flex items-center" aria-label="Progress">
      {STEPS.map((step, i) => {
        const done = finished || i < current
        const active = !finished && i === current
        return (
          <li key={step.status} className={cn('flex items-center', i < STEPS.length - 1 && 'flex-1')}>
            <span className="flex flex-col items-center gap-1">
              <span
                className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-semibold transition-shadow', active && 'shadow-[0_0_0_4px_var(--accent-bg)]')}
                style={{
                  borderColor: done || active ? 'var(--accent)' : 'var(--border)',
                  background: done ? 'var(--accent)' : 'var(--surface)',
                  color: done ? 'var(--ink)' : active ? 'var(--accent-strong)' : 'var(--text-muted)',
                }}
              >
                {done ? <Check size={13} /> : i + 1}
              </span>
              <span className={cn('text-[10.5px] leading-none', done || active ? 'font-medium text-[var(--text-h)]' : 'text-[var(--text-muted)]')}>{step.label}</span>
            </span>
            {i < STEPS.length - 1 && <span className="mx-1.5 mb-4 h-1 flex-1 rounded-full" style={{ background: i < current || finished ? 'var(--accent)' : 'var(--border)' }} />}
          </li>
        )
      })}
    </ol>
  )
}

export function TaskDetailPage() {
  const { taskId } = useParams()
  const navigate = useNavigate()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const { data: task, isLoading, error } = useTask(taskId)
  const { data: staff = [] } = useStaffList()

  if (isLoading) return <PageLoader />
  if (!task) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <XCircle size={24} className="text-[var(--text-muted)]" />
        <p className="text-[14px] font-medium text-[var(--text-h)]">Could not open this task</p>
        <p className="text-[13px] text-[var(--text-muted)]">{error instanceof Error ? error.message : 'It may not exist, or you may not have access to it.'}</p>
        <Button size="sm" variant="secondary" onClick={() => navigate('/tasks')}>
          <ArrowLeft size={14} /> Back to tasks
        </Button>
      </div>
    )
  }
  return <TaskView key={task.id} task={task} staff={staff} userId={userId} isAdmin={isAdmin} />
}

function TaskView({ task, staff, userId, isAdmin }: { task: CrmTask; staff: StaffMember[]; userId: string; isAdmin: boolean }) {
  const navigate = useNavigate()
  const { show } = useToast()
  const canAddTask = useCan('tasks', 'add')
  const seesAll = useIsAdminOrManager()
  const setStatus = useSetTaskStatus()
  const updateTask = useUpdateTask()
  const [cancelling, setCancelling] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [tab, setTab] = useState<'chat' | 'subtasks' | 'files' | 'history'>('chat')
  const can = getTaskPermissions(task, userId, isAdmin)
  // Someone looking at their own task doesn't need their own name at the top of it.
  const mine = userId !== '' && task.assign_to_staff_id === userId
  const overdue = isTaskOverdue(task)
  const completedLate = isTaskCompletedLate(task)
  const assigneeName = staffLabel(staff, task.assign_to_staff_id)
  const images = task.image_urls ?? []
  // An admin's task always names the admin, even to the admin who made it.
  const creator = staffLabel(staff, task.created_by)
  const creatorIsAdmin = staff.some((s) => s.user_id === task.created_by && s.is_admin) || (isAdmin && task.created_by === userId)
  const createdBy = creatorIsAdmin ? (creator === '—' ? 'Admin' : `${creator} (Admin)`) : task.created_by === userId ? 'you' : creator

  // Mirrors TaskWorkNotes, which renders nothing when there are no notes and the viewer can't write any.
  const showWorkNotes = !!task.work_notes || ((isAdmin || task.assign_to_staff_id === userId) && task.status !== 'cancelled')
  const writesFiles = (isAdmin || (userId !== '' && (task.created_by === userId || task.assign_to_staff_id === userId))) && task.status !== 'cancelled'
  const hasFiles = showWorkNotes || writesFiles || (task.work_image_urls ?? []).length > 0
  const hasSubtasks = (task.subtasks ?? []).length > 0 || canChangeSubtasks(task, userId, isAdmin)
  const nextSteps = can.start || can.review || can.complete || can.sendBack
  // The same people the raise button shows itself to, so the menu is never opened empty.
  const canRaise = isOpenTask(task) && (seesAll || task.created_by === userId) && task.assign_to_staff_id !== userId
  const hasMenu = (mine && can.reassign) || canRaise || can.moveBackTo.length > 0 || canAddTask || can.cancel || isAdmin
  const none = (text: string) => <p className="rounded-2xl bg-[var(--surface)] px-4 py-8 text-center text-[13px] text-[var(--text-muted)] ring-1 ring-[var(--border)]">{text}</p>

  const changeAssignee = can.reassign ? (
                <ReassignMenu
                  task={task}
                  staff={staff}
                  userId={userId}
                  trigger={({ ref, onClick, open, busy }) => (
                    <button ref={ref} type="button" aria-expanded={open} disabled={busy} onClick={onClick} className="h-9 shrink-0 rounded-full bg-[var(--accent-bg)] px-3.5 text-[13px] font-semibold text-[var(--accent-strong)] disabled:opacity-60">
                      {busy ? 'Assigning…' : 'Change'}
                    </button>
                  )}
                />
              ) : null
  const facts = (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className={cn('flex min-w-0 items-center gap-2 rounded-2xl px-3 py-2', overdue || completedLate ? 'bg-[var(--error-bg)] text-[var(--error)]' : 'bg-[var(--surface-hover)] text-[var(--text-h)]')}>
                <CalendarClock size={18} className="shrink-0" aria-hidden />
                <p className="min-w-0 text-[12.5px] font-semibold leading-snug">
                  <span className="block text-[11px] font-medium opacity-75">Due</span>
                  {task.deadline ? formatDeadline(task.deadline) : 'No deadline'}
                </p>
              </div>
              <div className="flex min-w-0 items-center gap-2 rounded-2xl bg-[var(--surface-hover)] px-3 py-2 text-[var(--text-h)]">
                <FolderKanban size={18} className="shrink-0" aria-hidden />
                <p className="min-w-0 break-words text-[12.5px] font-semibold leading-snug">
                  <span className="block text-[11px] font-medium opacity-75">Project</span>
                  {taskTypeLabel(task.task_type)}
                </p>
              </div>
            </div>
  )

  function move(status: TaskStatus, success: string) {
    setStatus.mutate(
      { id: task.id, status },
      {
        onSuccess: () => show({ title: success, tone: 'success' }),
        onError: (err) => show({ title: err instanceof Error ? err.message : 'Could not update the task', tone: 'error' }),
      },
    )
  }

  const round = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-h)] ring-1 ring-[var(--border)]'

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--bg)]">
      <PageHeader title="Task details" />

      <div className="mx-auto w-full max-w-3xl space-y-3 p-3 sm:p-4">
        {/* Who has it and by when, first. */}
        {!mine && (
        <section className="rounded-3xl bg-[var(--surface)] p-3.5 shadow-sm ring-1 ring-[var(--border)]">
          <div className="flex items-center gap-3">
            <Avatar name={assigneeName} size={44} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[16px] font-bold text-[var(--text-h)]">{assigneeName}</p>
              <p className="text-[12px] text-[var(--text-muted)]">Assigned to</p>
            </div>
              {changeAssignee}
          </div>
          {facts}
        </section>
        )}

        {/* The task itself: title with its description right under it. */}
        <section className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm ring-1 ring-[var(--border)]">
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-[12px] font-medium text-[var(--text-muted)]">
              Task #{task.id}
              {task.contact_name ? ` · ${task.contact_name}` : ''}
            </p>
            {can.edit && (
              <button type="button" onClick={() => navigate(`/tasks/${task.id}/edit`)} aria-label="Edit task" className={round}>
                <Pencil size={15} />
              </button>
            )}
            {hasMenu && (
              <button type="button" onClick={() => setMenuOpen(true)} aria-label="More actions" className={round}>
                <MoreVertical size={17} />
              </button>
            )}
          </div>
          <h2 className="mt-1.5 whitespace-pre-wrap break-words text-[18px] font-bold leading-snug text-[var(--text-h)]">{task.title}</h2>
          {task.remark && (
            <div className="mt-1.5 text-[14px] leading-relaxed text-[var(--text-h)]">
              <FormattedText text={task.remark} />
            </div>
          )}
          {images.length > 0 && (
            <div className="mt-3">
              <ImageThumbs urls={images} />
            </div>
          )}
          {mine && facts}
          <p className="mt-3 border-t border-[var(--border)] pt-2.5 text-[12px] text-[var(--text-muted)]">
            Created by {createdBy} · {formatDeadline(task.created_at)}
            {task.status === 'completed' && task.completed_at && <span className="block text-[var(--success)]">Completed {formatDeadline(task.completed_at)}</span>}
          </p>
        </section>

        {/* Where it stands, and the next step. */}
        <section className="space-y-3 rounded-3xl bg-[var(--surface)] p-4 shadow-sm ring-1 ring-[var(--border)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={TASK_STATUS_TONE[task.status]}>{TASK_STATUS_LABEL[task.status]}</Badge>
            <Badge tone={TASK_PRIORITY_TONE[task.priority]}>{TASK_PRIORITY_OPTIONS.find((o) => o.value === task.priority)?.label ?? task.priority} priority</Badge>
            <RaisedBadge raised={task.raised} />
            {overdue && <Badge tone="error">Overdue</Badge>}
            {completedLate && <Badge tone="error">Completed late</Badge>}
            {task.closed_at && <Badge tone="neutral">Closed</Badge>}
          </div>
          {task.status !== 'cancelled' && <StatusStepper status={task.status} />}
          {task.status === 'completed' && can.edit && (
            <label className="flex min-h-11 items-center justify-between gap-3 rounded-2xl bg-[var(--surface-hover)] px-3.5 py-2">
              <span className="text-[13.5px] font-semibold text-[var(--text-h)]">{task.closed_at ? 'Closed' : 'Close task'}</span>
              <input
                type="checkbox"
                checked={!!task.closed_at}
                disabled={updateTask.isPending}
                aria-label="Closed"
                className="h-5 w-5 accent-[var(--accent)]"
                onChange={(e) =>
                  updateTask.mutate(
                    { id: task.id, patch: { closed: e.target.checked } },
                    {
                      onSuccess: () => show({ title: e.target.checked ? 'Task closed' : 'Task reopened', tone: 'success' }),
                      onError: (err) => show({ title: err instanceof Error ? err.message : 'Could not update the task', tone: 'error' }),
                    },
                  )
                }
              />
            </label>
          )}
          {nextSteps && (
            <div className="grid grid-cols-2 gap-2">
              {can.start && (
                <ActionButton icon={<Play size={15} />} disabled={setStatus.isPending} onClick={() => move('ongoing', 'Task started')}>
                  Start
                </ActionButton>
              )}
              {can.review && (
                <ActionButton icon={<Eye size={15} />} disabled={setStatus.isPending} onClick={() => move('in_review', 'Sent for review')}>
                  Send for review
                </ActionButton>
              )}
              {can.sendBack && (
                <ActionButton icon={<ArrowLeft size={15} />} disabled={setStatus.isPending} onClick={() => move('ongoing', 'Sent back for more work')}>
                  Send back
                </ActionButton>
              )}
              {can.complete && (
                <ActionButton tone="primary" icon={<Check size={16} />} disabled={setStatus.isPending} onClick={() => move('completed', 'Task completed')}>
                  {task.status === 'in_review' ? 'Approve' : 'Complete'}
                </ActionButton>
              )}
            </div>
          )}
        </section>

        <div className="grid grid-cols-4 border-b border-[var(--border)]" role="tablist">
          {(
            [
              ['chat', 'Discussion'],
              ['subtasks', 'Subtasks'],
              ['files', 'Work'],
              ['history', 'History'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={cn('min-w-0 border-b-2 py-2.5 text-[13px] font-semibold', tab === value ? 'border-[var(--accent)] text-[var(--accent-strong)]' : 'border-transparent text-[var(--text-muted)]')}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Kept in the page while hidden, so a half-typed message or note isn't lost on a tab switch. */}
        <div hidden={tab !== 'chat'}>
          <TaskComments task={task} staff={staff} userId={userId} />
        </div>
        <div hidden={tab !== 'subtasks'}>{hasSubtasks ? <TaskSubtasks task={task} userId={userId} isAdmin={isAdmin} /> : none('No subtasks on this task.')}</div>
        <div hidden={tab !== 'files'} className="space-y-3">
          {!hasFiles && none('No work photos or notes on this task.')}
          <TaskWorkImages task={task} userId={userId} isAdmin={isAdmin} />
          {showWorkNotes && (
            <section className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)] [&>div]:mt-0">
              <TaskWorkNotes task={task} userId={userId} isAdmin={isAdmin} />
            </section>
          )}
        </div>
        <div hidden={tab !== 'history'}>
          <TaskLog task={task} />
        </div>
      </div>

      {menuOpen && (
        <Dialog open variant="sheet" onClose={() => setMenuOpen(false)}>
          <Dialog.Header>
            <Dialog.Title>Manage task</Dialog.Title>
            <Dialog.CloseButton onClose={() => setMenuOpen(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-2.5">
            {mine && can.reassign && (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-hover)] px-3.5 py-2">
                <span className="text-[13.5px] text-[var(--text-h)]">Assigned to you</span>
                {changeAssignee}
              </div>
            )}
            {canRaise && (
              <RaisePriorityButton
                labelled
                entityType="task"
                entityId={task.id}
                itemTitle={task.title}
                assigneeId={task.assign_to_staff_id}
                assigneeName={assigneeName}
                createdBy={task.created_by}
                raised={task.raised}
                overdue={overdue}
                className="h-11 w-full rounded-xl"
              />
            )}
            {can.moveBackTo.length > 0 && (
              <ChoiceField
                label="Move back to"
                value=""
                disabled={setStatus.isPending}
                options={can.moveBackTo.map((st) => ({ value: st, label: TASK_STATUS_LABEL[st] }))}
                onChange={(to) => {
                  setMenuOpen(false)
                  move(to as TaskStatus, `Task moved back to ${TASK_STATUS_LABEL[to as TaskStatus]}`)
                }}
              />
            )}
            <div className="grid grid-cols-1 gap-2">
              {canAddTask && (
                <ActionButton icon={<Copy size={15} />} onClick={() => navigate(`/tasks/new?copy=${task.id}`)}>
                  Duplicate task
                </ActionButton>
              )}
              {can.cancel && (
                <ActionButton
                  tone="danger"
                  icon={<X size={15} />}
                  disabled={setStatus.isPending}
                  onClick={() => {
                    setMenuOpen(false)
                    setCancelling(true)
                  }}
                >
                  Cancel task
                </ActionButton>
              )}
              {isAdmin && (
                <ActionButton
                  tone="danger"
                  icon={<Trash2 size={15} />}
                  onClick={() => {
                    setMenuOpen(false)
                    setDeleting(true)
                  }}
                >
                  Delete task
                </ActionButton>
              )}
            </div>
          </Dialog.Body>
        </Dialog>
      )}

      <CancelTaskDialog task={cancelling ? task : null} onClose={() => setCancelling(false)} />
      {deleting && <DeleteTaskDialog task={task} onClose={() => setDeleting(false)} onDeleted={() => navigate('/tasks', { replace: true })} />}
    </div>
  )
}
