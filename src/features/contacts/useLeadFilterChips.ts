import { useActiveProducts, useContactGroups, useLabels, useLeadFlags, useLeadStageTypes, useLeadStatuses, useStaffList } from '@/api/queries'
import { DATE_OPTIONS, FOLLOWUP_OPTIONS, MEETING_OPTIONS, UNASSIGNED, type CampaignLeadFilters } from '@/features/campaigns/campaignLeadFilters'

/** One chip per filter that is on in the Filters popup; `clear` switches just that filter off. */
export function useLeadFilterChips(panel: CampaignLeadFilters, pipelines: { id: string; name: string }[]) {
  const { data: statuses = [] } = useLeadStatuses()
  const { data: stageTypes = [] } = useLeadStageTypes()
  const { data: labels = [] } = useLabels()
  const { data: groups = [] } = useContactGroups()
  const { data: products = [] } = useActiveProducts()
  const { data: flags = [] } = useLeadFlags()
  const { data: staff = [] } = useStaffList()
  const nameOf = (list: { id: string }[], id: string, key: string) =>
    id === 'none' ? 'None' : ((list.find((x) => x.id === id) as Record<string, string> | undefined)?.[key] ?? '…')
  const dmy = (v: string) => v.split('-').reverse().join('/')
  const addedText =
    panel.datePreset === 'custom'
      ? [panel.from && dmy(panel.from), panel.to && dmy(panel.to)].filter(Boolean).join(' – ')
      : DATE_OPTIONS.find((o) => o.value === panel.datePreset)?.label
  const staffMember = staff.find((x) => x.user_id === panel.staffId)
  const userText = panel.staffId === UNASSIGNED ? 'Unassigned' : staffMember ? [staffMember.first_name, staffMember.last_name].filter(Boolean).join(' ') || 'Staff' : '…'
  // One chip per filter that is on; its ✕ clears just that filter.
  const chips: { key: string; label: string; clear: Partial<CampaignLeadFilters> }[] = [
    ...(panel.datePreset ? [{ key: 'date', label: `Added: ${addedText}`, clear: { datePreset: '' as const, from: '', to: '' } }] : []),
    ...(panel.staffId ? [{ key: 'user', label: `User: ${userText}`, clear: { staffId: '' } }] : []),
    ...(panel.campaignId ? [{ key: 'pipeline', label: `Pipeline: ${nameOf(pipelines, panel.campaignId, 'name')}`, clear: { campaignId: '' } }] : []),
    ...(panel.stageId ? [{ key: 'stage', label: `Stage: ${nameOf(stageTypes, panel.stageId, 'lead_stage')}`, clear: { stageId: '', statusId: '' } }] : []),
    ...(panel.statusId ? [{ key: 'status', label: `Status: ${nameOf(statuses, panel.statusId, 'lead_status')}`, clear: { statusId: '' } }] : []),
    ...(panel.labelId ? [{ key: 'label', label: `Label: ${nameOf(labels, panel.labelId, 'name')}`, clear: { labelId: '' } }] : []),
    ...(panel.groupId ? [{ key: 'group', label: `Group: ${nameOf(groups, panel.groupId, 'name')}`, clear: { groupId: '' } }] : []),
    ...(panel.productId ? [{ key: 'product', label: `Product: ${nameOf(products, panel.productId, 'name')}`, clear: { productId: '' } }] : []),
    ...(panel.flagId ? [{ key: 'flag', label: `Call flag: ${nameOf(flags, panel.flagId, 'name')}`, clear: { flagId: '' } }] : []),
    ...(panel.followup ? [{ key: 'followup', label: `Follow-up: ${FOLLOWUP_OPTIONS.find((o) => o.value === panel.followup)?.label}`, clear: { followup: '' as const } }] : []),
    ...(panel.meeting ? [{ key: 'meeting', label: `Meeting: ${MEETING_OPTIONS.find((o) => o.value === panel.meeting)?.label}`, clear: { meeting: '' as const } }] : []),
  ]
  return chips
}
