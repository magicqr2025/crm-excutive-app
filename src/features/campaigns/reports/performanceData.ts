// The Campaign Performance numbers. Same rules as orm-whatsapp (pipelineData.ts, usePipelineRows.ts and
// pipelineInsights.ts): keep them in step, so both apps show the same figures.

/** What the server sends instead of the leads (crm/cust-res/get-list?stats=1). */
export interface LeadFacts {
  /** The day added, YYYY-MM-DD in local time. */
  day: string
  lead_status_id: string | null
  campaign_ids: string[]
}

export interface LeadGroup extends LeadFacts {
  count: number
}

/** A lead whose contact has payments, follow-ups due or a meeting coming up. One contact can have several. */
export interface ScopeContact extends LeadFacts {
  contact_id: string
  followups_due: number
  followups_overdue: number
  overdue_since: string | null
  payments: { day: string; amount: number }[]
}

export interface PipelineStats {
  groups: LeadGroup[]
  contacts: ScopeContact[]
}

export interface ReportStatus {
  id: string
  lead_status: string
  stage_id: string
}

export interface ReportFilters {
  staffId: string
  stageId: string
  statusId: string
  from: string
  to: string
}

export interface PipelineNumbers {
  total: number
  /** Still in the "New" stage. */
  notStarted: number
  inProgress: number
  closed: number
  converted: number
  /** Payments received in the revenue period from this pipeline's contacts. A contact in two pipelines counts in both. */
  revenue: number
}

const DEFAULT_REVENUE_DAYS = 30

/** YYYY-MM-DD in local time. */
export function localDay(value: Date | string): string {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The days revenue is counted over: the chosen dates, otherwise the last 30 days (lead counts are then all time). */
export function revenuePeriod(from: string, to: string, now = new Date()): { from: string; to: string } {
  const end = to || localDay(now)
  const [y, m, d] = end.split('-').map(Number)
  return { from: from || localDay(new Date(y, m - 1, d - (DEFAULT_REVENUE_DAYS - 1))), to: end }
}

const empty = (): PipelineNumbers => ({ total: 0, notStarted: 0, inProgress: 0, closed: 0, converted: 0, revenue: 0 })

export function pipelineNumbers(
  pipelineIds: string[],
  stats: PipelineStats,
  statuses: ReportStatus[],
  stages: { id: string; lead_stage: string }[],
  filters: ReportFilters,
  now = new Date(),
): Map<string, PipelineNumbers> {
  const stageName = new Map(stages.map((s) => [s.id, s.lead_stage.trim().toLowerCase()]))
  const statusById = new Map(statuses.map((s) => [s.id, s]))
  const rows = new Map(pipelineIds.map((id) => [id, empty()]))
  const statusOf = (facts: LeadFacts) => (facts.lead_status_id ? statusById.get(facts.lead_status_id) : undefined)
  const matches = (facts: LeadFacts) => {
    const status = statusOf(facts)
    if (filters.stageId && status?.stage_id !== filters.stageId) return false
    return !filters.statusId || status?.id === filters.statusId
  }

  for (const group of stats.groups) {
    if (!matches(group) || (filters.from && group.day < filters.from) || (filters.to && group.day > filters.to)) continue
    const status = statusOf(group)
    const stage = status ? (stageName.get(status.stage_id) ?? '') : null
    for (const id of group.campaign_ids) {
      const row = rows.get(id)
      if (!row) continue
      row.total += group.count
      // A lead with no status is in no stage, so it is only part of the total.
      if (stage === null) continue
      if (stage === 'new') row.notStarted += group.count
      else if (stage === 'converted' || stage === 'rejected') row.closed += group.count
      else row.inProgress += group.count
      if (stage === 'converted') row.converted += group.count
    }
  }

  // Revenue looks at every matching lead, whenever it was added, and counts each contact's payments once.
  const pipelinesByContact = new Map<string, { ids: Set<string>; payments: ScopeContact['payments'] }>()
  for (const contact of stats.contacts) {
    if (!matches(contact)) continue
    const known = pipelinesByContact.get(contact.contact_id) ?? { ids: new Set<string>(), payments: contact.payments }
    for (const id of contact.campaign_ids) known.ids.add(id)
    pipelinesByContact.set(contact.contact_id, known)
  }
  const period = revenuePeriod(filters.from, filters.to, now)
  for (const { ids, payments } of pipelinesByContact.values()) {
    const value = payments.filter((p) => p.day >= period.from && p.day <= period.to).reduce((sum, p) => sum + p.amount, 0)
    for (const id of ids) {
      const row = rows.get(id)
      if (row) row.revenue += value
    }
  }
  return rows
}

/** Percent with one decimal, as orm-whatsapp shows conversion. */
export const conversion = (n: PipelineNumbers) => (n.total > 0 ? Math.round((n.converted / n.total) * 1000) / 10 : 0)

export const untouchedShare = (n: PipelineNumbers) => (n.total > 0 ? Math.round((n.notStarted / n.total) * 100) : 0)

/** Flagged when at least half of the leads, and 20 or more, have not been started. */
export const isStuck = (n: PipelineNumbers) => n.notStarted >= 20 && untouchedShare(n) >= 50
