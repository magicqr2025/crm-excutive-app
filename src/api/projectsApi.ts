import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'
import { useAuthStore } from '@/store/useAuthStore'
import type { TaskStatus } from './crmApi'

// Admin: projects (the server calls them task types), their members and their own statuses.
// Same endpoints as orm-whatsapp's Projects page.

/** A project's own status (a board column). `status` is derived by the server from its place in the list. */
export interface ProjectStage {
  id: string
  task_type_id: string
  name: string
  color: string
  status: Exclude<TaskStatus, 'cancelled'>
  /** The "done" stage: only one, always last. A task moved there is completed. */
  is_final: boolean
  sequence: number
}

export interface Project {
  id: string
  name: string
  is_active: boolean
  /** Non-empty = private to these staff (and admins); empty = everyone. */
  member_ids: string[]
  /** In board order; empty = the default statuses. */
  stages: ProjectStage[]
}

const businessId = () => {
  const id = useAuthStore.getState().activeBusinessId
  if (!id) throw new Error('No active business')
  return id
}
const request = <T>(path: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET', body?: unknown) =>
  apiRequest<T>(path, { method, headers: crmSessionAuthHeaders(), ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
const type = (id: string) => `/crm/tasks/types/${encodeURIComponent(id)}`
const stage = (id: string) => `/crm/tasks/stages/${encodeURIComponent(id)}`

/** Every project, including switched-off ones. */
export const fetchAllProjects = () => request<Project[]>(`/crm/tasks/types?business_id=${encodeURIComponent(businessId())}&include_inactive=true`)

export const createProject = (name: string) => request<Project>('/crm/tasks/types', 'POST', { business_id: businessId(), name })

export const updateProject = (id: string, patch: { name?: string; isActive?: boolean }) =>
  request<Project>(type(id), 'PUT', { name: patch.name, is_active: patch.isActive })

/** Refused when a task already uses the project. */
export const deleteProject = (id: string) => request<unknown>(type(id), 'DELETE')

/** Replaces the member list; [] opens the project to everyone. */
export const setProjectMembers = (id: string, userIds: string[]) => request<Project>(`${type(id)}/members`, 'PUT', { user_ids: userIds })

export const createStage = (projectId: string, input: { name: string; color: string }) =>
  request<ProjectStage[]>('/crm/tasks/stages', 'POST', { task_type_id: projectId, name: input.name, color: input.color })

export const updateStage = (id: string, patch: { name?: string; color?: string; isFinal?: boolean }) =>
  request<ProjectStage[]>(stage(id), 'PUT', { name: patch.name, color: patch.color, is_final: patch.isFinal })

/** `stageIds` is every status of the project, in the new order. */
export const reorderStages = (projectId: string, stageIds: string[]) => request<ProjectStage[]>(`${type(projectId)}/stages/order`, 'PUT', { stage_ids: stageIds })

export const deleteStage = (id: string) => request<unknown>(stage(id), 'DELETE')
