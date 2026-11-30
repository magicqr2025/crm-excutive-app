import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'

// Notes inside a project. Same endpoints as orm-whatsapp; what a role may do is the "task_notes" row of its grid.

export interface ProjectNote {
  id: string
  project_id: string
  title: string
  /** The editor's HTML, or plain text for older notes. */
  body: string
  created_by: string
  created_by_name: string | null
  updated_by: string | null
  updated_by_name: string | null
  created_at: string
  updated_at: string
}

export const NOTE_BODY_MAX = 60_000

const request = <T>(path: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET', body?: unknown) =>
  apiRequest<T>(path, { method, headers: crmSessionAuthHeaders(), ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
const notesOf = (projectId: string) => `/crm/tasks/types/${encodeURIComponent(projectId)}/notes`
const note = (id: string) => `/crm/tasks/notes/${encodeURIComponent(id)}`

export const fetchProjectNotes = (projectId: string) => request<ProjectNote[]>(notesOf(projectId))
export const createProjectNote = (projectId: string, input: { title: string; body: string }) => request<ProjectNote>(notesOf(projectId), 'POST', input)
export const updateProjectNote = (id: string, input: { title: string; body: string }) => request<ProjectNote>(note(id), 'PUT', input)
export const deleteProjectNote = (id: string) => request<unknown>(note(id), 'DELETE')
