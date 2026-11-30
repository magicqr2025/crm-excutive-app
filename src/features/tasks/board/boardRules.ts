import type { CrmTask, TaskStatus, TaskTypeOption } from '@/api/crmApi'
import { getTaskPermissions } from '../taskUi'

// Which columns the board has, where each task sits, and who may move it where. The same rules as
// orm-whatsapp's TaskBoard; the server is the real gate.

export type BoardPhase = Exclude<TaskStatus, 'cancelled'>

export interface BoardColumn {
  /** The phase for a default column, `stage:<id>` for a project's own status. */
  key: string
  status: BoardPhase
  stageId: string | null
  label: string
  color: string
}

export const PHASES: BoardPhase[] = ['created', 'ongoing', 'in_review', 'completed']

export const DEFAULT_COLUMNS: BoardColumn[] = [
  { key: 'created', status: 'created', stageId: null, label: 'To do', color: '#3b82f6' },
  { key: 'ongoing', status: 'ongoing', stageId: null, label: 'Ongoing', color: '#f59e0b' },
  { key: 'in_review', status: 'in_review', stageId: null, label: 'In review', color: '#8b5cf6' },
  { key: 'completed', status: 'completed', stageId: null, label: 'Completed', color: '#10b981' },
]

/** A project with its own statuses shows exactly those (plus Completed if none is marked last). Anything else shows the default four. */
export function buildColumns(project: TaskTypeOption | undefined): BoardColumn[] {
  const stages = project?.stages ?? []
  if (stages.length === 0) return DEFAULT_COLUMNS
  const columns: BoardColumn[] = stages.map((s) => ({ key: `stage:${s.id}`, status: s.status, stageId: s.id, label: s.name, color: s.color }))
  if (!stages.some((s) => s.is_final)) columns.push(DEFAULT_COLUMNS[DEFAULT_COLUMNS.length - 1])
  return columns
}

/** The task's own status if it is a column here, else the first column of its phase, else the first (the last for a completed one). */
export function columnFor(task: CrmTask, columns: BoardColumn[]): BoardColumn {
  return (
    columns.find((c) => c.stageId !== null && c.stageId === task.stage_id) ??
    columns.find((c) => c.status === task.status) ??
    (task.status === 'completed' ? columns[columns.length - 1] : columns[0])
  )
}

function canMoveToPhase(task: CrmTask, to: BoardPhase, userId: string, isAdmin: boolean): boolean {
  const can = getTaskPermissions(task, userId, isAdmin)
  if (to === 'created') return can.reopen
  if (to === 'ongoing') return can.start || can.sendBack || can.reopen
  if (to === 'in_review') return can.review || can.reopen
  return can.complete
}

function canMove(task: CrmTask, to: BoardColumn, from: BoardColumn, columns: BoardColumn[], userId: string, isAdmin: boolean): boolean {
  // Taking a task back to an earlier column is open to its assignee, its creator and an admin, at any step.
  const backward = columns.indexOf(to) < columns.indexOf(from)
  if (backward && getTaskPermissions(task, userId, isAdmin).moveBack) return true
  if (to.status !== task.status) return canMoveToPhase(task, to.status, userId, isAdmin)
  // Same phase, another of the project's own statuses: whoever would move it on (the reviewer once in review), or an admin.
  if (!to.stageId) return false
  if (isAdmin) return true
  const actor = task.status === 'in_review' ? (task.created_by ?? task.assign_to_staff_id) : task.assign_to_staff_id
  return userId !== '' && actor === userId
}

export function moveTargets(task: CrmTask, columns: BoardColumn[], userId: string, isAdmin: boolean): BoardColumn[] {
  const from = columnFor(task, columns)
  return columns.filter((to) => to.key !== from.key && canMove(task, to, from, columns, userId, isAdmin))
}
