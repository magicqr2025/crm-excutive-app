import { fetchLeadsPage, fetchOpenFollowupsFor, type CrmFollowup, type CrmLead } from '@/api/crmApi'
import type { ContactsQuery } from '@/features/contacts/contactFilters'
import { downloadCsv, safeText } from '@/lib/csv'

// Export asks the server for the contacts 500 at a time and writes one CSV. Same columns as the web CRM.

const CHUNK = 500

export type ExportQuery = ContactsQuery & { search: string }

export interface ExportNames {
  /** Lead stage id → name. */
  stages: Map<string, string>
}

const HEADER = [
  'Name', 'Country Code', 'Mobile Number', 'Full Number', 'Email', 'Created Date', 'Lead Stage', 'Lead Status',
  'Label', 'Group', 'Assign Staff', 'Pipeline', 'Product', 'Follow-up', 'WhatsApp',
]

const joined = (items: { name: string }[] | undefined) => safeText((items ?? []).map((i) => i.name).join(', '))

/** "2026-01-05 16:30" of the contact's earliest open follow-up, else the one kept on the lead. */
function followupText(lead: CrmLead, next: CrmFollowup | undefined): string {
  const f = next ?? (lead.followup_status !== '2' ? lead : undefined)
  return f?.followup_date && f.followup_time ? `${f.followup_date.slice(0, 10)} ${f.followup_time.slice(0, 5)}` : ''
}

function row(lead: CrmLead, names: ExportNames, next: CrmFollowup | undefined): string[] {
  const added = new Date(lead.created_at)
  return [
    safeText(lead.contact_name),
    lead.contact_country_code ?? '',
    lead.contact_phone ?? '',
    lead.contact_phone_with_country_code ?? '',
    safeText(lead.contact_email),
    Number.isNaN(added.getTime()) ? lead.created_at : added.toLocaleDateString('en-GB'),
    safeText(names.stages.get(lead.lead_stage_id ?? '')),
    safeText(lead.lead_status),
    joined(lead.labels),
    joined(lead.groups),
    safeText(lead.assign_staff_name),
    joined(lead.lead_campaigns),
    joined(lead.products),
    followupText(lead, next),
    lead.contact_opted_out_at ? 'Unsubscribed' : 'Subscribed',
  ]
}

/** Downloads every contact matching `query`. Returns how many, or null if stopped. */
export async function exportContactsCsv(
  query: ExportQuery,
  names: ExportNames,
  onProgress: (done: number, total: number) => void,
  stopped: () => boolean,
): Promise<number | null> {
  const rows: string[][] = []
  const seen = new Set<string>()
  for (let page = 1; ; page += 1) {
    const chunk = await fetchLeadsPage({ ...query, page, perPage: CHUNK })
    if (stopped()) return null
    // A contact added while this runs shifts the pages; skip anything already written.
    const fresh = chunk.items.filter((l) => !seen.has(l.id))
    fresh.forEach((l) => seen.add(l.id))
    // Follow-ups booked on the contact live apart from the lead. A role without them still exports.
    const followups = fresh.length ? await fetchOpenFollowupsFor([...new Set(fresh.map((l) => l.contact_id))]).catch(() => []) : []
    if (stopped()) return null
    const nextByContact = new Map<string, CrmFollowup>()
    for (const f of followups) {
      const current = nextByContact.get(f.contact_id)
      if (!current || `${f.followup_date}${f.followup_time}` < `${current.followup_date}${current.followup_time}`) nextByContact.set(f.contact_id, f)
    }
    rows.push(...fresh.map((l) => row(l, names, nextByContact.get(l.contact_id))))
    onProgress(rows.length, chunk.total)
    if (!chunk.items.length || page * CHUNK >= chunk.total) break
  }
  downloadCsv('contacts.csv', [HEADER, ...rows])
  return rows.length
}
