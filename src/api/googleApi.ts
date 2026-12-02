import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'

// Connecting Google Calendar for the business (admin only on the server). Signing in happens on Google's own page
// in a separate window; the server keeps the login. The status call is the one the Scheduling pages already use
// (fetchCalendarStatus in availabilityApi).

const headers = () => crmSessionAuthHeaders()

/** Whether the server has the shared Google app set up. Without it nobody can connect. */
export const fetchGoogleConfigured = async () => (await apiRequest<{ configured: boolean }>('/google/config', { headers: headers() })).configured

/** The Google sign-in address. `origin` is where the window should come back to. */
export const fetchCalendarAuthUrl = async (origin: string) => (await apiRequest<{ url: string }>(`/google/calendar/auth-url?origin=${encodeURIComponent(origin)}`, { headers: headers() })).url

/** Removes the saved login. */
export const disconnectGoogleCalendar = () => apiRequest<unknown>('/google/calendar', { method: 'DELETE', headers: headers() })
