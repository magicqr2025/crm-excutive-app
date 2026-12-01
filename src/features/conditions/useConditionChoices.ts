import { useActiveProducts, useContactGroups, useLabels, useLeadStageTypes, useLeadStatuses, useMyLeadCampaigns } from '@/api/queries'
import { useTeam } from '@/features/team/teamQueries'
import { staffName } from '@/features/team/teamUtils'
import type { ChoiceSource } from './conditionCatalog'

export interface Choice {
  value: string
  label: string
}

export interface ChoiceList {
  options: Choice[]
  loading: boolean
  failed: boolean
}

const list = <T,>(query: { data?: T[]; isLoading: boolean; isError: boolean }, choice: (item: T) => Choice): ChoiceList => ({
  options: (query.data ?? []).map(choice),
  loading: query.isLoading,
  failed: query.isError,
})

/** What can be picked for each kind of condition. */
export function useConditionChoices(): Record<ChoiceSource, ChoiceList> {
  const stages = useLeadStageTypes()
  const statuses = useLeadStatuses()
  return {
    // Labels are saved by name, everything else by id.
    labels: list(useLabels(), (l) => ({ value: l.name, label: l.name })),
    statuses: list(statuses, (s) => ({ value: String(s.id), label: `${stages.data?.find((t) => String(t.id) === String(s.stage_id))?.lead_stage ?? 'Stage'} - ${s.lead_status}` })),
    stages: list(stages, (s) => ({ value: String(s.id), label: s.lead_stage })),
    campaigns: list(useMyLeadCampaigns(), (c) => ({ value: String(c.id), label: c.name })),
    // Inactive staff stay listed, so a saved condition keeps its name.
    staff: list(useTeam(), (m) => ({ value: String(m.user_id), label: staffName(m) })),
    products: list(useActiveProducts(), (p) => ({ value: String(p.id), label: p.name })),
    groups: list(useContactGroups(), (g) => ({ value: String(g.id), label: g.name })),
  }
}
