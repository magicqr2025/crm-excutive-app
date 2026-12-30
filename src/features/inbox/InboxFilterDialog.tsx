import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { cn } from '@/lib/utils'
import { useActiveProducts, useLabels, useLeadFlags, useLeadStatuses, useMyLeadCampaigns, useStaffList } from '@/api/queries'
import { useIsAdminOrManager } from '@/store/useAuthStore'
import { countInboxFilters, EMPTY_INBOX_FILTERS, type InboxFilters, type WindowFilter } from './inboxFilters'

const FIELD =
  'h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px] text-[var(--text-h)] outline-none focus:border-[var(--accent)] focus:ring-4 focus:ring-[var(--accent-bg)]'

const WINDOWS: { value: WindowFilter; label: string }[] = [
  { value: null, label: 'Any window' },
  { value: 'open', label: '24h open' },
  { value: 'closed', label: '24h closed' },
]

interface Props {
  open: boolean
  onClose: () => void
  filters: InboxFilters
  onApply: (filters: InboxFilters) => void
}

export function InboxFilterDialog({ open, onClose, filters, onApply }: Props) {
  const seesAll = useIsAdminOrManager()
  const { data: pipelines = [] } = useMyLeadCampaigns()
  const { data: labels = [] } = useLabels()
  const { data: staff = [] } = useStaffList()
  const { data: leadStatuses = [] } = useLeadStatuses()
  const { data: leadFlags = [] } = useLeadFlags()
  const { data: products = [] } = useActiveProducts()
  const [draft, setDraft] = useState<InboxFilters>(filters)
  const set = <K extends keyof InboxFilters>(key: K, value: InboxFilters[K]) => setDraft((d) => ({ ...d, [key]: value }))

  useEffect(() => {
    if (open) setDraft(filters)
  }, [open, filters])

  const count = countInboxFilters(draft)

  return (
    // A whole screen of its own on a phone (the Android Back button closes it); a card on larger screens.
    <Dialog open={open} onClose={onClose}>
      <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border)] px-2 py-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back without changing"
          className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
        >
          <ArrowLeft size={20} />
        </button>
        <Dialog.Title className="flex-1 !text-[17px]">Filter chats</Dialog.Title>
        <button
          type="button"
          onClick={() => setDraft(EMPTY_INBOX_FILTERS)}
          disabled={count === 0}
          className="h-10 rounded-full px-3 text-[13.5px] font-semibold text-[var(--accent-strong)] disabled:opacity-40"
        >
          Clear all
        </button>
      </div>

      <Dialog.Body className="space-y-3 bg-[var(--bg)] !px-3 !py-3">
        <Section title="Chat">
          <div className="flex flex-wrap gap-2">
            <ToggleChip label="Unread" checked={draft.unreadOnly} onChange={(v) => set('unreadOnly', v)} />
            <ToggleChip label="Unreplied" checked={draft.unrepliedOnly} onChange={(v) => set('unrepliedOnly', v)} />
          </div>
          <div className="flex rounded-full bg-[var(--surface-hover)] p-1">
            {WINDOWS.map((w) => (
              <button
                key={w.label}
                type="button"
                aria-pressed={draft.window === w.value}
                onClick={() => set('window', w.value)}
                className={cn(
                  'h-9 flex-1 whitespace-nowrap rounded-full px-1 text-[13px] font-semibold transition-colors',
                  draft.window === w.value ? 'bg-[var(--accent)] text-[var(--ink)] shadow-sm' : 'text-[var(--text)]',
                )}
              >
                {w.label}
              </button>
            ))}
          </div>
        </Section>

        <Section title="Lead">
          <div className="grid grid-cols-2 gap-3">
            {seesAll && (
              <Labeled label="Assigned staff">
                <select value={draft.agentId ?? ''} onChange={(e) => set('agentId', e.target.value || null)} className={FIELD}>
                  <option value="">All staff</option>
                  <option value="unassigned">Unassigned</option>
                  {staff.map((s) => (
                    <option key={s.user_id} value={s.user_id}>
                      {[s.first_name, s.last_name].filter(Boolean).join(' ').trim()}
                    </option>
                  ))}
                </select>
              </Labeled>
            )}
            <Labeled label="Pipeline">
              <select value={draft.pipelineId ?? ''} onChange={(e) => set('pipelineId', e.target.value || null)} className={FIELD}>
                <option value="">All pipelines</option>
                {pipelines.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Labeled>
            <Labeled label="Lead status">
              <select value={draft.leadStatus ?? ''} onChange={(e) => set('leadStatus', e.target.value || null)} className={FIELD}>
                <option value="">Any status</option>
                {[...new Set(leadStatuses.map((s) => s.lead_status))].map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </Labeled>
            <Labeled label="Label">
              <select value={draft.labelName ?? ''} onChange={(e) => set('labelName', e.target.value || null)} className={FIELD}>
                <option value="">All labels</option>
                {labels.map((l) => (
                  <option key={l.id} value={l.name}>
                    {l.name}
                  </option>
                ))}
              </select>
            </Labeled>
            <Labeled label="Product">
              <select value={draft.productId ?? ''} onChange={(e) => set('productId', e.target.value || null)} className={FIELD}>
                <option value="">Any product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Labeled>
            <Labeled label="Flag">
              <select value={draft.flag ?? ''} onChange={(e) => set('flag', e.target.value || null)} className={FIELD}>
                <option value="">Any flag</option>
                {leadFlags.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                    {f.active ? '' : ' (off)'}
                  </option>
                ))}
              </select>
            </Labeled>
          </div>
        </Section>

        <Section title="Dates">
          <DateRange title="Last message" from={draft.dateFrom} to={draft.dateTo} onFrom={(v) => set('dateFrom', v)} onTo={(v) => set('dateTo', v)} />
          <DateRange title="Customer added" from={draft.createdFrom} to={draft.createdTo} onFrom={(v) => set('createdFrom', v)} onTo={(v) => set('createdTo', v)} />
        </Section>
      </Dialog.Body>

      <Dialog.Footer className="shrink-0 !px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => {
            onApply(draft)
            onClose()
          }}
          className="h-12 flex-1 rounded-full bg-[var(--accent)] px-4 text-[14.5px] font-semibold text-[var(--ink)]"
        >
          {count > 0 ? `Apply ${count} filter${count === 1 ? '' : 's'}` : 'Show all chats'}
        </button>
      </Dialog.Footer>
    </Dialog>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
      <h3 className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">{title}</h3>
      {children}
    </section>
  )
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-h)]">{label}</span>
      {children}
    </label>
  )
}

function ToggleChip({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex h-10 items-center gap-2 rounded-full border px-3.5 text-[13.5px] font-semibold transition-colors',
        checked ? 'border-[var(--accent-border)] bg-[var(--accent-bg)] text-[var(--accent-strong)]' : 'border-[var(--border)] text-[var(--text-muted)]',
      )}
    >
      <span className={cn('flex h-4 w-4 items-center justify-center rounded border', checked ? 'border-[var(--accent)] bg-[var(--accent)]' : 'border-[var(--border)]')}>
        {checked && <Check size={11} className="text-[var(--ink)]" strokeWidth={3} />}
      </span>
      {label}
    </button>
  )
}

function DateRange({ title, from, to, onFrom, onTo }: { title: string; from: string | null; to: string | null; onFrom: (v: string | null) => void; onTo: (v: string | null) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-[12.5px] font-semibold text-[var(--text-h)]">{title}</legend>
      <div className="grid grid-cols-2 gap-3">
        <label className="min-w-0">
          <span className="mb-1 block text-[11.5px] text-[var(--text-muted)]">From</span>
          <input type="date" value={from ?? ''} onChange={(e) => onFrom(e.target.value || null)} className={cn(FIELD, 'min-w-0 px-2')} />
        </label>
        <label className="min-w-0">
          <span className="mb-1 block text-[11.5px] text-[var(--text-muted)]">To</span>
          <input type="date" value={to ?? ''} onChange={(e) => onTo(e.target.value || null)} className={cn(FIELD, 'min-w-0 px-2')} />
        </label>
      </div>
    </fieldset>
  )
}
