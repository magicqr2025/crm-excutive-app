// An automatic rule's form: what it checks, what must be filled in, what an edit changes, and how risky saving it
// is. The same rules as orm-whatsapp; the server checks them again.
import { NO_CONDITIONS, specProblem, specSignature, type ConditionSpec } from '../../conditions/conditionCatalog.ts'

export type RuleEvent = 'label_added' | 'status_set' | 'lead_created' | 'idle'

export const RULE_EVENTS: { value: RuleEvent; label: string; hint: string }[] = [
  { value: 'label_added', label: 'A label is added to a lead', hint: 'By staff, an automation or an import.' },
  { value: 'status_set', label: 'A lead gets a status', hint: 'For example, move to “Contacted” and the follow-up starts on its own.' },
  { value: 'lead_created', label: 'A new lead is created', hint: 'Every new lead. Narrow it with the conditions below.' },
  { value: 'idle', label: 'The customer goes quiet', hint: 'No message either way for a number of days.' },
]

export const MAX_IDLE_DAYS = 365

export interface SavedRule {
  name: string
  event: RuleEvent
  labelNames: string[]
  statusIds: string[]
  idleDays: number | null
  filters: ConditionSpec | null
  includeExisting: boolean
  enabled: boolean
}

export interface RuleForm {
  name: string
  event: RuleEvent
  labelNames: string[]
  statusIds: string[]
  idleDays: string
  filters: ConditionSpec
  includeExisting: boolean
  enabled: boolean
}

/** A new rule starts switched off, so nobody joins until it is deliberately switched on. */
export const emptyRule = (): RuleForm => ({
  name: '',
  event: 'label_added',
  labelNames: [],
  statusIds: [],
  idleDays: '7',
  filters: NO_CONDITIONS,
  includeExisting: false,
  enabled: false,
})

export const formFromRule = (rule: SavedRule): RuleForm => ({
  name: rule.name,
  event: rule.event,
  labelNames: rule.labelNames,
  statusIds: rule.statusIds,
  idleDays: String(rule.idleDays ?? 7),
  filters: rule.filters ?? NO_CONDITIONS,
  includeExisting: rule.includeExisting,
  enabled: rule.enabled,
})

const idleDaysOf = (form: RuleForm) => (/^\d+$/.test(form.idleDays.trim()) && Number(form.idleDays) >= 1 && Number(form.idleDays) <= MAX_IDLE_DAYS ? Number(form.idleDays) : null)

/** What is wrong with the part that decides who matches. */
export function matchProblem(form: RuleForm): string | null {
  if (form.event === 'label_added' && form.labelNames.length === 0) return 'Choose at least one label.'
  if (form.event === 'status_set' && form.statusIds.length === 0) return 'Choose at least one lead status.'
  if (form.event === 'idle' && idleDaysOf(form) === null) return `Enter the days of silence, from 1 to ${MAX_IDLE_DAYS}.`
  return null
}

export interface RuleMatchInput {
  event: RuleEvent
  labelNames?: string[]
  statusIds?: string[]
  idleDays?: number
  filters: ConditionSpec | null
}

const eventValues = (form: RuleForm) => ({
  ...(form.event === 'label_added' ? { labelNames: form.labelNames } : {}),
  ...(form.event === 'status_set' ? { statusIds: form.statusIds } : {}),
  ...(form.event === 'idle' ? { idleDays: idleDaysOf(form) ?? undefined } : {}),
})
const filtersOf = (form: RuleForm) => (form.filters.rules.length ? form.filters : null)

export const matchInput = (form: RuleForm): RuleMatchInput => ({ event: form.event, ...eventValues(form), filters: filtersOf(form) })

export interface RuleInput extends RuleMatchInput {
  name: string
  includeExisting: boolean
  enabled: boolean
}

export const ruleInput = (form: RuleForm): RuleInput => ({ name: form.name.trim(), ...matchInput(form), includeExisting: form.includeExisting, enabled: form.enabled })

export interface RuleChanges {
  name?: string
  labelNames?: string[]
  statusIds?: string[]
  idleDays?: number
  filters?: ConditionSpec | null
  includeExisting?: boolean
  enabled?: boolean
}

const sorted = (list: string[]) => JSON.stringify([...list].sort())
const eventSignature = (form: RuleForm) =>
  form.event === 'label_added' ? sorted(form.labelNames) : form.event === 'status_set' ? sorted(form.statusIds) : form.event === 'idle' ? String(idleDaysOf(form) ?? form.idleDays) : ''

/** Only what differs. The event of a saved rule can't change. */
export function ruleChanges(start: RuleForm, now: RuleForm): RuleChanges {
  return {
    ...(now.name.trim() !== start.name.trim() ? { name: now.name.trim() } : {}),
    ...(eventSignature(now) !== eventSignature(start) ? eventValues(now) : {}),
    ...(specSignature(now.filters) !== specSignature(start.filters) ? { filters: filtersOf(now) } : {}),
    ...(now.includeExisting !== start.includeExisting ? { includeExisting: now.includeExisting } : {}),
    ...(now.enabled !== start.enabled ? { enabled: now.enabled } : {}),
  }
}

export function formProblem(form: RuleForm, start: RuleForm | null): string | null {
  if (!form.name.trim()) return 'Give the rule a name.'
  const match = matchProblem(form)
  if (match) return match
  // Saved conditions are left alone unless changed, so only changed ones have to be complete.
  return !start || specSignature(form.filters) !== specSignature(start.filters) ? specProblem(form.filters) : null
}

/**
 * Whom a save can add, or null when it can't add anyone new.
 *  - existing: everyone who matches today joins.
 *  - since: a running rule is changed. The server keeps its old start date, so whoever it happened to since then joins.
 *  - fromNow: a rule is switched on and only counts what happens from now.
 */
export type JoinRisk = 'existing' | 'since' | 'fromNow'

export function joinRisk(start: RuleForm | null, now: RuleForm): JoinRisk | null {
  if (!now.enabled) return null
  const switchingOn = !start?.enabled
  if (!switchingOn) {
    const changes = ruleChanges(start!, now)
    if (Object.keys(changes).every((key) => key === 'name')) return null
  }
  if (now.includeExisting) return 'existing'
  return switchingOn ? 'fromNow' : 'since'
}

/**
 * Whether the number has to be typed. A status rule needs it even "from now": a lead that already has the status
 * joins as soon as anything about it is updated.
 */
export const needsTyping = (risk: JoinRisk, event: RuleEvent) => risk !== 'fromNow' || event === 'status_set'
