// What an automation does to the person (and their lead) the moment their keyword arrives, before any step runs.

export interface ReplyConfig {
  matchType?: string
  addLabels?: string[]
  removeLabels?: string[]
  addLists?: string[]
  removeLists?: string[]
  subscribeSequence?: string
  unsubscribeSequence?: string
  assignGroup?: string
  assignUser?: string
  assignCampaign?: string
  assignCampaignAgent?: string
  assignStaff?: string
  assignProduct?: string
  assignLeadStatus?: string
  customField?: string
  webhookUrl?: string
}

export interface SettingLookups {
  sequence: (id: string) => string | undefined
  staff: (id: string) => string
  pipeline: (id: string) => string | undefined
  leadStatus: (id: string) => string | undefined
}

/** Saved by the admin web app when a new sequence is created from the flow itself. */
export const NEW_SEQUENCE = '__create_new_sequence__'

const list = (xs: string[] | undefined) => (xs ?? []).filter((x) => x?.trim())

function host(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return 'a web address'
  }
}

export function settingsLines(c: ReplyConfig | undefined, l: SettingLookups): string[] {
  if (!c) return []
  const out: string[] = []
  if (list(c.addLabels).length) out.push(`Adds the labels: ${list(c.addLabels).join(', ')}`)
  if (list(c.removeLabels).length) out.push(`Removes the labels: ${list(c.removeLabels).join(', ')}`)
  if (list(c.addLists).length) out.push(`Adds them to the lists: ${list(c.addLists).join(', ')}`)
  if (list(c.removeLists).length) out.push(`Removes them from the lists: ${list(c.removeLists).join(', ')}`)
  if (c.subscribeSequence) out.push(c.subscribeSequence === NEW_SEQUENCE ? 'Subscribes them to a new sequence made in this flow' : `Subscribes them to the sequence “${l.sequence(c.subscribeSequence) ?? 'a sequence'}”`)
  if (c.unsubscribeSequence) out.push(`Takes them out of the sequence “${l.sequence(c.unsubscribeSequence) ?? 'a sequence'}”`)
  if (c.assignCampaign) {
    out.push(`Makes them a lead in the pipeline “${l.pipeline(c.assignCampaign) ?? 'a pipeline'}”${c.assignCampaignAgent ? `, owned by ${l.staff(c.assignCampaignAgent)}` : ', owned by whoever the pipeline picks'}`)
  } else if (c.assignStaff) {
    out.push(`Makes them a lead owned by ${l.staff(c.assignStaff)}`)
  }
  if (c.assignLeadStatus) out.push(`Sets the lead status to “${l.leadStatus(c.assignLeadStatus) ?? 'the chosen status'}”`)
  if (c.assignProduct) out.push('Adds a product to their lead')
  if (c.assignGroup) out.push('Adds them to a group')
  if (c.assignUser) out.push('Assigns them to a user')
  if (c.customField) out.push(`Saves something in “${c.customField}”`)
  if (c.webhookUrl) out.push(`Sends their details to ${host(c.webhookUrl)}`)
  return out
}
