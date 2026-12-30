import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Filter } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { fetchLeadsPage } from '@/api/crmApi'
import { useLeadStageTypes, useMyLeadCampaigns } from '@/api/queries'
import { CampaignLeadFilterDialog } from '@/features/campaigns/CampaignLeadFilterDialog'
import { NO_LEAD_FILTERS, activeFilterCount, type CampaignLeadFilters } from '@/features/campaigns/campaignLeadFilters'
import { contactsQuery } from '@/features/contacts/contactFilters'
import { useLeadFilterChips } from '@/features/contacts/useLeadFilterChips'
import { useContactExportStore } from '@/store/useContactExportStore'
import { useAuthStore } from '@/store/useAuthStore'
import { cn } from '@/lib/utils'
import type { ExportQuery } from './contactExport'

type Choice = 'current' | 'all' | 'custom'
type WhatsApp = '' | 'subscribed' | 'unsubscribed'

const CHOICES: { value: Choice; label: string; hint: string }[] = [
  { value: 'current', label: 'Current filters', hint: 'The tab, search and filters on screen' },
  { value: 'all', label: 'All data', hint: 'Every contact you can see' },
  { value: 'custom', label: 'Custom', hint: 'Dates, staff, stage, label and more' },
]

/** Mounted only while open. `current` is what the Contacts list shows; null when it shows something else. */
export function ContactExportDialog({ current, onClose }: { current: ExportQuery | null; onClose: () => void }) {
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const [choice, setChoice] = useState<Choice>(current ? 'current' : 'all')
  const [custom, setCustom] = useState<CampaignLeadFilters>(NO_LEAD_FILTERS)
  const [whatsapp, setWhatsapp] = useState<WhatsApp>('')
  const [filterOpen, setFilterOpen] = useState(false)
  const running = useContactExportStore((s) => s.status === 'running')
  const start = useContactExportStore((s) => s.start)
  const { data: stageTypes = [] } = useLeadStageTypes()
  const { data: pipelines = [] } = useMyLeadCampaigns()
  const chips = useLeadFilterChips(custom, pipelines)

  const built = contactsQuery(choice === 'custom' ? custom : NO_LEAD_FILTERS, 'all', userId, isAdmin)
  const query: ExportQuery | null =
    choice === 'current'
      ? current
      : { ...built, search: '', filters: { ...built.filters, ...(choice === 'custom' && whatsapp ? { whatsapp } : {}) } }

  const count = useQuery({
    queryKey: ['contact-export-count', businessId, query],
    queryFn: async () => (await fetchLeadsPage({ ...query!, page: 1, perPage: 1 })).total,
    enabled: Boolean(query),
    staleTime: 0,
  })
  const total = count.data

  function exportNow() {
    if (!query || !total) return
    start(query, { stages: new Map(stageTypes.map((s) => [s.id, s.lead_stage] as const)) }, total)
    onClose()
  }

  return (
    <>
      <Dialog open={!filterOpen} onClose={onClose}>
        <Dialog.Header>
          <Dialog.Title>Export contacts</Dialog.Title>
          <Dialog.CloseButton onClose={onClose} />
        </Dialog.Header>
        <Dialog.Body className="space-y-3">
          <div className="space-y-2" role="radiogroup" aria-label="What to export">
            {CHOICES.map((c) => (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={choice === c.value}
                disabled={c.value === 'current' && !current}
                onClick={() => setChoice(c.value)}
                className={cn(
                  'block w-full rounded-2xl border px-3 py-2.5 text-left disabled:opacity-50',
                  choice === c.value ? 'border-[var(--accent-strong)] bg-[var(--accent-soft)]' : 'border-[var(--border)] bg-[var(--surface)]',
                )}
              >
                <span className="block text-[13px] font-semibold text-[var(--text-h)]">{c.label}</span>
                <span className="block text-[12px] text-[var(--text-muted)]">{c.hint}</span>
              </button>
            ))}
          </div>

          {choice === 'custom' && (
            <div className="space-y-2">
              <Button variant="secondary" className="w-full justify-center" onClick={() => setFilterOpen(true)}>
                <Filter size={14} /> Choose filters{activeFilterCount(custom) > 0 ? ` (${activeFilterCount(custom)})` : ''}
              </Button>
              {chips.length > 0 && <p className="text-[12px] text-[var(--text-muted)]">{chips.map((c) => c.label).join(' · ')}</p>}
              <label className="block text-[12px] text-[var(--text-muted)]">
                WhatsApp
                <select
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value as WhatsApp)}
                  className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text-h)]"
                >
                  <option value="">Any</option>
                  <option value="subscribed">Subscribed</option>
                  <option value="unsubscribed">Unsubscribed</option>
                </select>
              </label>
            </div>
          )}

          <p className="text-[13px] font-semibold text-[var(--text-h)]" role="status">
            {count.isError ? 'Could not count the contacts. Try again.' : total === undefined ? 'Counting…' : `${total.toLocaleString()} contact${total === 1 ? '' : 's'} will be exported`}
          </p>
          {running && <p className="text-[12px] text-[var(--error)]">An export is already running. Wait for it to finish.</p>}
        </Dialog.Body>
        <Dialog.Footer>
          <Button variant="secondary" className="flex-1 justify-center" onClick={onClose}>
            Cancel
          </Button>
          <Button className="flex-1 justify-center" onClick={exportNow} disabled={!total || running}>
            Export CSV
          </Button>
        </Dialog.Footer>
      </Dialog>
      <CampaignLeadFilterDialog
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        value={custom}
        onApply={setCustom}
        showStaff={isAdmin}
        pipelines={pipelines}
        applyLabel="Use these filters"
      />
    </>
  )
}
