import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { ADD_ORDER, BUTTON_TEXT_MAX, CODE_MAX, MAX_BUTTONS, TYPES, urlHasVariable, validateButtons, type DraftButton, type TemplateButtonType } from './buttonRules'

let nextId = 0
const newButton = (type: TemplateButtonType): DraftButton => ({ id: `btn-${Date.now()}-${nextId++}`, type, text: '', url: '', example: '', phoneNumber: '', code: '' })

export function ButtonsEditor({ buttons, onChange, submitted }: { buttons: DraftButton[]; onChange: (next: DraftButton[]) => void; submitted: boolean }) {
  const errors = validateButtons(buttons, submitted)

  function add(type: TemplateButtonType) {
    // Placed with its own group (quick replies together, the rest together), so adding never breaks WhatsApp's order rule.
    const isQuick = type === 'QUICK_REPLY'
    let after = -1
    buttons.forEach((b, i) => {
      if ((b.type === 'QUICK_REPLY') === isQuick) after = i
    })
    const next = [...buttons]
    next.splice(after === -1 ? next.length : after + 1, 0, newButton(type))
    onChange(next)
  }
  const update = (id: string, patch: Partial<DraftButton>) => onChange(buttons.map((b) => (b.id === id ? { ...b, ...patch } : b)))
  function move(index: number, by: -1 | 1) {
    const next = [...buttons]
    const [item] = next.splice(index, 1)
    next.splice(index + by, 0, item)
    onChange(next)
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ADD_ORDER.map((type) => {
          const count = buttons.filter((b) => b.type === type).length
          return (
            <Button key={type} type="button" variant="secondary" className="h-11 justify-center gap-1 rounded-full border-dashed px-2 text-[12.5px]" onClick={() => add(type)} disabled={buttons.length >= MAX_BUTTONS || count >= TYPES[type].limit}>
              <Plus size={13} /> {TYPES[type].addLabel}
            </Button>
          )
        })}
      </div>
      <p className="text-[12px] text-[var(--text-muted)]">
        Up to {MAX_BUTTONS} buttons ({buttons.length} used): 2 website, 1 phone, 1 code. With more than 3, WhatsApp shows 2 and “See all options”.
      </p>

      {buttons.map((b, i) => {
        const meta = TYPES[b.type]
        const e = errors.fields[b.id] ?? {}
        return (
          <div key={b.id} className="space-y-3 rounded-2xl border border-[var(--accent-border)] p-3">
            <div className="flex items-center gap-1">
              <meta.icon size={15} aria-hidden className="shrink-0 text-[var(--accent-strong)]" />
              <span className="mr-auto min-w-0 truncate text-[13px] font-semibold text-[var(--text-h)]">{meta.label}</span>
              <Button type="button" variant="ghost" className="h-10 w-10 justify-center p-0" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move button ${i + 1} up`}>
                <ArrowUp size={15} />
              </Button>
              <Button type="button" variant="ghost" className="h-10 w-10 justify-center p-0" onClick={() => move(i, 1)} disabled={i === buttons.length - 1} aria-label={`Move button ${i + 1} down`}>
                <ArrowDown size={15} />
              </Button>
              <Button type="button" variant="ghost" className="h-10 w-10 justify-center p-0 text-[var(--error)]" onClick={() => onChange(buttons.filter((x) => x.id !== b.id))} aria-label={`Remove button ${i + 1}`}>
                <X size={16} />
              </Button>
            </div>
            {b.type !== 'COPY_CODE' && (
              <Field label="Button text *" error={e.text} hint={`${b.text.trim().length}/${BUTTON_TEXT_MAX}`}>
                <Input value={b.text} onChange={(ev) => update(b.id, { text: ev.target.value })} className="h-11 rounded-xl" />
              </Field>
            )}
            {b.type === 'URL' && (
              <Field label="Link *" error={e.url} hint="Add {{1}} at the very end for a link that changes per customer.">
                <Input value={b.url} onChange={(ev) => update(b.id, { url: ev.target.value })} placeholder="https://example.com" autoCapitalize="none" className="h-11 rounded-xl" />
              </Field>
            )}
            {b.type === 'URL' && urlHasVariable(b.url) && (
              <Field label="Example for {{1}} *" error={e.example}>
                <Input value={b.example} onChange={(ev) => update(b.id, { example: ev.target.value })} className="h-11 rounded-xl" />
              </Field>
            )}
            {b.type === 'PHONE_NUMBER' && (
              <Field label="Phone number *" error={e.phoneNumber} hint="With country code, e.g. +919876543210">
                <Input value={b.phoneNumber} onChange={(ev) => update(b.id, { phoneNumber: ev.target.value })} inputMode="tel" className="h-11 rounded-xl" />
              </Field>
            )}
            {b.type === 'COPY_CODE' && (
              <Field label="Offer code *" error={e.code} hint={`${b.code.trim().length}/${CODE_MAX} · shown as a “Copy offer code” button`}>
                <Input value={b.code} onChange={(ev) => update(b.id, { code: ev.target.value })} className="h-11 rounded-xl" />
              </Field>
            )}
          </div>
        )
      })}

      {errors.general.map((message) => (
        <p key={message} role="alert" className="text-[12.5px] text-[var(--error)]">
          {message}
        </p>
      ))}
    </div>
  )
}
