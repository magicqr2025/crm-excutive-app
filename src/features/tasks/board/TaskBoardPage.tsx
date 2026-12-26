import { useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query'
import { ArrowRightLeft, CalendarClock, Check, ChevronDown, FolderKanban, List, NotebookPen, Plus, Users } from 'lucide-react'
import { fetchTasksPage, moveTask, type CrmTask, type StaffMember } from '@/api/crmApi'
import { useStaffList, useTaskTypes } from '@/api/queries'
import { RaisedBadge } from '@/components/shared/RaisePriority'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { SearchBox } from '@/components/ui/SearchBox'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { NewProjectForm } from '../NewProjectForm'
import { cn } from '@/lib/utils'
import { errorText } from '@/features/team/teamUtils'
import { useAuthStore, useCan, useIsAdminOrManager } from '@/store/useAuthStore'
import { SubtaskProgressLine } from '../TaskSubtasks'
import { TASK_PRIORITY_OPTIONS, TASK_PRIORITY_TONE, formatDeadline, isTaskOverdue, staffLabel, taskTypeLabel } from '../taskUi'
import { buildColumns, columnFor, moveTargets, PHASES, type BoardColumn } from './boardRules'

const COLUMN_LIMIT = 100
const COMPLETED_DAYS = 7

/** Finished work is trimmed to recently created tasks, as in the admin web app. Day-stable, so the query key is too. */
function completedSince(): string {
  const day = new Date()
  day.setHours(0, 0, 0, 0)
  day.setDate(day.getDate() - (COMPLETED_DAYS - 1))
  return day.toISOString()
}

/** One column per status. Swipe sideways on a phone; "Move to" changes a task's status. */
export function TaskBoardPage() {
  const navigate = useNavigate()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const seesAll = useIsAdminOrManager()
  const canAdd = useCan('tasks', 'add')
  const canEditTasks = useCan('tasks', 'edit')
  const canNotes = useCan('task_notes', 'view')
  const { data: staff = [] } = useStaffList()
  const { data: types = [] } = useTaskTypes()

  // The project and the filters live in the address, so Back from a task returns to the same board.
  const [params, setParams] = useSearchParams()
  const projectName = params.get('type') ?? ''
  const search = params.get('q') ?? ''
  const assigneeId = seesAll ? (params.get('staff') ?? '') : ''
  const mine = seesAll && !assigneeId && params.get('scope') !== 'all'
  const setParam = (key: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )

  const project = types.find((t) => t.name === projectName)
  const columns = buildColumns(project)
  const since = completedSince()

  const results = useQueries({
    queries: PHASES.map((status) => {
      const filters = {
        status,
        search: search || undefined,
        taskType: projectName || undefined,
        excludeTaskType: projectName ? undefined : 'ticket',
        assigneeId: assigneeId || undefined,
        mine: mine || undefined,
        // Closed tasks never show on the board.
        ...(status === 'completed' ? { closed: false, createdAfter: since } : {}),
      }
      return {
        queryKey: ['tasks', 'board', businessId, filters],
        queryFn: () => fetchTasksPage({ page: 1, perPage: COLUMN_LIMIT, ...filters }),
      }
    }),
  })
  const tasks = results.flatMap((r) => r.data?.items ?? [])
  const loading = results.some((r) => r.isLoading)
  const failed = results.find((r) => r.isError)
  const capped = results.some((r) => (r.data?.total ?? 0) > (r.data?.items.length ?? 0))

  const byColumn = new Map<string, CrmTask[]>(columns.map((c) => [c.key, []]))
  for (const task of tasks) byColumn.get(columnFor(task, columns).key)?.push(task)

  const [moving, setMoving] = useState<CrmTask | null>(null)
  const [picking, setPicking] = useState<'project' | 'staff' | null>(null)
  const here = `/tasks/board${params.size ? `?${params}` : ''}`

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--bg)]">
      <PageHeader title="Task Board" />

      <div className="shrink-0 space-y-2.5 px-3 pt-3 sm:px-4">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 [&_input]:rounded-full">
            <SearchBox value={search} onSubmit={(q) => setParam('q', q)} placeholder="Search by task or client…" />
          </div>
          <button type="button" onClick={() => navigate('/tasks')} aria-label="Task list" title="Task list" className={cn(round, 'bg-[var(--surface)] text-[var(--text-h)] ring-1 ring-[var(--border)]')}>
            <List size={17} />
          </button>
          {canAdd && (
            <button type="button" onClick={() => navigate(`/tasks/new?${new URLSearchParams({ return: here, ...(projectName ? { type: projectName } : {}) })}`)} aria-label="New task" title="New task" className={cn(round, 'bg-[var(--accent)] text-white shadow-sm')}>
              <Plus size={19} />
            </button>
          )}
        </div>
        <div className={cn('grid gap-2', seesAll && 'grid-cols-2')}>
          <PickButton icon={<FolderKanban size={15} />} label={projectName ? taskTypeLabel(projectName) : 'All projects'} onClick={() => setPicking('project')} />
          {seesAll && <PickButton icon={<Users size={15} />} label={assigneeId ? staffLabel(staff, assigneeId) : 'All staff'} onClick={() => setPicking('staff')} />}
        </div>
        {((seesAll && !assigneeId) || (project && canNotes)) && (
          <div className="flex items-center justify-between gap-2">
            {seesAll && !assigneeId ? (
              <div className="flex rounded-full bg-[var(--surface-hover)] p-1" role="group" aria-label="Whose tasks">
                {(
                  [
                    ['', 'My tasks', mine],
                    ['all', 'All tasks', !mine],
                  ] as const
                ).map(([value, label, on]) => (
                  <button key={label} type="button" aria-pressed={on} onClick={() => setParam('scope', value)} className={cn('h-8 rounded-full px-3.5 text-[13px] font-semibold', on ? 'bg-[var(--surface)] text-[var(--accent-strong)] shadow-sm' : 'text-[var(--text-muted)]')}>
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <span />
            )}
            {project && canNotes && (
              <button type="button" onClick={() => navigate(`/tasks/projects/${project.id}/notes`, { state: { from: here } })} className="flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 text-[13px] font-semibold text-[var(--text-h)] ring-1 ring-[var(--border)]">
                <NotebookPen size={15} /> Notes
              </button>
            )}
          </div>
        )}
        <p className="px-1 text-[11.5px] text-[var(--text-muted)]">
          Completed shows tasks created in the last {COMPLETED_DAYS} days.{capped ? ` Each status loads up to ${COLUMN_LIMIT}; use the list for the rest.` : ''}
        </p>
      </div>

      {loading ? (
        <PageLoader />
      ) : failed ? (
        <div className="space-y-3 py-10 text-center">
          <p role="alert" className="px-4 text-[13px] text-[var(--error)]">
            {errorText(failed.error)}
          </p>
          <Button variant="secondary" size="sm" onClick={() => results.forEach((r) => void r.refetch())}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 pt-2 md:snap-none">
          {columns.map((column) => {
            const items = byColumn.get(column.key) ?? []
            return (
              <section key={column.key} aria-label={column.label} className="flex w-[84%] max-w-[340px] shrink-0 snap-center flex-col overflow-hidden rounded-3xl border-t-4 bg-[var(--surface-hover)] sm:w-72" style={{ borderTopColor: column.color }}>
                <h2 className="flex shrink-0 items-center gap-2 px-3 py-2.5 text-[13px] font-semibold text-[var(--text-h)]">
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: column.color }} />
                  <span className="min-w-0 truncate">{column.label}</span>
                  <span className="ml-auto shrink-0 rounded-full bg-[var(--surface)] px-2 text-[11.5px] tabular-nums text-[var(--text-muted)]">{items.length}</span>
                </h2>
                <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto px-2 pb-2">
                  {items.length === 0 && <li className="py-6 text-center text-[12.5px] text-[var(--text-muted)]">No tasks</li>}
                  {items.map((task) => (
                    <BoardCard
                      key={task.id}
                      task={task}
                      staff={staff}
                      onOpen={() => navigate(`/tasks/${task.id}`)}
                      onMove={canEditTasks && moveTargets(task, columns, userId, isAdmin).length > 0 ? () => setMoving(task) : undefined}
                    />
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}

      {picking === 'project' && (
        <PickSheet
          title="Project"
          value={projectName}
          options={[{ value: '', label: 'All projects' }, { value: 'general', label: 'General' }, ...types.map((t) => ({ value: t.name, label: t.name }))]}
          onPick={(v) => setParam('type', v)}
          onClose={() => setPicking(null)}
        >
          {/* Projects are an admin's to make, the same as on the Admin → Projects page. */}
          {isAdmin && <NewProjectForm onCreated={(name) => { setParam('type', name); setPicking(null) }} onManage={() => navigate('/admin/projects')} />}
        </PickSheet>
      )}
      {picking === 'staff' && (
        <PickSheet
          title="Staff"
          value={assigneeId}
          options={[{ value: '', label: 'All staff' }, ...staff.map((s) => ({ value: s.user_id, label: staffLabel(staff, s.user_id) }))]}
          onPick={(v) => setParam('staff', v)}
          onClose={() => setPicking(null)}
        />
      )}

      {moving && <MoveDialog task={moving} from={columnFor(moving, columns)} targets={moveTargets(moving, columns, userId, isAdmin)} onClose={() => setMoving(null)} />}
    </div>
  )
}

const round = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full'

function PickButton({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex h-11 min-w-0 items-center gap-2 rounded-full bg-[var(--surface)] px-3.5 text-[13px] font-semibold text-[var(--text-h)] ring-1 ring-[var(--border)]">
      <span className="shrink-0 text-[var(--accent-strong)]">{icon}</span>
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      <ChevronDown size={15} aria-hidden className="shrink-0 text-[var(--text-muted)]" />
    </button>
  )
}

function PickSheet({ title, value, options, onPick, onClose, children }: { title: string; value: string; options: { value: string; label: string }[]; onPick: (value: string) => void; onClose: () => void; children?: ReactNode }) {
  return (
    <Dialog open variant="sheet" onClose={onClose} className="sm:max-w-sm">
      <Dialog.Header>
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <Dialog.Body className="space-y-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => {
              onPick(o.value)
              onClose()
            }}
            className={cn('flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl px-3.5 text-left text-[14px] font-medium text-[var(--text-h)]', value === o.value ? 'bg-[var(--accent-bg)]' : 'hover:bg-[var(--surface-hover)]')}
          >
            <span className="min-w-0 break-words">{o.label}</span>
            {value === o.value && <Check size={16} className="shrink-0 text-[var(--accent-strong)]" />}
          </button>
        ))}
      </Dialog.Body>
      {children && <div className="border-t border-[var(--border)] px-5 py-3">{children}</div>}
    </Dialog>
  )
}

function BoardCard({ task, staff, onOpen, onMove }: { task: CrmTask; staff: StaffMember[]; onOpen: () => void; onMove?: () => void }) {
  const overdue = isTaskOverdue(task)
  const assignee = staffLabel(staff, task.assign_to_staff_id)
  return (
    <li className={`rounded-2xl border bg-[var(--surface)] shadow-[var(--shadow-sm)] ${overdue || task.raised ? 'border-[var(--error)]' : 'border-[var(--border)]'}`}>
      <button type="button" onClick={onOpen} className="block w-full space-y-2 rounded-t-2xl p-3 text-left">
        <span className="line-clamp-3 break-words text-[14px] font-semibold text-[var(--text-h)]">{task.title}</span>
        <span className="flex flex-wrap items-center gap-1">
          <Badge tone="neutral">{taskTypeLabel(task.task_type)}</Badge>
          <Badge tone={TASK_PRIORITY_TONE[task.priority]}>{TASK_PRIORITY_OPTIONS.find((o) => o.value === task.priority)?.label ?? task.priority}</Badge>
          {overdue && <Badge tone="error">Overdue</Badge>}
          <RaisedBadge raised={task.raised} />
        </span>
        <SubtaskProgressLine task={task} />
        {task.deadline && (
          <span className={`flex items-center gap-1.5 text-[12px] ${overdue ? 'font-semibold text-[var(--error)]' : 'text-[var(--text-muted)]'}`}>
            <CalendarClock size={13} className="shrink-0" /> Due {formatDeadline(task.deadline)}
          </span>
        )}
      </button>
      <div className="flex items-center gap-2 border-t border-[var(--border)] py-1.5 pl-3 pr-1.5">
        <Avatar name={assignee} size={24} />
        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[var(--text-h)]">{assignee}</span>
        {onMove && (
          <button type="button" onClick={onMove} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-bg)] px-3 text-[12.5px] font-semibold text-[var(--accent-strong)]">
            <ArrowRightLeft size={13} /> Move to
          </button>
        )}
      </div>
    </li>
  )
}

function MoveDialog({ task, from, targets, onClose }: { task: CrmTask; from: BoardColumn; targets: BoardColumn[]; onClose: () => void }) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  const move = useMutation({
    mutationFn: (to: BoardColumn) => moveTask(task.id, to.stageId ? { stageId: to.stageId } : { status: to.status }),
    onSuccess: (_task, to) => {
      show({ title: `Moved to ${to.label}`, tone: 'success' })
      onClose()
    },
    onError: (e) => {
      show({ title: errorText(e), tone: 'error' })
      onClose()
    },
    // A refusal can mean someone else moved it first, so the board is read again either way.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['tasks'] }),
  })

  return (
    <Dialog open onClose={onClose} variant="sheet" className="sm:max-w-sm">
      <Dialog.Header>
        <Dialog.Title>Move to</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <Dialog.Body className="space-y-2">
        <p className="line-clamp-2 break-words text-[13px] text-[var(--text-muted)]">
          {task.title} · now in {from.label}
        </p>
        {targets.map((to) => (
          <button
            key={to.key}
            type="button"
            disabled={move.isPending}
            onClick={() => move.mutate(to)}
            className="flex min-h-12 w-full items-center gap-2.5 rounded-xl border border-[var(--border)] px-3.5 text-left text-[14px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)] disabled:opacity-50"
          >
            <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ background: to.color }} />
            <span className="min-w-0 break-words">{to.label}</span>
            {to.status === 'completed' && <span className="ml-auto shrink-0 text-[11.5px] font-normal text-[var(--text-muted)]">Completes it</span>}
          </button>
        ))}
      </Dialog.Body>
    </Dialog>
  )
}
