import type { EmailConnection, SaveEmailConnection, ZeptomailRegion } from '@/api/emailSetupApi'

/** What a template can be filled with. Each is matched to the template's own field name. */
export const MERGE_VARIABLES = [
  { value: 'name', label: 'Contact name' },
  { value: 'email', label: 'Contact email' },
  { value: 'phone', label: 'Contact phone' },
  { value: 'executive_name', label: 'Sender name' },
  { value: 'company_name', label: 'Company name' },
  // Only filled for meeting reminder emails.
  { value: 'meeting_date', label: 'Meeting date (reminders)' },
  { value: 'meeting_time', label: 'Meeting time (reminders)' },
  { value: 'meeting_link', label: 'Meeting link (reminders)' },
] as const

// Template fields that clearly mean one of those (compared ignoring capitals, spaces and underscores).
const FIELD_ALIASES: Record<string, string> = {
  name: 'name',
  username: 'name',
  customername: 'name',
  email: 'email',
  useremail: 'email',
  phone: 'phone',
  mobile: 'phone',
  usermobile: 'phone',
  executivename: 'executive_name',
  sendername: 'executive_name',
  companyname: 'company_name',
  businessname: 'company_name',
  brand: 'company_name',
  meetingdate: 'meeting_date',
  meetingtime: 'meeting_time',
  meetinglink: 'meeting_link',
  joinlink: 'meeting_link',
}

/** The value a template field most likely wants, or '' when unsure. */
export function guessSource(field: string): string {
  return FIELD_ALIASES[field.toLowerCase().replace(/[\s_]/g, '')] ?? ''
}

/**
 * What is saved with a template: { ourValue: templateField }, or { "=fixed text": templateField }.
 * `choice` says what fills each field; an empty choice leaves that field out.
 */
export function mappingValues(fields: string[], choice: (field: string) => string): Record<string, string> {
  return Object.fromEntries(fields.map((f) => [choice(f), f]).filter(([source]) => source))
}

export interface ConnectionForm {
  fromEmail: string
  fromName: string
  region: ZeptomailRegion
  alias: string
  clientId: string
}

export const formFromConnection = (c: EmailConnection | undefined): ConnectionForm => ({
  fromEmail: c?.from_email ?? '',
  fromName: c?.from_name ?? '',
  region: c?.region ?? 'in',
  alias: c?.mail_agent_alias ?? '',
  clientId: c?.oauth_client_id ?? '',
})

export interface SecretsTyped {
  sendToken: string
  clientSecret: string
  authCode: string
}

/**
 * Only what was typed is sent for the secrets. The Client ID and alias are sent again whenever they are filled in,
 * because the server switches the template list off, and removes its secrets, when the Client ID is missing.
 */
export function connectionPayload(form: ConnectionForm, typed: SecretsTyped): SaveEmailConnection {
  return {
    region: form.region,
    from_email: form.fromEmail.trim(),
    from_name: form.fromName.trim(),
    ...(typed.sendToken ? { send_token: typed.sendToken } : {}),
    ...(form.alias.trim() ? { mail_agent_alias: form.alias.trim() } : {}),
    ...(form.clientId.trim() ? { oauth_client_id: form.clientId.trim() } : {}),
    ...(form.clientId.trim() && typed.clientSecret ? { oauth_client_secret: typed.clientSecret } : {}),
    ...(form.clientId.trim() && typed.authCode ? { oauth_auth_code: typed.authCode } : {}),
  }
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** The first thing wrong with the form, or null. Mirrors what the server refuses. */
export function connectionProblem(form: ConnectionForm, typed: SecretsTyped, saved: EmailConnection | undefined): string | null {
  if (!EMAIL_PATTERN.test(form.fromEmail.trim())) return 'Enter a valid From email.'
  if (!form.fromName.trim()) return 'Enter the From name.'
  if (!saved?.configured && !typed.sendToken) return 'Enter the Send Mail token.'
  if (form.clientId.trim()) {
    if (!form.alias.trim()) return 'The mail agent alias is needed to list templates.'
    // A refresh token belongs to the client that issued it, so a new Client ID needs both secrets again.
    const newClient = form.clientId.trim() !== (saved?.oauth_client_id ?? '')
    if (newClient && (!typed.clientSecret || !typed.authCode)) return 'A new Client ID needs the Client secret and the Auth code too.'
  }
  return null
}

/** What changes for the whole business when these details are saved. */
export function changeSummary(form: ConnectionForm, typed: SecretsTyped, saved: EmailConnection): string[] {
  const lines: string[] = []
  if (form.fromEmail.trim() !== (saved.from_email ?? '')) lines.push(`Emails will come from ${form.fromEmail.trim()}, not ${saved.from_email}.`)
  if (form.fromName.trim() !== (saved.from_name ?? '')) lines.push(`The sender name changes to ${form.fromName.trim()}.`)
  if (form.region !== (saved.region ?? 'in')) lines.push(`The ZeptoMail region changes to zeptomail.${form.region}.`)
  if (typed.sendToken) lines.push('The Send Mail token is replaced.')
  if (!form.clientId.trim() && saved.oauth_client_id) lines.push('The template list is switched off and its saved secrets are removed.')
  else if (form.clientId.trim() !== (saved.oauth_client_id ?? '') || typed.clientSecret || typed.authCode) lines.push('The template list connection is changed.')
  return lines
}
