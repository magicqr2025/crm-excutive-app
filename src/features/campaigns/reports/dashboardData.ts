// The Sales Dashboard's numbers. Same rules as orm-whatsapp's Sales Pipeline page (CampaignsPage.tsx,
// pipelineData.ts, pipelineInsights.ts): keep them in step, so both apps show the same figures.
import { localDay, type LeadFacts, type PipelineStats, type ReportFilters, type ReportStatus, type ScopeContact } from './performanceData.ts'

export interface DashboardFilters extends ReportFilters {
  pipelineId: string
}

export interface Stage {
  id: string
  lead_stage: string
}

/** The chosen dates, or the last 30 days, with the same-length period before it. */
export interface DashboardPeriod {
  from: string
  to: string
  prevFrom: string
  prevTo: string
  /** Every day charted, oldest first (a year at most). */
  days: string[]
  chosen: boolean
}

const DEFAULT_DAYS = 30
const MAX_CHART_DAYS = 366

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return localDay(new Date(y, m - 1, d + n))
}

const utc = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

export function dashboardPeriod(from: string, to: string, now = new Date()): DashboardPeriod {
  const end = to || localDay(now)
  const start = from || addDays(end, -(DEFAULT_DAYS - 1))
  const length = Math.max(1, Math.round((utc(end) - utc(start)) / 86_400_000) + 1)
  const charted = Math.min(length, MAX_CHART_DAYS)
  const first = addDays(end, -(charted - 1))
  return {
    from: start,
    to: end,
    prevFrom: addDays(start, -length),
    prevTo: addDays(start, -1),
    days: Array.from({ length: charted }, (_, i) => addDays(first, i)),
    chosen: !!(from || to),
  }
}

/** Percent change, or null when there is nothing to compare with. */
export function changePct(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return ((current - previous) / previous) * 100
}

export interface Meeting {
  id: string
  contact_id: string
  meeting_status: string
  meeting_time: string
}

export interface FunnelRow {
  id: string
  label: string
  count: number
  /** Share of the stage before that moved on to this one (all-stages view only). */
  movedOn: number | null
}

export const NO_STAGE_ID = '__none__'

export function dashboardNumbers<M extends Meeting>(
  input: {
    stats: PipelineStats
    statuses: ReportStatus[]
    stages: Stage[]
    meetings: M[]
  },
  filters: DashboardFilters,
  now = new Date(),
) {
  const { stats, statuses, stages, meetings } = input
  const statusById = new Map(statuses.map((s) => [s.id, s]))
  const statusOf = (facts: LeadFacts) => (facts.lead_status_id ? statusById.get(facts.lead_status_id) : undefined)
  const stageNameOf = new Map(stages.map((s) => [s.id, s.lead_stage.trim().toLowerCase()]))
  const period = dashboardPeriod(filters.from, filters.to, now)
  const today = localDay(now)

  // "In scope" = pipeline, stage and status filters, whenever the lead was added.
  const inScope = (facts: LeadFacts) => {
    const status = statusOf(facts)
    if (filters.stageId && status?.stage_id !== filters.stageId) return false
    if (filters.statusId && status?.id !== filters.statusId) return false
    return !filters.pipelineId || facts.campaign_ids.includes(filters.pipelineId)
  }
  const scope = stats.groups.filter(inScope)
  // The lead counts also respect the chosen dates.
  const dated = scope.filter((g) => (!filters.from || g.day >= filters.from) && (!filters.to || g.day <= filters.to))

  const summary = { total: 0, notStarted: 0, inProgress: 0, closed: 0, converted: 0, noStage: 0 }
  const byStage = new Map<string, number>()
  const byStatus = new Map<string, number>()
  for (const group of dated) {
    summary.total += group.count
    const status = statusOf(group)
    if (!status) {
      summary.noStage += group.count
      continue
    }
    byStage.set(status.stage_id, (byStage.get(status.stage_id) ?? 0) + group.count)
    byStatus.set(status.id, (byStatus.get(status.id) ?? 0) + group.count)
    const stage = stageNameOf.get(status.stage_id) ?? ''
    if (stage === 'new') summary.notStarted += group.count
    else if (stage === 'converted' || stage === 'rejected') summary.closed += group.count
    else summary.inProgress += group.count
    if (stage === 'converted') summary.converted += group.count
  }

  // A lead counts for every stage up to the one it is in now ("reached"), except when one stage is filtered.
  const visible = stages.filter((s) => !filters.stageId || s.id === filters.stageId)
  const steps = visible.filter((s) => stageNameOf.get(s.id) !== 'rejected')
  const reached = steps.map((s, i) => (filters.stageId ? (byStage.get(s.id) ?? 0) : steps.slice(i).reduce((sum, x) => sum + (byStage.get(x.id) ?? 0), 0)))
  const funnel: FunnelRow[] = steps.map((s, i) => ({
    id: s.id,
    label: s.lead_stage,
    count: reached[i],
    movedOn: i === 0 || filters.stageId || reached[i - 1] === 0 ? null : Math.round((reached[i] / reached[i - 1]) * 1000) / 10,
  }))
  for (const s of visible.filter((x) => stageNameOf.get(x.id) === 'rejected')) funnel.push({ id: s.id, label: s.lead_stage, count: byStage.get(s.id) ?? 0, movedOn: null })
  if (summary.noStage > 0) funnel.push({ id: NO_STAGE_ID, label: 'No stage', count: summary.noStage, movedOn: null })

  const at = new Map(period.days.map((day, i) => [day, i]))
  const leadSeries = period.days.map(() => 0)
  const revenueSeries = period.days.map(() => 0)
  const leads = { now: 0, previous: 0 }
  const revenue = { now: 0, previous: 0 }
  const within = (day: string, from: string, to: string) => day >= from && day <= to
  for (const group of scope) {
    if (within(group.day, period.from, period.to)) leads.now += group.count
    if (within(group.day, period.prevFrom, period.prevTo)) leads.previous += group.count
    const i = at.get(group.day)
    if (i !== undefined) leadSeries[i] += group.count
  }

  // A contact with several leads in scope is listed once per lead: count their money and follow-ups once.
  const contacts = new Map<string, ScopeContact>()
  for (const c of stats.contacts) if (inScope(c)) contacts.set(c.contact_id, c)
  const followups = { due: 0, overdue: 0, oldest: null as string | null }
  for (const c of contacts.values()) {
    followups.due += c.followups_due
    followups.overdue += c.followups_overdue
    if (c.overdue_since && (!followups.oldest || c.overdue_since < followups.oldest)) followups.oldest = c.overdue_since
    for (const p of c.payments) {
      if (within(p.day, period.from, period.to)) revenue.now += p.amount
      if (within(p.day, period.prevFrom, period.prevTo)) revenue.previous += p.amount
      const i = at.get(p.day)
      if (i !== undefined) revenueSeries[i] += p.amount
    }
  }

  const scheduled = meetings.filter((m) => m.meeting_status === 'scheduled' && contacts.has(m.contact_id))
  const upcoming = scheduled
    .filter((m) => new Date(m.meeting_time).getTime() >= now.getTime())
    .sort((a, b) => new Date(a.meeting_time).getTime() - new Date(b.meeting_time).getTime())

  return {
    period,
    summary,
    funnel,
    /** Leads in each status (for opening one stage up). */
    byStatus,
    leads: { ...leads, series: leadSeries },
    revenue: { ...revenue, series: revenueSeries },
    followups,
    meetings: {
      today: scheduled.filter((m) => localDay(m.meeting_time) === today).length,
      nextToday: upcoming.find((m) => localDay(m.meeting_time) === today) ?? null,
      upcoming: upcoming.slice(0, 3),
    },
  }
}
