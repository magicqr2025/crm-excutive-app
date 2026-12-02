import type { Purpose, SavePurpose, VariableSource, VariableSpec, VoiceLanguage } from '@/api/voiceSettingsApi'

export const SARVAM_DASHBOARD = 'https://indus.sarvam.ai/samvaad'
export const CONFIRM_WORD = 'DISCONNECT'
export const typedOk = (typed: string) => typed.trim().toUpperCase() === CONFIRM_WORD

export const VARIABLE_SOURCES: { value: VariableSource; label: string }[] = [
  { value: 'contact.name', label: 'Contact name' },
  { value: 'contact.first_name', label: 'Contact first name' },
  { value: 'contact.phone', label: 'Contact phone' },
  { value: 'contact.email', label: 'Contact email' },
  { value: 'lead.status', label: 'Lead status' },
  { value: 'business.name', label: 'Business name' },
  { value: 'fixed', label: 'Fixed text' },
]

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

/** The result link carries a secret, so it is shown with its middle hidden. Copy gives the whole link. */
export function maskLink(url: string): string {
  const i = url.lastIndexOf('/')
  const secret = url.slice(i + 1)
  return secret.length > 10 ? `${url.slice(0, i + 1)}${secret.slice(0, 4)}…${secret.slice(-4)}` : url
}

// ---- A call purpose ----

export interface VariableRow {
  key: string
  source: VariableSource
  value: string
  fallback: string
}

export interface PurposeForm {
  name: string
  description: string
  appId: string
  appVersion: string
  connectionId: string
  phone: string
  language: VoiceLanguage | ''
  rows: VariableRow[]
  active: boolean
}

export const rowsFromMap = (map: Record<string, VariableSpec>): VariableRow[] => Object.entries(map).map(([key, s]) => ({ key, source: s.source, value: s.value ?? '', fallback: s.fallback ?? '' }))

export const emptyForm = (): PurposeForm => ({ name: '', description: '', appId: '', appVersion: '1', connectionId: '', phone: '', language: '', rows: [], active: true })

export const formFromPurpose = (p: Purpose): PurposeForm => ({
  name: p.name,
  description: p.description ?? '',
  appId: p.app_id,
  appVersion: String(p.app_version),
  connectionId: p.connection_id,
  phone: p.agent_phone_number,
  language: p.language ?? '',
  rows: rowsFromMap(p.variable_map),
  active: p.is_active,
})

/** Spaces and dashes are dropped: the number goes to Sarvam in international form. */
export const cleanPhone = (phone: string) => phone.replace(/[\s-]/g, '')
export const PHONE_PATTERN = /^\+\d{7,15}$/

export function purposeProblem(f: PurposeForm): string | null {
  if (!f.name.trim()) return 'Give the purpose a name.'
  if (!f.appId.trim()) return 'Enter the Sarvam agent ID.'
  if (!f.connectionId.trim()) return 'Enter the telephony connection ID.'
  if (!PHONE_PATTERN.test(cleanPhone(f.phone))) return 'Enter the agent’s phone number in international form, for example +919876543210.'
  const version = Number(f.appVersion)
  if (!Number.isInteger(version) || version < 1) return 'The version must be a whole number, 1 or more.'
  const keys = f.rows.map((r) => r.key.trim())
  if (keys.some((k) => !k)) return 'Every variable needs the name the agent uses for it.'
  if (new Set(keys).size !== keys.length) return 'Two variables have the same name.'
  if (f.rows.some((r) => r.source === 'fixed' && !r.value.trim())) return 'A fixed-text variable needs its text.'
  return null
}

/**
 * The whole purpose, always: the server fills in defaults for anything left out, which would erase the after-call
 * rules and variables and switch the purpose back on. The rules are passed through exactly as they were read.
 */
export function purposeBody(f: PurposeForm, existing: Purpose | null): SavePurpose {
  const variable_map: Record<string, VariableSpec> = {}
  for (const r of f.rows) {
    variable_map[r.key.trim()] = { source: r.source, ...(r.source === 'fixed' ? { value: r.value.trim() } : {}), ...(r.fallback.trim() ? { fallback: r.fallback.trim() } : {}) }
  }
  return {
    name: f.name.trim(),
    description: f.description.trim() || null,
    app_id: f.appId.trim(),
    app_version: Number(f.appVersion),
    connection_id: f.connectionId.trim(),
    agent_phone_number: cleanPhone(f.phone),
    language: f.language || null,
    variable_map,
    outcome_rules: existing?.outcome_rules ?? { rules: [] },
    is_active: f.active,
  }
}

/** The body for a plain on or off switch: everything else exactly as saved. */
export function switchBody(p: Purpose, active: boolean): SavePurpose {
  return {
    name: p.name,
    description: p.description,
    app_id: p.app_id,
    app_version: p.app_version,
    connection_id: p.connection_id,
    agent_phone_number: p.agent_phone_number,
    language: p.language,
    variable_map: p.variable_map,
    outcome_rules: p.outcome_rules,
    is_active: active,
  }
}

/** What changes in a purpose that is switched on, for the confirm box. */
export function purposeChanges(before: Purpose, after: SavePurpose): string[] {
  const lines: string[] = []
  if (before.name !== after.name) lines.push(`The name changes to ${after.name}.`)
  if (before.app_id !== after.app_id || before.app_version !== after.app_version) lines.push('A different Sarvam agent or version places the calls.')
  if (before.connection_id !== after.connection_id || before.agent_phone_number !== after.agent_phone_number) lines.push('Calls go out through a different connection or number.')
  if ((before.language ?? null) !== after.language) lines.push(`The opening language is ${after.language ?? 'the agent default'}.`)
  if (JSON.stringify(before.variable_map) !== JSON.stringify(after.variable_map)) lines.push('The agent’s variables are filled differently.')
  if ((before.description ?? null) !== after.description) lines.push('The description changes.')
  return lines
}

export const ruleSummary = (p: Purpose) => {
  const rules = p.outcome_rules.rules
  const on = rules.filter((r) => r.enabled !== false).length
  return rules.length === 0 ? 'No after-call rules' : `${on} of ${rules.length} after-call rule${rules.length === 1 ? '' : 's'} on`
}
