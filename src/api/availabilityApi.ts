import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'
import type { SchedulingProfile } from './schedulingApi'

// Admin: saved working hours, the booking address and names, and whether Google Calendar is connected.
// Same endpoints as orm-whatsapp's Availability and Settings tabs.

export interface ScheduleRule {
  /** 1 = Monday … 7 = Sunday */
  weekday: number
  start_minute: number
  end_minute: number
}

export interface ScheduleOverride {
  date: string
  is_unavailable: boolean
  start_minute: number | null
  end_minute: number | null
}

export interface ScheduleInput {
  name: string
  timezone: string
  is_default: boolean
  rules: ScheduleRule[]
  overrides: ScheduleOverride[]
}

export interface Schedule extends ScheduleInput {
  id: string
}

export interface CalendarStatus {
  connected: boolean
  needs_reconnect?: boolean
  google_email?: string | null
}

const request = <T>(path: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET', body?: unknown) =>
  apiRequest<T>(path, { method, headers: crmSessionAuthHeaders(), ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
const schedule = (id: string) => `/scheduling/schedules/${encodeURIComponent(id)}`

export const fetchSchedules = () => request<Schedule[]>('/scheduling/schedules')
export const createSchedule = (input: ScheduleInput) => request<Schedule>('/scheduling/schedules', 'POST', input)
/** Replaces everything about it, so the whole form is sent. */
export const updateSchedule = (id: string, input: ScheduleInput) => request<Schedule>(schedule(id), 'PUT', input)
/** Refused while a booking link uses it. */
export const deleteSchedule = (id: string) => request<unknown>(schedule(id), 'DELETE')

/** Only what is sent changes. */
export const updateSchedulingProfile = (patch: { slug?: string; username?: string; display_name?: string | null }) =>
  request<SchedulingProfile>('/scheduling/profile', 'PUT', patch)

export const fetchCalendarStatus = async () => (await request<{ calendar: CalendarStatus }>('/google/status')).calendar
