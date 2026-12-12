import { useEffect, useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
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
    <Dialog open={open} onClose={onClose} variant="sheet">
      <Dialog.Header>
        <Dialog.Title>Filter chats</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <Dialog.Body className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <ToggleChip label="Unread" checked={draft.unreadOnly} onChange={(v) => set('unreadOnly', v)} />
          <ToggleChip label="Unreplied" checked={draft.unrepliedOnly} onChange={(v) => set('unrepliedOnly', v)} />
        </div>
        <div className="flex rounded-xl bg-[var(--surface-hover)] p-1">
          {WINDOWS.map((w) => (
            <button
              key={w.label}
              type="button"
              onClick={() => set('window', w.value)}
              className={cn(
                'h-9 flex-1 whitespace-nowrap rounded-lg px-1 text-[13px] font-semibold transition-colors',
                draft.window === w.value ? 'bg-[var(--surface)] text-[var(--accent-strong)] shadow-sm' : 'text-[var(--text-muted)]',
              )}
            >
              {w.label}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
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
          <Labeled label="Last message between">
            <DateRange from={draft.dateFrom} to={draft.dateTo} onFrom={(v) => set('dateFrom', v)} onTo={(v) => set('dateTo', v)} />
          </Labeled>
          <Labeled label="Customer added between">
            <DateRange from={draft.createdFrom} to={draft.createdTo} onFrom={(v) => set('createdFrom', v)} onTo={(v) => set('createdTo', v)} />
          </Labeled>
        </div>
      </Dialog.Body>
      <Dialog.Footer>
        <button
          type="button"
          onClick={() => {
            onApply(EMPTY_INBOX_FILTERS)
            onClose()
          }}
          className="h-11 rounded-xl px-4 text-[14px] font-semibold text-[var(--text-muted)] ring-1 ring-[var(--border)] hover:text-[var(--text-h)]"
        >
          Reset
        </button>
        <button
          type="button"
          onClick={() => {
            onApply(draft)
            onClose()
          }}
          className="h-11 flex-1 rounded-xl bg-[var(--accent)] px-4 text-[14px] font-semibold text-[var(--ink)]"
        >
          {count > 0 ? `Apply ${count} filter${count === 1 ? '' : 's'}` : 'Apply'}
        </button>
      </Dialog.Footer>
    </Dialog>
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
        'flex h-10 items-center gap-2 rounded-xl border px-3.5 text-[13.5px] font-semibold transition-colors',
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

function DateRange({ from, to, onFrom, onTo }: { from: string | null; to: string | null; onFrom: (v: string | null) => void; onTo: (v: string | null) => void }) {
  return (
    <div className="flex items-center gap-2">
      <input type="date" value={from ?? ''} onChange={(e) => onFrom(e.target.value || null)} className={cn(FIELD, 'min-w-0 flex-1 px-2')} />
      <span className="shrink-0 text-[12px] text-[var(--text-muted)]">to</span>
      <input type="date" value={to ?? ''} onChange={(e) => onTo(e.target.value || null)} className={cn(FIELD, 'min-w-0 flex-1 px-2')} />
    </div>
  )
}
