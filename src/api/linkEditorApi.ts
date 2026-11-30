import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'
import type { EventType, LocationType } from './schedulingApi'

// Admin: creating, editing and deleting booking links. Same endpoints as orm-whatsapp's link editor.

export interface LinkQuestion {
  label: string
  field_type: 'text' | 'phone' | 'email' | 'select'
  options: string[]
  required: boolean
}

/** Everything the server holds about a link; the list screens read only part of it. */
export interface LinkDetails extends EventType {
  schedule_id: string
  location_value: string | null
  banner_url: string | null
  slot_increment_minutes: number
  days_ahead: number
  min_notice_minutes: number
  buffer_before_minutes: number
  buffer_after_minutes: number
  max_per_day: number | null
  event_name_template: string
  reminder_hours_before: number | null
  redirect_url: string | null
  allow_guests: boolean
  show_on_profile: boolean
  team_user_ids: string[]
  questions: LinkQuestion[]
}

export interface LinkInput {
  schedule_id: string
  /** Only when choosing or changing who hosts it. */
  host_user_id?: string
  team_mode?: boolean
  team_user_ids?: string[]
  title: string
  slug?: string
  description: string | null
  durations: number[]
  slot_increment_minutes: number
  location_type: LocationType
  location_value: string | null
  days_ahead: number
  event_name_template: string
  min_notice_minutes: number
  buffer_before_minutes: number
  buffer_after_minutes: number
  max_per_day: number | null
  reminder_hours_before: number | null
  redirect_url: string | null
  banner_url: string | null
  allow_guests: boolean
  show_on_profile: boolean
  questions: LinkQuestion[]
}

export interface HostChoice {
  user_id: string
  name: string
  is_admin: boolean
}

const request = <T>(path: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET', body?: unknown) =>
  apiRequest<T>(path, { method, headers: crmSessionAuthHeaders(), ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
const link = (id: string) => `/scheduling/event-types/${encodeURIComponent(id)}`

export const fetchLinkDetails = () => request<LinkDetails[]>('/scheduling/event-types')
export const fetchHostChoices = () => request<HostChoice[]>('/scheduling/hosts')
export const createLink = (input: LinkInput) => request<LinkDetails>('/scheduling/event-types', 'POST', input)
export const updateLink = (id: string, input: LinkInput) => request<LinkDetails>(link(id), 'PUT', input)
/** Refused once the link has bookings. */
export const deleteLink = (id: string) => request<unknown>(link(id), 'DELETE')
