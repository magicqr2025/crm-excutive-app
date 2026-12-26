import { PageLoader } from '@/components/ui/Spinner'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Columns3, Filter, FolderPlus, ListTodo, NotebookPen, Plus } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { cn } from '@/lib/utils'
import { SearchBox } from '@/components/ui/SearchBox'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { useStaffList, useTaskTypes, useTasksPage } from '@/api/queries'
import type { TaskStatusFilter } from '@/api/crmApi'
import { useCan, useIsAdminOrManager } from '@/store/useAuthStore'
import { TaskCard } from './TaskCard'
import { NewProjectForm } from './NewProjectForm'

const FILTERS: { value: TaskStatusFilter | 'all'; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'in_review', label: 'In review' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'all', label: 'All' },
]

// Server-paged with infinite scroll, like the app's other lists (Meetings, Deals…). Support tickets have their own page.
export function TasksView({ userId, isAdmin }: { userId: string; isAdmin: boolean }) {
  const navigate = useNavigate()
  const canAdd = useCan('tasks', 'add')
  const canNotes = useCan('task_notes', 'view')
  // Only admins and managers see other people's tasks, so only they get an assignee filter.
  const seesAll = useIsAdminOrManager()
  const [filter, setFilter] = useState<TaskStatusFilter | 'all'>('open')
  const [assigneeFilter, setAssigneeFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [search, setSearch] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [addingProject, setAddingProject] = useState(false)
  const [pickingNotes, setPickingNotes] = useState(false)
  const filtersOn = Number(filter !== 'open') + Number(Boolean(typeFilter)) + Number(Boolean(assigneeFilter))
  const { items: tasks, total, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } = useTasksPage({
    search,
    status: filter === 'all' ? undefined : filter,
    assigneeId: assigneeFilter || undefined,
    taskType: typeFilter || undefined,
    excludeTaskType: 'ticket',
  })
  const { data: staff = [] } = useStaffList()
  const { data: types = [] } = useTaskTypes()
  const openNotes = (id: string) => navigate(`/tasks/projects/${id}/notes`, { state: { from: '/tasks' } })

  const round = 'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full'

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <PageHeader title="Tasks" />
      <div className="space-y-2.5 px-3 pt-3 sm:px-4">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 [&_input]:rounded-full">
            <SearchBox value={search} onSubmit={setSearch} placeholder="Search by task or client…" />
          </div>
          <button type="button" onClick={() => setFiltersOpen(true)} aria-label="Filter tasks" className={cn(round, 'ring-1', filtersOn ? 'bg-[var(--accent-bg)] text-[var(--accent-strong)] ring-[var(--accent-border)]' : 'bg-[var(--surface)] text-[var(--text-h)] ring-[var(--border)]')}>
            <Filter size={17} />
            {filtersOn > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-bold text-white">{filtersOn}</span>}
          </button>
          <button type="button" onClick={() => navigate('/tasks/board')} aria-label="Task board" title="Task board" className={cn(round, 'bg-[var(--surface)] text-[var(--text-h)] ring-1 ring-[var(--border)]')}>
            <Columns3 size={17} />
          </button>
          {canAdd && (
            <button type="button" onClick={() => navigate('/tasks/new')} aria-label="New task" title="New task" className={cn(round, 'bg-[var(--accent)] text-white shadow-sm')}>
              <Plus size={19} />
            </button>
          )}
        </div>
        <div className="flex min-h-9 items-center justify-between gap-2">
          <p className="px-1 text-[12.5px] font-medium text-[var(--text-muted)]">
            {`${total} ${filter === 'all' ? '' : `${FILTERS.find((f) => f.value === filter)?.label.toLowerCase()} `}task${total === 1 ? '' : 's'}`}
          </p>
          <div className="flex shrink-0 gap-2">
            {canNotes && types.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  // With a project already chosen, go straight to its notes.
                  const chosen = types.find((t) => t.name === typeFilter)
                  if (chosen) openNotes(chosen.id)
                  else setPickingNotes(true)
                }}
                className="flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 text-[13px] font-semibold text-[var(--text-h)] ring-1 ring-[var(--border)]"
              >
                <NotebookPen size={15} aria-hidden /> Notes
              </button>
            )}
            {/* Projects are an admin's to make, the same as on the Admin → Projects page. */}
            {isAdmin && (
              <button type="button" onClick={() => setAddingProject(true)} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-bg)] px-3.5 text-[13px] font-semibold text-[var(--accent-strong)] ring-1 ring-[var(--accent-border)]">
                <FolderPlus size={15} aria-hidden /> New project
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="px-3 pb-4 pt-2 sm:px-4">
        {isLoading ? (
          <PageLoader />
        ) : tasks.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center text-[13px] text-[var(--text-muted)]">
            <ListTodo size={26} aria-hidden />
            No tasks here.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {tasks.map((task) => (
              <TaskCard key={task.id} task={task} staff={staff} userId={userId} isAdmin={isAdmin} onOpen={(t) => navigate(`/tasks/${t.id}`)} />
            ))}
          </div>
        )}
        <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
      </div>

      {pickingNotes && (
        <Dialog open variant="sheet" onClose={() => setPickingNotes(false)} className="sm:max-w-sm">
          <Dialog.Header>
            <Dialog.Title>Notes of which project?</Dialog.Title>
            <Dialog.CloseButton onClose={() => setPickingNotes(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-1">
            {types.map((t) => (
              <button key={t.id} type="button" onClick={() => openNotes(t.id)} className="flex min-h-12 w-full items-center gap-2.5 rounded-2xl px-3.5 text-left text-[14px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)]">
                <NotebookPen size={16} aria-hidden className="shrink-0 text-[var(--accent-strong)]" />
                <span className="min-w-0 break-words">{t.name}</span>
              </button>
            ))}
          </Dialog.Body>
        </Dialog>
      )}

      {addingProject && (
        <Dialog open variant="sheet" onClose={() => setAddingProject(false)} className="sm:max-w-sm">
          <Dialog.Header>
            <Dialog.Title>New project</Dialog.Title>
            <Dialog.CloseButton onClose={() => setAddingProject(false)} />
          </Dialog.Header>
          <Dialog.Body>
            <p className="mb-3 text-[13px] text-[var(--text-muted)]">Projects keep related tasks together.</p>
            {/* Shows the new, empty project's tasks, so it is clear it was made. */}
            <NewProjectForm
              onCreated={(name) => {
                setTypeFilter(name)
                setAddingProject(false)
              }}
              onManage={() => navigate('/admin/projects')}
            />
          </Dialog.Body>
        </Dialog>
      )}

      {filtersOpen && (
        <Dialog open variant="sheet" onClose={() => setFiltersOpen(false)}>
          <Dialog.Header>
            <Dialog.Title>Filter tasks</Dialog.Title>
            <Dialog.CloseButton onClose={() => setFiltersOpen(false)} />
          </Dialog.Header>
          <Dialog.Body className="min-h-96 space-y-3">
            <ChoiceField label="Status" value={filter} options={FILTERS} onChange={(v) => setFilter(v as TaskStatusFilter | 'all')} />
            <ChoiceField
              label="Project"
              value={typeFilter}
              options={[{ value: '', label: 'All projects' }, { value: 'general', label: 'General' }, ...types.map((t) => ({ value: t.name, label: t.name }))]}
              onChange={setTypeFilter}
            />
            {seesAll && (
              <ChoiceField
                label="Assigned to"
                value={assigneeFilter}
                options={[{ value: '', label: 'Everyone' }, ...staff.map((s) => ({ value: s.user_id, label: `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim() || s.user_id }))]}
                onChange={setAssigneeFilter}
              />
            )}
          </Dialog.Body>
          <Dialog.Footer>
            <Button
              variant="secondary"
              className="mr-auto"
              disabled={!filtersOn}
              onClick={() => {
                setFilter('open')
                setTypeFilter('')
                setAssigneeFilter('')
              }}
            >
              Clear
            </Button>
            <Button onClick={() => setFiltersOpen(false)}>Done</Button>
          </Dialog.Footer>
        </Dialog>
      )}
    </div>
  )
}
