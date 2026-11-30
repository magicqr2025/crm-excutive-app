import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'

// Ported from orm-whatsapp: the automation run history crmbackend keeps at /automation/flow-runs. Every time
// a bot automation ran for a client, the steps it performed and where it stopped.

/** The one word shown for a run. `completed_with_errors` = finished, but a step failed on the way. */
export type RunOutcome = 'completed' | 'completed_with_errors' | 'waiting' | 'failed' | 'running' | 'interrupted'
export type RunTrigger = 'keyword' | 'button_reply' | 'delay' | 'session_reminder' | 'calling_window' | 'voice_call' | 'api'
export type StepStatus = 'ok' | 'failed' | 'waiting' | 'skipped' | 'info'

export interface FlowRunStep {
  id: string
  seq: number
  node_id: string | null
  block_type: string
  title: string
  status: StepStatus
  /** A short code, e.g. WINDOW_CLOSED, that support can quote. */
  error_code: string | null
  /** What to do about it, in plain words. */
  hint: string | null
  message: string | null
  at: string
}

export interface FlowRun {
  id: string
  bot_id: string
  /** The chat it ran in, when known. */
  conversation_id?: string | null
  contact_name?: string | null
  contact_phone?: string | null
  flow_name: string
  trigger: RunTrigger
  trigger_detail: string | null
  contact_id: string | null
  status: 'running' | 'waiting' | 'completed' | 'failed'
  outcome: RunOutcome
  waiting_for: string | null
  waiting_text: string | null
  stopped_step: string | null
  error_code: string | null
  error_message: string | null
  hint: string | null
  failed_steps: number
  started_at: string
  finished_at: string | null
  steps?: FlowRunStep[]
}

/** Every automation run for one client, newest first, each with its steps. */
export function fetchContactFlowRuns(contactId: string): Promise<FlowRun[]> {
  return apiRequest<FlowRun[]>(`/automation/flow-runs/contact/${encodeURIComponent(contactId)}`, { headers: crmSessionAuthHeaders() })
}

// ---- Admin: every run of a number's automations ----

export interface FlowRunsPage {
  items: FlowRun[]
  total: number
  page: number
  per_page: number
}

export interface FlowRunSummary {
  days: number
  total: number
  by_outcome: { completed: number; completed_with_errors: number; waiting: number; failed: number; running: number }
  /** Only when one automation is asked for. */
  steps: {
    node_id: string
    title: string
    detail: string | null
    reached: number
    ok: number
    failed: number
    skipped: number
    waiting: number
    ended_here: number
    stopped_failed: number
    waiting_now: number
  }[]
}

export interface RunFilters {
  bot_id?: string
  keyword_reply_id?: string
  outcome?: 'completed' | 'completed_with_errors' | 'waiting' | 'failed'
  days?: number
  page?: number
  per_page?: number
}

function query(params: object): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '') search.set(key, String(value))
  const text = search.toString()
  return text ? `?${text}` : ''
}

const adminGet = <T>(path: string) => apiRequest<T>(path, { headers: crmSessionAuthHeaders() })

export const fetchFlowRuns = (filters: RunFilters) => adminGet<FlowRunsPage>(`/automation/flow-runs/list${query(filters)}`)
export const fetchFlowRun = (id: string) => adminGet<FlowRun>(`/automation/flow-runs/detail/${encodeURIComponent(id)}`)
export const fetchFlowRunSummary = (filters: { bot_id?: string; keyword_reply_id?: string; days?: number }) =>
  adminGet<FlowRunSummary>(`/automation/flow-runs/summary${query(filters)}`)
