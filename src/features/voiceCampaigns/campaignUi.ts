import type { CampaignAction, CampaignStatus, CreateCampaignInput, VoiceCampaign } from '@/api/voiceCampaignsApi'

type Tone = 'success' | 'info' | 'warning' | 'error' | 'neutral' | 'accent'

export const STATUS: Record<CampaignStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Being set up', tone: 'neutral' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  active: { label: 'Calling', tone: 'success' },
  paused: { label: 'Paused', tone: 'warning' },
  ended: { label: 'Finished', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  failed: { label: 'Failed', tone: 'error' },
}

/** Campaigns that are, or are about to start, phoning people. */
export const LIVE_STATUSES: CampaignStatus[] = ['draft', 'scheduled', 'active', 'paused']
export const isLive = (s: CampaignStatus) => LIVE_STATUSES.includes(s)

export const STATUS_CHIPS: { value: '' | CampaignStatus; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'active', label: 'Calling' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'paused', label: 'Paused' },
  { value: 'ended', label: 'Finished' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'failed', label: 'Failed' },
]

export const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const
export const dayShort = (d: string) => d.slice(0, 3).replace(/^./, (c) => c.toUpperCase())

export const SPEEDS = [
  { value: 0.5, label: 'Gentle: 1 call every 2 seconds' },
  { value: 1, label: 'Normal: 1 call per second' },
  { value: 2, label: 'Fast: 2 calls per second' },
  { value: 5, label: 'Very fast: 5 calls per second' },
]
export const RETRY_WAITS = [15, 30, 60, 120, 240, 1440]
export const waitLabel = (m: number) => (m >= 60 ? `${m / 60} hour${m > 60 ? 's' : ''}` : `${m} minutes`)

export const IST = 'Asia/Kolkata'

/** A moment as the value of a date-and-time box, read as India time (what the campaign's windows use). */
export function istInput(d: Date): string {
  return d.toLocaleString('sv-SE', { timeZone: IST, hour12: false }).slice(0, 16).replace(' ', 'T')
}

/** What was typed in a date-and-time box, read as India time. null if it isn't a real moment. */
export function fromIst(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null
  const d = new Date(`${value}:00+05:30`)
  return Number.isNaN(d.getTime()) ? null : d
}

export interface CampaignForm {
  name: string
  description: string
  agentId: string
  includeLabels: string[]
  excludeLabels: string[]
  groupIds: string[]
  country: string
  recentOnly: boolean
  startAt: string
  endAt: string
  days: string[]
  windowStart: string
  windowEnd: string
  speed: number
  maxRetries: number
  retryMinutes: number
  retryOn: { busy: boolean; no_answer: boolean; failed: boolean }
  consent: boolean
}

/** A new campaign starts half an hour from now, which leaves time to cancel a mistake. `now` comes from the caller. */
export function emptyForm(now: number, window?: { start: string; end: string }): CampaignForm {
  return {
    name: '',
    description: '',
    agentId: '',
    includeLabels: [],
    excludeLabels: [],
    groupIds: [],
    country: '',
    recentOnly: false,
    startAt: istInput(new Date(now + 30 * 60 * 1000)),
    endAt: istInput(new Date(now + 7 * 24 * 60 * 60 * 1000)),
    days: [...DAYS],
    windowStart: window?.start ?? '09:00',
    windowEnd: window?.end ?? '21:00',
    speed: 1,
    maxRetries: 2,
    retryMinutes: 60,
    retryOn: { busy: true, no_answer: true, failed: false },
    consent: false,
  }
}

/** The audience as the server reads it. Label names are kept apart with commas, so a name with a comma can't be used. */
export const audienceOf = (f: CampaignForm) => ({
  includeLabelIds: f.includeLabels.join(', '),
  excludeLabelIds: f.excludeLabels.join(', '),
  country: f.country,
  useRecentSubscribers: f.recentOnly,
  groupIds: f.groupIds,
  leadIds: [] as string[],
})

/** What stops the campaign from being reviewed, in plain words, or null. */
export function campaignProblem(f: CampaignForm, ctx: { now: number; liveNames: string[] }): string | null {
  const name = f.name.trim()
  if (!name) return 'Give the campaign a name.'
  if (ctx.liveNames.some((n) => n.trim().toLowerCase() === name.toLowerCase())) return 'A campaign with this name is already running or scheduled. Choose another name, or cancel the other one first.'
  if (!f.agentId) return 'Choose what the calls are for.'
  if (f.days.length === 0) return 'Pick at least one calling day.'
  const start = fromIst(f.startAt)
  const end = fromIst(f.endAt)
  if (!start || !end) return 'Set a start and an end time.'
  if (end <= start) return 'The end time must be after the start time.'
  if (end.getTime() <= ctx.now) return 'The end time is already in the past.'
  if (f.windowEnd <= f.windowStart) return 'The daily calling window must end after it starts.'
  if (!f.consent) return 'Confirm that these contacts have agreed to be called.'
  return null
}

/** The whole request, exactly as it will be sent. */
export function campaignBody(f: CampaignForm): CreateCampaignInput {
  return {
    name: f.name.trim(),
    description: f.description.trim() || null,
    agent_id: f.agentId,
    config: audienceOf(f),
    start_at: fromIst(f.startAt)!.toISOString(),
    end_at: fromIst(f.endAt)!.toISOString(),
    allowed_days: f.days,
    allowed_start_time: f.windowStart,
    allowed_end_time: f.windowEnd,
    timezone: IST,
    attempts_per_second: f.speed,
    max_retries: f.maxRetries,
    retry_interval_minutes: f.retryMinutes,
    retry_on: { busy: { enabled: f.retryOn.busy }, no_answer: { enabled: f.retryOn.no_answer }, failed: { enabled: f.retryOn.failed } },
    consent_confirmed: true,
  }
}

/** The most calls that could be placed: everyone once, and again for each retry. */
export const mostCalls = (people: number, maxRetries: number) => people * (1 + maxRetries)

/** An illustration, not a bill: everyone answers and talks for `minutes`. */
export const exampleSpend = (people: number, minutes: number, ratePerMinute: number) => Math.round(people * minutes * ratePerMinute * 100) / 100

export const typedCountOk = (typed: string, count: number) => typed.trim() === String(count)

export const ACTIONS: Record<CampaignAction, { allowedFrom: CampaignStatus[]; verb: string; done: string }> = {
  pause: { allowedFrom: ['scheduled', 'active'], verb: 'Pause', done: 'paused' },
  resume: { allowedFrom: ['paused'], verb: 'Resume', done: 'resumed' },
  cancel: { allowedFrom: ['scheduled', 'active', 'paused'], verb: 'Cancel', done: 'cancelled' },
}

export const retrySummary = (c: VoiceCampaign) => {
  const n = c.retry_config.max_retries ?? 0
  if (n === 0) return 'No retries'
  const on = (['busy', 'no_answer', 'failed'] as const).filter((k) => c.retry_config.retry_on?.[k]?.enabled).map((k) => ({ busy: 'busy', no_answer: 'no answer', failed: 'failed' })[k])
  return `Up to ${n} ${n === 1 ? 'retry' : 'retries'}, every ${waitLabel(c.retry_config.retry_interval_minutes ?? 60)}${on.length ? ` (${on.join(', ')})` : ''}`
}
