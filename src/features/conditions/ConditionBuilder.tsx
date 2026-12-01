import { useState } from 'react'
import { ChevronDown, Plus, Trash2, X } from 'lucide-react'
import { useLeadFlags } from '@/api/queries'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { chipClass } from '@/features/reports/reportStyles'
import { SELECT_CLASSES } from '@/features/team/teamUtils'
import { CONDITION_FIELDS, emptyValue, fieldOf, MAX_RULES, newRule, opOf, ruleProblem, type ConditionField, type ConditionRule, type ConditionSpec, type FieldGroup } from './conditionCatalog'
import { useConditionChoices, type ChoiceList } from './useConditionChoices'

const GROUPS: FieldGroup[] = ['Lead', 'Contact', 'WhatsApp']

interface ConditionBuilderProps {
  value: ConditionSpec
  onChange: (spec: ConditionSpec) => void
  emptyText: string
  addLabel: string
  /** Point out unfinished conditions (once Save has been pressed). */
  showProblems: boolean
  /** Fields that make no sense here. One already saved stays visible. */
  hideFields?: string[]
}

/** A list of conditions, and whether all of them or any one of them has to hold. */
export function ConditionBuilder({ value, onChange, emptyText, addLabel, showProblems, hideFields = [] }: ConditionBuilderProps) {
  const choices = useConditionChoices()
  const setRule = (index: number, rule: ConditionRule) => onChange({ ...value, rules: value.rules.map((r, i) => (i === index ? rule : r)) })

  return (
    <div className="space-y-2.5">
      {value.rules.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="How conditions combine">
          {(
            [
              ['all', 'All must be true'],
              ['any', 'Any one is enough'],
            ] as const
          ).map(([match, label]) => (
            <button key={match} type="button" aria-pressed={value.match === match} onClick={() => onChange({ ...value, match })} className={chipClass(value.match === match)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {value.rules.length === 0 && <p className="rounded-xl border border-dashed border-[var(--border)] px-3 py-3 text-center text-[12.5px] text-[var(--text-muted)]">{emptyText}</p>}

      <ol className="space-y-2">
        {value.rules.map((rule, index) => {
          const field = fieldOf(rule)
          const chosen = opOf(rule)
          const problem = showProblems ? ruleProblem(rule) : null
          return (
            <li key={index}>
              {index > 0 && <p className="py-1 text-center text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{value.match === 'any' ? 'or' : 'and'}</p>}
              <div className="space-y-2 rounded-xl p-3 ring-1 ring-[var(--border)]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12.5px] font-semibold text-[var(--text-h)]">Condition {index + 1}</p>
                  <button
                    type="button"
                    onClick={() => onChange({ ...value, rules: value.rules.filter((_, i) => i !== index) })}
                    aria-label={`Remove condition ${index + 1}`}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--error)]"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <select
                  value={rule.field}
                  onChange={(e) => {
                    const next = CONDITION_FIELDS.find((f) => f.key === e.target.value)
                    if (next) setRule(index, newRule(next))
                  }}
                  aria-label={`Condition ${index + 1}: what to check`}
                  className={`${SELECT_CLASSES} h-11 w-full`}
                >
                  {!field && <option value={rule.field}>{rule.field}</option>}
                  {GROUPS.map((group) => (
                    <optgroup key={group} label={group}>
                      {CONDITION_FIELDS.filter((f) => f.group === group && (!hideFields.includes(f.key) || f.key === rule.field)).map((f) => (
                        <option key={f.key} value={f.key}>
                          {f.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                {field && (
                  <select
                    value={rule.op}
                    onChange={(e) => {
                      const next = field.ops.find((o) => o.value === e.target.value)
                      // The value is kept when the new comparison takes the same kind (any of → none of).
                      if (next) setRule(index, { field: rule.field, op: next.value, value: next.kind === chosen?.kind ? rule.value : emptyValue(next.kind) })
                    }}
                    aria-label={`Condition ${index + 1}: how to compare`}
                    className={`${SELECT_CLASSES} h-11 w-full`}
                  >
                    {field.ops.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                )}
                {field && chosen && (
                  <ValueField field={field} rule={rule} choices={field.source ? choices[field.source] : undefined} onChange={(next) => setRule(index, { ...rule, value: next })} />
                )}
                {problem && (
                  <p role="alert" className="text-[12.5px] text-[var(--error)]">
                    {problem}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      {value.rules.length < MAX_RULES && (
        <Button type="button" variant="secondary" className="h-11 w-full justify-center gap-1.5" onClick={() => onChange({ ...value, rules: [...value.rules, newRule()] })}>
          <Plus size={15} /> {addLabel}
        </Button>
      )}
    </div>
  )
}

function ValueField({ field, rule, choices, onChange }: { field: ConditionField; rule: ConditionRule; choices: ChoiceList | undefined; onChange: (value: ConditionRule['value']) => void }) {
  const chosen = opOf(rule)!
  const selected = Array.isArray(rule.value) ? rule.value : []

  if (chosen.kind === 'none') return null
  if (chosen.kind === 'number') {
    return (
      <label className="flex items-center gap-2">
        <Input type="number" inputMode="numeric" min={0} value={typeof rule.value === 'number' ? rule.value : ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} className="h-11" />
        <span className="shrink-0 text-[13px] text-[var(--text-muted)]">{chosen.unit}</span>
      </label>
    )
  }
  if (chosen.kind === 'flag') return <FlagField value={typeof rule.value === 'string' ? rule.value : ''} onChange={onChange} />
  if (chosen.kind === 'free') return <TypedList noun={field.noun ?? 'value'} values={selected} onChange={onChange} />
  return <ConditionPicker title={field.label} choices={choices ?? { options: [], loading: false, failed: false }} selected={selected} onChange={onChange} />
}

function FlagField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { data: flags = [], isError } = useLeadFlags()
  // A rule saved with an original key shows as that flag.
  const shown = flags.find((f) => String(f.id) === value || (f.key !== null && f.key === value))
  return (
    <>
      <select value={shown ? String(shown.id) : value} onChange={(e) => onChange(e.target.value)} aria-label="Flag" className={`${SELECT_CLASSES} h-11 w-full`}>
        <option value="">Choose a flag</option>
        {value && !shown && <option value={value}>A flag that isn't in the list</option>}
        {flags
          .filter((f) => f.active || f === shown)
          .map((f) => (
            <option key={f.id} value={String(f.id)}>
              {f.name}
              {f.active ? '' : ' (off)'}
            </option>
          ))}
      </select>
      {isError && <p className="text-[12.5px] text-[var(--error)]">Couldn't load the flags.</p>}
    </>
  )
}

/** A short typed list, such as lead sources or country codes. */
function TypedList({ noun, values, onChange }: { noun: string; values: string[]; onChange: (values: string[]) => void }) {
  const [typed, setTyped] = useState('')
  const add = () => {
    const next = typed.trim()
    if (!next) return
    if (!values.some((v) => v.toLowerCase() === next.toLowerCase())) onChange([...values, next])
    setTyped('')
  }
  return (
    <div className="space-y-2">
      {values.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {values.map((v) => (
            <li key={v} className="flex items-center gap-1 rounded-lg bg-[var(--surface-hover)] py-1 pl-2.5 pr-1 text-[13px] text-[var(--text-h)]">
              <span className="break-all">{v}</span>
              <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={`Remove ${v}`} className="flex h-8 w-8 items-center justify-center rounded-md">
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          // Typed text counts even if Add wasn't pressed.
          onBlur={add}
          maxLength={200}
          placeholder={`Type a ${noun}`}
          aria-label={`Type a ${noun}`}
          className="h-11"
        />
        <Button type="button" variant="secondary" className="h-11 shrink-0" onClick={add} disabled={!typed.trim()}>
          Add
        </Button>
      </div>
    </div>
  )
}

/** Tick any number of items from a searchable list. */
export function ConditionPicker({ title, choices, selected, onChange }: { title: string; choices: ChoiceList; selected: string[]; onChange: (values: string[]) => void }) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const nameOf = (value: string) => choices.options.find((o) => o.value === value)?.label ?? (choices.loading ? '…' : 'Not in the list')
  // A saved choice that is no longer offered stays listed, so it can be unticked.
  const all = [...choices.options, ...selected.filter((v) => !choices.options.some((o) => o.value === v)).map((v) => ({ value: v, label: `Not in the list (${v})` }))]
  const term = search.trim().toLowerCase()
  const visible = all.filter((o) => !term || o.label.toLowerCase().includes(term))
  const toggle = (value: string) => onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value])

  return (
    <>
      <Button type="button" variant="secondary" className="h-auto min-h-11 w-full justify-between gap-2 whitespace-normal py-2 text-left" onClick={() => setOpen(true)}>
        <span className="min-w-0 break-words">{selected.length ? selected.map(nameOf).join(', ') : 'Choose…'}</span>
        <ChevronDown size={15} className="shrink-0" />
      </Button>
      {open && (
        <Dialog open onClose={() => setOpen(false)}>
          <Dialog.Header>
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.CloseButton onClose={() => setOpen(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-2">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" aria-label="Search" className="h-11" />
            {choices.failed && <p className="text-[13px] text-[var(--error)]">Couldn't load the list.</p>}
            <ul className="rounded-xl ring-1 ring-[var(--border)]">
              {visible.length === 0 && <li className="px-3 py-3 text-[13px] text-[var(--text-muted)]">{choices.loading ? 'Loading…' : 'Nothing found.'}</li>}
              {visible.map((o) => (
                <li key={o.value}>
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-[var(--surface-hover)]">
                    <input type="checkbox" checked={selected.includes(o.value)} onChange={() => toggle(o.value)} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
                    <span className="min-w-0 break-words text-[14px] text-[var(--text-h)]">{o.label}</span>
                  </label>
                </li>
              ))}
            </ul>
          </Dialog.Body>
          <Dialog.Footer>
            <Button type="button" variant="secondary" className="mr-auto" onClick={() => onChange([])} disabled={selected.length === 0}>
              Clear
            </Button>
            <Button type="button" onClick={() => setOpen(false)}>
              Done
            </Button>
          </Dialog.Footer>
        </Dialog>
      )}
    </>
  )
}
