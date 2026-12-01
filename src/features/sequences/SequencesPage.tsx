import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ListOrdered, Plus } from 'lucide-react'
import { botLabel, fetchBots } from '@/api/botsApi'
import { fetchSequences } from '@/api/sequencesApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { percent } from '@/features/broadcast/broadcastUi'
import { TeamHeader } from '@/features/team/teamParts'
import { errorText, SELECT_CLASSES } from '@/features/team/teamUtils'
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
      <TeamHeader title="Sequences" subtitle={bot ? botLabel(bot) : 'Messages sent one after another.'} backTo="/admin" />
      <div className="mx-auto w-full max-w-5xl space-y-3 px-4 pb-10 pt-3 md:px-6">
        {bots.data && bots.data.length > 1 && (
          <select value={bot?.id ?? ''} onChange={(e) => setParams({ bot: e.target.value }, { replace: true })} aria-label="WhatsApp number" className={`${SELECT_CLASSES} h-11 w-full`}>
            {bots.data.map((b) => (
              <option key={b.id} value={b.id}>
                {botLabel(b)}
              </option>
            ))}
          </select>
        )}
        {bot?.meta && (
          <Link to={`/admin/sequences/new?bot=${bot.id}`} className="flex h-11 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-white hover:brightness-95">
            <Plus size={15} aria-hidden /> New sequence
          </Link>
        )}
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or ID…" aria-label="Search sequences" className="h-11" />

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
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {visible.map((s) => (
              <li key={s.id}>
                <Link to={`/admin/sequences/${s.id}`} className="flex h-full flex-col gap-2 rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)]">
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 break-words text-[14.5px] font-semibold text-[var(--text-h)]">{s.name}</span>
                    <Badge tone={SEQUENCE_STATUS[s.status].tone}>{SEQUENCE_STATUS[s.status].label}</Badge>
                  </span>
                  <span className="text-[12px] text-[var(--text-muted)]">
                    {s.steps.length} step{s.steps.length === 1 ? '' : 's'} · {s.counts.active.toLocaleString()} still in it
                    {s.stats.lastSentAt ? ` · last sent ${formatDateTime(s.stats.lastSentAt)}` : ' · nothing sent yet'}
                  </span>
                  <span className="mt-auto grid grid-cols-4 gap-1 text-center">
                    {[
                      ['Sent', s.stats.sent.toLocaleString()],
                      ['Delivered', `${percent(s.stats.delivered, s.stats.sent)}%`],
                      ['Opened', `${percent(s.stats.opened, s.stats.sent)}%`],
                      ['Unreached', s.stats.unreached.toLocaleString()],
                    ].map(([label, value]) => (
                      <span key={label} className="rounded-lg bg-[var(--surface-hover)] px-1 py-1.5">
                        <span className="block text-[14px] font-semibold tabular-nums text-[var(--text-h)]">{value}</span>
                        <span className="block truncate text-[11px] text-[var(--text-muted)]">{label}</span>
                      </span>
                    ))}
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
