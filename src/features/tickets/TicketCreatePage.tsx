import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Bug, Check, FileText, Lightbulb, Paperclip, Sparkles, Tag, User } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { ContactPicker } from '@/components/ui/ContactPicker'
import { Input, Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { useCreateTicket, useTicketMasters } from '@/api/queries'
import type { CrmContact } from '@/api/crmApi'
import type { TicketType } from '@/api/ticketsApi'
import { cn } from '@/lib/utils'
import { FormSection } from '@/features/meetings/MeetingCreateForm'
import { AttachmentPicker } from './TicketAttachments'
import { ChoiceField } from './ChoiceField'
import { TICKET_TYPE_OPTIONS } from './ticketUi'

const TYPE_ICONS = { issue: AlertTriangle, error: Bug, feature_request: Sparkles, suggestion: Lightbulb }
// One colour per type, so they can be told apart at a glance.
const TYPE_COLORS = { issue: '#d97706', error: '#dc2626', feature_request: '#2563eb', suggestion: '#059669' }

/** Raise a ticket: what it is about, a subject, category, details, an optional customer and attachments. */
export function TicketCreatePage() {
  const navigate = useNavigate()
  const { show } = useToast()
  const { data: categories = [] } = useTicketMasters('categories')
  const { data: products = [] } = useTicketMasters('products')
  const create = useCreateTicket()

  const [ticketType, setTicketType] = useState<TicketType>('issue')
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [productId, setProductId] = useState('')
  const [contact, setContact] = useState<CrmContact | null>(null)
  const [files, setFiles] = useState<File[]>([])

  const valid = subject.trim() !== '' && description.trim() !== '' && categoryId !== ''

  function submit() {
    if (!valid || create.isPending) return
    create.mutate(
      { subject: subject.trim(), description: description.trim(), ticketType, categoryId, productId: productId || undefined, contactId: contact?.id, files },
      {
        onSuccess: () => {
          show({ title: 'Ticket raised', tone: 'success' })
          navigate('/tickets', { replace: true })
        },
        onError: (err) => show({ title: err instanceof Error ? err.message : 'Could not raise the ticket', tone: 'error' }),
      },
    )
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--bg)]">
      <PageHeader title="New ticket" />
      <div className="mx-auto w-full max-w-2xl space-y-3 p-3 sm:p-4">
        <FormSection icon={Tag} title="What is this about?">
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Ticket type">
            {TICKET_TYPE_OPTIONS.map((o) => {
              const active = ticketType === o.value
              const Icon = TYPE_ICONS[o.value]
              const color = TYPE_COLORS[o.value]
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setTicketType(o.value)}
                  className={cn('flex min-h-14 items-center gap-2.5 rounded-2xl border px-3 py-2 text-left', !active && 'border-[var(--border)]')}
                  style={active ? { borderColor: color, boxShadow: `0 0 0 1px ${color}`, background: `${color}1f` } : undefined}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={active ? { background: color, color: '#fff' } : { background: `${color}1f`, color }}>
                    <Icon size={17} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 text-[13px] font-semibold leading-tight text-[var(--text-h)]">{o.label}</span>
                  {active && <Check size={16} aria-hidden className="shrink-0" style={{ color }} />}
                </button>
              )
            })}
          </div>
          <p className="text-[12px] text-[var(--text-muted)]">{TICKET_TYPE_OPTIONS.find((o) => o.value === ticketType)?.hint}</p>
        </FormSection>

        <FormSection icon={FileText} title="Ticket">
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-[var(--text-muted)]">Subject *</span>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} placeholder="e.g. Cannot send template messages" className="h-11 rounded-2xl" />
          </label>
          <ChoiceField label="Category *" value={categoryId} options={[{ value: '', label: 'Select a category' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]} onChange={setCategoryId} />
          {categories.length === 0 && <p className="text-[12px] text-[var(--warning)]">No categories yet — an admin needs to add some in the admin app first.</p>}
          <ChoiceField label="Page URL" value={productId} options={[{ value: '', label: 'Not sure / general' }, ...products.map((p) => ({ value: p.id, label: p.name }))]} onChange={setProductId} />
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-[var(--text-muted)]">Details *</span>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={6} maxLength={10000} placeholder="What happened, what you expected, and the steps to reproduce it." className="rounded-2xl" />
          </label>
        </FormSection>

        <FormSection icon={User} title="Customer (optional)">
          <ContactPicker value={contact} onChange={setContact} />
        </FormSection>

        <FormSection icon={Paperclip} title="Attachments (optional)">
          <div className="[&>div>button]:flex [&>div>button]:h-14 [&>div>button]:w-full [&>div>button]:justify-center [&>div>button]:rounded-2xl [&>div>button]:border-2 [&>div>button]:border-dashed [&>div>button]:text-[13.5px]">
            <AttachmentPicker files={files} onChange={setFiles} />
          </div>
          <p className="text-[12px] text-[var(--text-muted)]">Screenshots, PDF, Word, Excel, CSV or text. Up to 5 files, 5 MB each.</p>
        </FormSection>
      </div>

      <div className="sticky bottom-0 mt-auto border-t border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
        <div className="mx-auto w-full max-w-2xl">
          {!valid && <p className="mb-1.5 text-center text-[12px] text-[var(--text-muted)]">Fill in the subject, category and details.</p>}
          <div className="flex gap-2">
            <Button variant="secondary" className="h-12 flex-1 justify-center rounded-full" onClick={() => navigate('/tickets')}>
              Cancel
            </Button>
            <Button className="h-12 flex-[2] justify-center gap-1.5 rounded-full" disabled={!valid || create.isPending} onClick={submit}>
              <Check size={17} aria-hidden />
              {create.isPending ? 'Raising…' : 'Raise ticket'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
