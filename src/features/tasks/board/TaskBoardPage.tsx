import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query'
import { ArrowRightLeft, CalendarClock, List, NotebookPen, Plus } from 'lucide-react'
import { fetchTasksPage, moveTask, type CrmTask, type StaffMember } from '@/api/crmApi'
import { useStaffList, useTaskTypes } from '@/api/queries'
import { RaisedBadge } from '@/components/shared/RaisePriority'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { SearchBox } from '@/components/ui/SearchBox'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { chipClass } from '@/features/reports/reportStyles'
import { errorText } from '@/features/team/teamUtils'
import { useAuthStore, useCan, useIsAdminOrManager } from '@/store/useAuthStore'
import { SubtaskProgressLine } from '../TaskSubtasks'
import { SELECT_CLASS, TASK_PRIORITY_OPTIONS, TASK_PRIORITY_TONE, formatDeadline, isTaskOverdue, staffLabel, taskTypeLabel } from '../taskUi'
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
  const here = `/tasks/board${params.size ? `?${params}` : ''}`

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--bg)]">
      <PageHeader
        title="Task Board"
        subtitle={projectName ? taskTypeLabel(projectName) : 'All projects'}
        action={
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => navigate('/tasks')} aria-label="Task list" title="Task list">
              <List size={15} />
            </Button>
            {canAdd && (
              <Button size="sm" className="gap-1" onClick={() => navigate(`/tasks/new?${new URLSearchParams({ return: here, ...(projectName ? { type: projectName } : {}) })}`)}>
                <Plus size={14} /> New
              </Button>
            )}
          </div>
        }
      />

      <div className="shrink-0 space-y-2 px-4 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <select value={projectName} onChange={(e) => setParam('type', e.target.value)} aria-label="Project" className={`${SELECT_CLASS} min-w-0 flex-1 basis-40`}>
            <option value="">All projects</option>
            <option value="general">General</option>
            {types.map((t) => (
              <option key={t.id} value={t.name}>
                {t.name}
              </option>
            ))}
          </select>
          {seesAll && (
            <select value={assigneeId} onChange={(e) => setParam('staff', e.target.value)} aria-label="Assigned to" className={`${SELECT_CLASS} min-w-0 flex-1 basis-40`}>
              <option value="">Anyone</option>
              {staff.map((s) => (
                <option key={s.user_id} value={s.user_id}>
                  {staffLabel(staff, s.user_id)}
                </option>
              ))}
            </select>
          )}
          {project && canNotes && (
            <Button variant="secondary" className="h-10 gap-1.5" onClick={() => navigate(`/tasks/projects/${project.id}/notes`, { state: { from: here } })}>
              <NotebookPen size={15} /> Notes
            </Button>
          )}
        </div>
        {seesAll && !assigneeId && (
          <div className="flex gap-1.5" role="group" aria-label="Whose tasks">
            <button type="button" aria-pressed={mine} onClick={() => setParam('scope', '')} className={chipClass(mine)}>
              My tasks
            </button>
            <button type="button" aria-pressed={!mine} onClick={() => setParam('scope', 'all')} className={chipClass(!mine)}>
              All tasks
            </button>
          </div>
        )}
        <SearchBox value={search} onSubmit={(q) => setParam('q', q)} placeholder="Search by task or client…" />
        <p className="text-[11.5px] text-[var(--text-muted)]">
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
              <section key={column.key} aria-label={column.label} className="flex w-[84%] max-w-[340px] shrink-0 snap-center flex-col rounded-2xl bg-[var(--surface-hover)] sm:w-72">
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

      {moving && <MoveDialog task={moving} from={columnFor(moving, columns)} targets={moveTargets(moving, columns, userId, isAdmin)} onClose={() => setMoving(null)} />}
    </div>
  )
}

function BoardCard({ task, staff, onOpen, onMove }: { task: CrmTask; staff: StaffMember[]; onOpen: () => void; onMove?: () => void }) {
  const overdue = isTaskOverdue(task)
  return (
    <li className={`rounded-xl border bg-[var(--surface)] shadow-[var(--shadow-sm)] ${overdue || task.raised ? 'border-[var(--error)]' : 'border-[var(--border)]'}`}>
      <button type="button" onClick={onOpen} className="block w-full space-y-1.5 rounded-t-xl p-3 text-left hover:bg-[var(--surface-hover)]">
        <span className="line-clamp-3 break-words text-[13.5px] font-medium text-[var(--text-h)]">{task.title}</span>
        <span className="flex flex-wrap items-center gap-1">
          <Badge tone="neutral">{taskTypeLabel(task.task_type)}</Badge>
          <Badge tone={TASK_PRIORITY_TONE[task.priority]}>{TASK_PRIORITY_OPTIONS.find((o) => o.value === task.priority)?.label ?? task.priority}</Badge>
          {overdue && <Badge tone="error">Overdue</Badge>}
          <RaisedBadge raised={task.raised} />
        </span>
        {task.deadline && (
          <span className={`flex items-center gap-1 text-[11.5px] ${overdue ? 'font-semibold text-[var(--error)]' : 'text-[var(--text-muted)]'}`}>
            <CalendarClock size={11} /> Due {formatDeadline(task.deadline)}
          </span>
        )}
        <SubtaskProgressLine task={task} />
        <span className="block truncate text-[11.5px] text-[var(--text-muted)]">{staffLabel(staff, task.assign_to_staff_id)}</span>
      </button>
      {onMove && (
        <button type="button" onClick={onMove} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-b-xl border-t border-[var(--border)] text-[12.5px] font-medium text-[var(--accent-strong)] hover:bg-[var(--surface-hover)]">
          <ArrowRightLeft size={13} /> Move to
        </button>
      )}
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
