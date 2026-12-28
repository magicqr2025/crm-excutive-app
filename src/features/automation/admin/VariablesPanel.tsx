import { Building2, CircleDot, Filter, Mail, Package, Phone, Type, UserCog, UserRound, type LucideIcon } from 'lucide-react'

interface VariableSource {
  icon: LucideIcon
  name: string
  fills: string
  example: string
}

// The same list as orm-whatsapp's Variables tab; keep in step with the backend's variableValue (broadcasts.sender.js).
const PER_CONTACT: VariableSource[] = [
  { icon: UserRound, name: "Contact's name", fills: 'Their name in Contacts', example: 'Vijay' },
  { icon: Phone, name: 'Phone number', fills: 'Their WhatsApp number', example: '+91 98765 43210' },
  { icon: Mail, name: 'Email', fills: 'Their email in Contacts', example: 'vijay@example.com' },
  { icon: CircleDot, name: 'Lead status', fills: 'Their current status', example: 'Fresh' },
  { icon: UserCog, name: 'Owner (staff) name', fills: 'The staff member the lead is assigned to', example: 'Faiz' },
  { icon: Filter, name: 'Pipeline', fills: 'The pipeline(s) they are in', example: 'first camp' },
  { icon: Package, name: 'Products', fills: 'Products added to their lead', example: 'Smart Card, Review Booster' },
]

const SAME_FOR_EVERYONE: VariableSource[] = [
  { icon: Building2, name: 'Business name', fills: 'Your business, as set in your account', example: 'MagicBolt AI' },
  { icon: Type, name: 'Fixed text', fills: 'You type it when you create the campaign', example: '"Sunday"' },
]

function Group({ title, note, sources }: { title: string; note?: string; sources: VariableSource[] }) {
  return (
    <section className="space-y-2">
      <h3 className="text-[11.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{title}</h3>
      {note && <p className="text-[12px] text-[var(--text-muted)]">{note}</p>}
      <ul className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {sources.map((v) => (
          <li key={v.name} className="flex min-w-0 flex-col rounded-2xl bg-[var(--surface)] p-2.5 shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)]">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-strong)]">
              <v.icon size={15} aria-hidden />
            </span>
            <p className="mt-1.5 text-[13px] font-semibold leading-tight text-[var(--text-h)]">{v.name}</p>
            <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--text-muted)]">{v.fills}</p>
            <p className="mt-auto pt-1.5 text-[11.5px] text-[var(--accent-strong)] [overflow-wrap:anywhere]">e.g. {v.example}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** A guide to what a template's numbered slots can be filled with in a WhatsApp broadcast. */
export function VariablesPanel() {
  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)]">
        <p className="text-[12.5px] text-[var(--text)]">
          A template has numbered slots: <span className="font-mono">{'{{1}}'}</span>, <span className="font-mono">{'{{2}}'}</span>… When a WhatsApp broadcast is sent, each slot is filled from one of these.
        </p>
        <div className="mt-2.5 space-y-2 rounded-xl bg-[var(--surface-hover)] p-2.5">
          <div>
            <p className="text-[11px] text-[var(--text-muted)]">Template</p>
            <p className="font-mono text-[12px] text-[var(--text-h)]">Hi {'{{1}}'}, {'{{2}}'} will call you.</p>
          </div>
          <p className="text-[11.5px] text-[var(--text-muted)]">Slot 1 = Contact's name, Slot 2 = Owner name</p>
          <div className="ml-6 rounded-2xl rounded-br-sm bg-[var(--accent-bg)] px-3 py-2">
            <p className="text-[11px] text-[var(--text-muted)]">Vijay receives</p>
            <p className="text-[13px] font-semibold text-[var(--text-h)]">Hi Vijay, Faiz will call you.</p>
          </div>
        </div>
      </section>
      <Group title="Different for every contact" note={'From their contact and lead. If a contact has no value, the campaign’s "if empty" text is sent.'} sources={PER_CONTACT} />
      <Group title="Same for everyone" sources={SAME_FOR_EVERYONE} />
      <p className="text-[12px] text-[var(--text-muted)]">Your own custom fields aren't supported yet.</p>
    </div>
  )
}
