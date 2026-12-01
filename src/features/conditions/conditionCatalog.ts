// The one condition language shared by a sequence's "also stop when" rules and its automatic rules. Mirrors
// crmbackend's src/modules/leadFilters/filters.js and orm-whatsapp's filterCatalog.ts: keep them in step.

export const MAX_RULES = 20
const MAX_VALUES = 100
const MAX_VALUE_LENGTH = 200
const MAX_NUMBER = 100000

export type ValueKind = 'none' | 'ids' | 'names' | 'free' | 'number' | 'flag'
export type ChoiceSource = 'statuses' | 'stages' | 'campaigns' | 'staff' | 'products' | 'groups' | 'labels'
export type FieldGroup = 'Lead' | 'Contact' | 'WhatsApp'

export interface ConditionOp {
  value: string
  label: string
  kind: ValueKind
  /** Shown after a number box ("hours", "days"). */
  unit?: string
}

export interface ConditionField {
  key: string
  label: string
  group: FieldGroup
  /** Where the choices of an `ids` / `names` value come from. */
  source?: ChoiceSource
  /** What a typed list is a list of ("country code"). */
  noun?: string
  ops: ConditionOp[]
}

export interface ConditionRule {
  field: string
  op: string
  value?: string[] | number | string | null
}

export interface ConditionSpec {
  match: 'all' | 'any'
  rules: ConditionRule[]
}

export const NO_CONDITIONS: ConditionSpec = { match: 'all', rules: [] }

/** The four original flags: rules saved before flags became editable still hold these keys. */
const ORIGINAL_FLAGS = ['need_attention', 'feature_requirement', 'special_meeting', 'premium_client']

const op = (value: string, label: string, kind: ValueKind, unit?: string): ConditionOp => ({ value, label, kind, unit })
const yesNo = (yes: string, no: string) => [op('yes', yes, 'none'), op('no', no, 'none')]
const lessMore = (unit: string, less: string, more: string) => [op('less_than', less, 'number', unit), op('more_than', more, 'number', unit)]
const ids = (any: string, anyLabel: string, none: string, noneLabel: string) => [op(any, anyLabel, 'ids'), op(none, noneLabel, 'ids')]

export const CONDITION_FIELDS: ConditionField[] = [
  { key: 'label', label: 'Label', group: 'Lead', source: 'labels', ops: [op('has_any', 'has any of', 'names'), op('has_all', 'has all of', 'names'), op('has_none', 'has none of', 'names')] },
  { key: 'lead_status', label: 'Lead status', group: 'Lead', source: 'statuses', ops: ids('is_any', 'is any of', 'is_none', 'is none of') },
  { key: 'lead_stage', label: 'Lead stage', group: 'Lead', source: 'stages', ops: ids('is_any', 'is any of', 'is_none', 'is none of') },
  { key: 'has_lead', label: 'Lead', group: 'Lead', ops: yesNo('exists', 'does not exist yet') },
  { key: 'campaign', label: 'Lead campaign', group: 'Lead', source: 'campaigns', ops: ids('in_any', 'is in any of', 'in_none', 'is in none of') },
  {
    key: 'assigned_to',
    label: 'Assigned to',
    group: 'Lead',
    source: 'staff',
    ops: [...ids('is_any', 'is any of', 'is_none', 'is none of'), op('unassigned', 'is nobody (unassigned)', 'none'), op('assigned', 'is somebody', 'none')],
  },
  { key: 'product', label: 'Product', group: 'Lead', source: 'products', ops: ids('has_any', 'has any of', 'has_none', 'has none of') },
  { key: 'group', label: 'Group', group: 'Lead', source: 'groups', ops: ids('in_any', 'is in any of', 'in_none', 'is in none of') },
  { key: 'source', label: 'Lead source', group: 'Lead', noun: 'source', ops: [op('is_any', 'is any of', 'free'), op('is_none', 'is none of', 'free')] },
  { key: 'flag', label: 'Flag', group: 'Lead', ops: [op('is_set', 'is on:', 'flag'), op('is_not_set', 'is off:', 'flag')] },
  { key: 'lead_age_days', label: 'Lead created', group: 'Lead', ops: lessMore('days ago', 'less than', 'more than') },
  {
    key: 'followup',
    label: 'Follow-up',
    group: 'Lead',
    ops: [op('has_open', 'has an open follow-up', 'none'), op('no_open', 'has no open follow-up', 'none'), op('overdue', 'has an overdue follow-up', 'none')],
  },
  { key: 'country_code', label: 'Country code', group: 'Contact', noun: 'country code', ops: [op('is_any', 'is any of', 'free'), op('is_none', 'is none of', 'free')] },
  { key: 'contact_age_days', label: 'Contact added', group: 'Contact', ops: lessMore('days ago', 'less than', 'more than') },
  { key: 'has_deal', label: 'Deal', group: 'Contact', ops: yesNo('exists', 'does not exist') },
  { key: 'has_payment', label: 'Payment', group: 'Contact', ops: yesNo('exists', 'does not exist') },
  { key: 'has_meeting', label: 'Meeting', group: 'Contact', ops: yesNo('exists', 'does not exist') },
  {
    key: 'last_customer_message',
    label: "Customer's last message",
    group: 'WhatsApp',
    ops: [op('within_hours', 'was within the last', 'number', 'hours'), op('older_than_hours', 'was more than', 'number', 'hours ago'), op('never', 'never came', 'none')],
  },
  { key: 'idle_days', label: 'No messages either way', group: 'WhatsApp', ops: [op('at_least', 'for at least', 'number', 'days')] },
  { key: 'window_open', label: '24-hour reply window', group: 'WhatsApp', ops: yesNo('is open (free text allowed)', 'has closed (templates only)') },
  { key: 'replied_since_start', label: 'Customer reply since joining', group: 'WhatsApp', ops: yesNo('has written back', 'has not written back') },
]

export const fieldOf = (rule: ConditionRule) => CONDITION_FIELDS.find((f) => f.key === rule.field)
export const opOf = (rule: ConditionRule) => fieldOf(rule)?.ops.find((o) => o.value === rule.op)

export function emptyValue(kind: ValueKind): ConditionRule['value'] {
  if (kind === 'ids' || kind === 'names' || kind === 'free') return []
  if (kind === 'number') return 1
  return kind === 'flag' ? '' : null
}

export function newRule(field: ConditionField = CONDITION_FIELDS[0]): ConditionRule {
  const first = field.ops[0]
  return { field: field.key, op: first.value, value: emptyValue(first.kind) }
}

/** Why a condition can't be saved yet, or null. */
export function ruleProblem(rule: ConditionRule): string | null {
  const field = fieldOf(rule)
  const chosen = opOf(rule)
  if (!field || !chosen) return "This condition isn't known here. Remove it, or change it in the admin web app."
  const v = rule.value
  if (chosen.kind === 'ids' || chosen.kind === 'names' || chosen.kind === 'free') {
    if (!Array.isArray(v) || v.length === 0) return `Choose at least one value for “${field.label}”.`
    if (v.length > MAX_VALUES) return `Choose at most ${MAX_VALUES} values.`
    if (v.some((x) => x.length > MAX_VALUE_LENGTH)) return 'One value is too long.'
  }
  if (chosen.kind === 'number' && !(typeof v === 'number' && v >= 0 && v <= MAX_NUMBER)) return `Enter a number for “${field.label}”.`
  if (chosen.kind === 'flag' && !(typeof v === 'string' && (ORIGINAL_FLAGS.includes(v) || /^\d+$/.test(v)))) return 'Choose a flag.'
  return null
}

export function specProblem(spec: ConditionSpec): string | null {
  if (spec.rules.length > MAX_RULES) return `At most ${MAX_RULES} conditions.`
  return spec.rules.map(ruleProblem).find(Boolean) ?? null
}

/** Two specs with the same meaning give the same text, however their keys were ordered when saved. */
export const specSignature = (spec: ConditionSpec) =>
  spec.rules.length ? JSON.stringify([spec.rules.length > 1 ? spec.match : 'all', spec.rules.map((r) => [r.field, r.op, r.value ?? null])]) : ''

const ABSENCE_OPS = ['has_none', 'is_none', 'in_none', 'no', 'never', 'no_open', 'is_not_set']
/** "Does not have …" holds for most people, so it deserves a warning where a match removes or adds someone. */
export const isBroadRule = (rule: ConditionRule) => ABSENCE_OPS.includes(rule.op)

/** One condition in words; saved ids are shown as a count. */
export function ruleText(rule: ConditionRule): string {
  const field = fieldOf(rule)
  const chosen = opOf(rule)
  if (!field || !chosen) return 'A condition this app doesn’t know'
  let value = ''
  if (Array.isArray(rule.value)) value = chosen.kind === 'ids' ? `${rule.value.length} selected` : rule.value.join(', ')
  else if (typeof rule.value === 'number') value = `${rule.value} ${chosen.unit ?? ''}`.trim()
  else if (chosen.kind === 'flag') value = 'the chosen flag'
  return [field.label, chosen.label, value].filter(Boolean).join(' ')
}
