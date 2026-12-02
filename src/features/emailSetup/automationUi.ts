import type { AutomationRecipient, EmailAutomation, EmailEvent, EmailEventVariable } from '@/api/emailSetupApi'

/** The choice that means "send this fixed text" instead of a value from the event. */
export const FIXED = '__fixed__'

export interface Row {
  field: string
  source: string
  fixed: string
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const isEmail = (value: string) => EMAIL_PATTERN.test(value.trim())

const norm = (s: string) => s.toLowerCase().replace(/[\s_-]/g, '')

// Template fields people often name differently from our values.
const ALIASES: Record<string, string[]> = {
  ticketid: ['ticket_id'],
  ticketnumber: ['ticket_id'],
  supportid: ['ticket_id'],
  title: ['subject'],
  customer: ['customer_name', 'name'],
  username: ['customer_name', 'name'],
  clientname: ['name', 'customer_name'],
  assignee: ['assigned_to_name', 'executive_name'],
  assignedto: ['assigned_to_name'],
  sender: ['raised_by_name', 'executive_name'],
  raisedby: ['raised_by_name'],
  message: ['reply_message', 'description'],
  reply: ['reply_message'],
  company: ['company_name'],
  brand: ['company_name'],
  mobile: ['phone', 'customer_phone'],
  link: ['meeting_link'],
}

/** The event value that most obviously fills a template field, or '' when unsure. */
export function guessSource(field: string, variables: EmailEventVariable[]): string {
  const n = norm(field)
  const direct = variables.find((v) => norm(v.key) === n || norm(v.label) === n)
  if (direct) return direct.key
  const keys = new Set(variables.map((v) => v.key))
  return (ALIASES[n] ?? []).find((k) => keys.has(k)) ?? ''
}

export function rowsFromMap(map: Record<string, string>): Row[] {
  return Object.entries(map).map(([field, source]) => (source.startsWith('=') ? { field, source: FIXED, fixed: source.slice(1) } : { field, source, fixed: '' }))
}

/** { templateField: value | "=fixed text" }, or null when a fixed text was chosen but left empty. */
export function buildFieldMap(rows: Row[]): Record<string, string> | null {
  const map: Record<string, string> = {}
  for (const r of rows) {
    const field = r.field.trim()
    if (!field || !r.source) continue
    if (r.source === FIXED) {
      if (!r.fixed.trim()) return null
      map[field] = `=${r.fixed.trim()}`
    } else {
      map[field] = r.source
    }
  }
  return map
}

export function buildRecipients(roles: string[], staffIds: string[], emails: string[]): AutomationRecipient[] {
  return [
    ...roles.map((type) => ({ type }) as AutomationRecipient),
    ...staffIds.map((staff_id) => ({ type: 'staff', staff_id }) as AutomationRecipient),
    ...emails.map((email) => ({ type: 'email', email }) as AutomationRecipient),
  ]
}

/** "The customer, Neha Singh, ops@acme.com": who gets it, in words. */
export function describeRecipients(event: EmailEvent | undefined, list: AutomationRecipient[], staffNameOf: (id: string) => string): string {
  return list
    .map((r) => (r.type === 'staff' ? staffNameOf(r.staff_id) : r.type === 'email' ? r.email : (event?.recipients.find((x) => x.key === r.type)?.label ?? r.type)))
    .join(', ')
}

export const reachesCustomer = (list: AutomationRecipient[]) => list.some((r) => r.type === 'customer')

export interface Problem {
  message: string
}

/** The first thing wrong with an automation before it is saved, or null. */
export function automationProblem(input: { templateKey: string; recipients: AutomationRecipient[]; fieldMap: Record<string, string> | null; pendingEmail: string; emails: string[] }): string | null {
  if (!input.templateKey.trim()) return 'Choose a template.'
  if (input.pendingEmail.trim() && !isEmail(input.pendingEmail)) return 'The email address you typed is not valid. Add it or clear it.'
  if (input.emails.some((e) => !isEmail(e))) return 'One of the email addresses is not valid.'
  if (input.recipients.length === 0) return 'Choose at least one person to send it to.'
  if (input.fieldMap === null) return 'Type the fixed text, or choose another value.'
  return null
}

/** What changed in a saved automation, for the confirm box. */
export function automationChanges(
  before: EmailAutomation,
  after: { templateKey: string; recipients: AutomationRecipient[]; fieldMap: Record<string, string> },
  event: EmailEvent | undefined,
  staffNameOf: (id: string) => string,
): string[] {
  const lines: string[] = []
  if (before.template_key !== after.templateKey) lines.push('A different template is sent.')
  if (describeRecipients(event, before.recipients, staffNameOf) !== describeRecipients(event, after.recipients, staffNameOf)) {
    lines.push(`It goes to: ${describeRecipients(event, after.recipients, staffNameOf)}.`)
  }
  if (JSON.stringify(Object.entries(before.field_map).sort()) !== JSON.stringify(Object.entries(after.fieldMap).sort())) lines.push('The template fields are filled differently.')
  return lines
}
