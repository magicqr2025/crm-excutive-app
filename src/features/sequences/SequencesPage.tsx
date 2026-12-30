import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, ListOrdered, Plus, Search, Smartphone } from 'lucide-react'
import { botLabel, fetchBots } from '@/api/botsApi'
import { fetchSequences } from '@/api/sequencesApi'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { percent } from '@/features/broadcast/broadcastUi'
import { errorText } from '@/features/team/teamUtils'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { formatDateTime } from '@/lib/dateFormat'
import { useAuthStore } from '@/store/useAuthStore'
import { SEQUENCE_STATUS } from './sequenceUi'

/** Admin: the sequences of a WhatsApp number and how their messages are doing. */
export function SequencesPage() {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const bots = useQuery({ queryKey: ['bots', businessId], queryFn: fetchBots })
  const [params, setParams] = useSearchParams()
  const bot = bots.data?.find((b) => b.id === params.get('bot')) ?? bots.data?.find((b) => b.meta) ?? bots.data?.[0]
  const [search, setSearch] = useState('')

  const query = useQuery({
    queryKey: ['sequences', businessId, bot?.id],
    queryFn: () => fetchSequences(bot!.id),
    enabled: Boolean(bot),
    // Steps are sent about once a minute.
    refetchInterval: 60_000,
  })
  const sequences = query.data ?? []
  const term = search.trim().toLowerCase()
  const visible = sequences.filter((s) => !term || s.name.toLowerCase().includes(term) || s.id.includes(term))
  const failed = bots.isError ? bots : query.isError && !query.data ? query : null

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <PageHeader title="Sequences" />
      <div className="mx-auto w-full max-w-5xl space-y-3 px-3 pb-10 pt-3 md:px-6">
        <div className="relative">
          <Search size={17} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or ID…" aria-label="Search sequences" className="h-11 rounded-full pl-10" />
        </div>
        {bots.data && bots.data.length > 1 && (
          <ChoiceField label="WhatsApp number" value={bot?.id ?? ''} onChange={(id) => setParams({ bot: id }, { replace: true })} options={bots.data.map((b) => ({ value: b.id, label: botLabel(b) }))} />
        )}
        {bot && bots.data?.length === 1 && (
          <p className="flex items-center gap-1.5 px-1 text-[12.5px] text-[var(--text-muted)]">
            <Smartphone size={14} aria-hidden className="shrink-0" /> <span className="truncate">{botLabel(bot)}</span>
          </p>
        )}
        {bot?.meta && (
          <Link to={`/admin/sequences/new?bot=${bot.id}`} className="flex h-11 items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-white transition-transform active:scale-[0.98]">
            <Plus size={17} aria-hidden /> New sequence
          </Link>
        )}

        {failed ? (
          <div className="space-y-3 py-10 text-center">
            <p role="alert" className="text-[13px] text-[var(--error)]">
              {errorText(failed.error)}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void failed.refetch()}>
              Try again
            </Button>
          </div>
        ) : bots.isLoading || query.isLoading ? (
          <PageLoader />
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center text-[13px] text-[var(--text-muted)]">
            <ListOrdered size={24} aria-hidden />
            {!bot ? 'No WhatsApp number is set up yet.' : sequences.length === 0 ? 'No sequences on this number yet.' : 'No sequences match.'}
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {visible.map((s) => (
              <li key={s.id} className="min-w-0">
                <Link to={`/admin/sequences/${s.id}`} className="flex h-full flex-col rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)]">
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 break-words text-[15px] font-semibold text-[var(--text-h)]">{s.name}</span>
                    <Badge tone={SEQUENCE_STATUS[s.status].tone}>{SEQUENCE_STATUS[s.status].label}</Badge>
                  </span>
                  <span className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                    {s.steps.length} step{s.steps.length === 1 ? '' : 's'} · {s.counts.active.toLocaleString()} still in it
                  </span>
                  <span className="my-3 grid grid-cols-4 divide-x divide-[var(--border)] text-center">
                    {[
                      ['Sent', s.stats.sent.toLocaleString()],
                      ['Delivered', `${percent(s.stats.delivered, s.stats.sent)}%`],
                      ['Opened', `${percent(s.stats.opened, s.stats.sent)}%`],
                      ['Unreached', s.stats.unreached.toLocaleString()],
                    ].map(([label, value]) => (
                      <span key={label} className="min-w-0 px-1">
                        <span className="block text-[16px] font-bold tabular-nums text-[var(--text-h)]">{value}</span>
                        <span className="block truncate text-[11px] text-[var(--text-muted)]">{label}</span>
                      </span>
                    ))}
                  </span>
                  <span className="mt-auto flex items-center gap-2 border-t border-[var(--border)] pt-2 text-[11.5px] text-[var(--text-muted)]">
                    <span className="min-w-0 flex-1 truncate">{s.stats.lastSentAt ? `Last sent ${formatDateTime(s.stats.lastSentAt)}` : 'Nothing sent yet'}</span>
                    <ChevronRight size={16} aria-hidden className="shrink-0" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {sequences.length > 0 && <p className="text-[12px] text-[var(--text-muted)]">“Unreached” counts every message not delivered, including ones not due yet.</p>}
      </div>
    </div>
  )
}
