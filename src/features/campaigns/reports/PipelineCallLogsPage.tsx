import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, ExternalLink, Filter, PhoneMissed } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { CalendarField } from '@/components/ui/CalendarField'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { Dialog } from '@/components/ui/Dialog'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { SearchBox } from '@/components/ui/SearchBox'
import { PageLoader } from '@/components/ui/Spinner'
import { fetchTeamCalls, type CallFilters, type CallResult, type CallSummary, type TeamCall } from '@/api/pipelineReportsApi'
import { formatDate } from '@/lib/dateFormat'
import { usePagedList } from '@/lib/usePagedList'
import { cn } from '@/lib/utils'
import { pct, rangeForPreset, talkTime, toDay } from '@/features/performance/performanceUtils'
import { useTeam } from '@/features/team/teamQueries'
import { errorText, staffName } from '@/features/team/teamUtils'
import { usePipeline } from '../admin/pipelineQueries'

function quickRanges() {
  const now = new Date()
  return [
    { label: 'Today', ...rangeForPreset('today') },
    { label: 'Yesterday', ...rangeForPreset('yesterday') },
    { label: 'Last 7 days', ...rangeForPreset('7d') },
    { label: 'This month', from: toDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: toDay(now) },
    { label: 'Last month', from: toDay(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: toDay(new Date(now.getFullYear(), now.getMonth(), 0)) },
  ]
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—')

function ResultBadge({ outcome }: { outcome: TeamCall['outcome'] }) {
  if (outcome === 'connected') return <Badge tone="success">Connected</Badge>
  if (outcome === 'not_connected') return <Badge tone="error">Not connected</Badge>
  return <Badge tone="neutral">Not reviewed</Badge>
}

function TypeIcon({ type }: { type: TeamCall['call_type'] }) {
  const [Icon, label, color] =
    type === 'incoming' ? [ArrowDownLeft, 'Incoming', '#2563eb'] : type === 'missed' ? [PhoneMissed, 'Missed', '#dc2626'] : [ArrowUpRight, 'Outgoing', '#059669']
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: `${color}1f`, color }}>
      <Icon size={17} aria-label={label} />
    </span>
  )
}

/** Every call the team made in one pipeline, newest first. */
export function PipelineCallLogsPage() {
  const { campaignId = '' } = useParams<{ campaignId: string }>()
  const [params, setParams] = useSearchParams()
  const pipeline = usePipeline(campaignId)
  const { data: team = [] } = useTeam()
  const [opened, setOpened] = useState<TeamCall | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)

  // Filters live in the address, so opening a contact and coming back keeps them.
  const filters: CallFilters = {
    staffId: params.get('staff') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    result: (['connected', 'not_connected', 'unreviewed'].includes(params.get('result') ?? '') ? params.get('result') : '') as CallResult | '',
    search: params.get('q') ?? '',
  }
  const patch = (next: Record<string, string>) =>
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev)
        for (const [key, value] of Object.entries(next)) {
          if (value) out.set(key, value)
          else out.delete(key)
        }
        return out
      },
      { replace: true },
    )

  const backwards = !!filters.from && !!filters.to && filters.from > filters.to
  const list = usePagedList({
    queryKey: ['pipeline-calls', campaignId, filters],
    fetchPage: (page) => fetchTeamCalls(campaignId, filters, page),
    enabled: !!campaignId && !backwards,
  })
  const summary = list.summary as CallSummary | undefined
  const totals = summary?.totals
  const mostCalls = Math.max(1, ...(summary?.by_staff ?? []).map((r) => r.calls))
  const filtered = Object.values(filters).some(Boolean)
  // What the filter button holds; the search box shows its own text.
  const filtersOn = [filters.staffId, filters.result, filters.from || filters.to].filter(Boolean).length

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--bg)]">
      <PageHeader title="Call logs" />
      <div className="mx-auto w-full max-w-5xl space-y-3 px-3 pb-10 pt-3 sm:px-4">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 [&>form]:max-w-none [&_input]:rounded-full">
            <SearchBox value={filters.search} onSubmit={(q) => patch({ q: q.slice(0, 100) })} placeholder="Name, number or discussion" />
          </div>
          <button type="button" onClick={() => setFiltersOpen(true)} aria-label="Filter calls" className={cn('relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full ring-1', filtersOn ? 'bg-[var(--accent-bg)] text-[var(--accent-strong)] ring-[var(--accent-border)]' : 'bg-[var(--surface)] text-[var(--text-h)] ring-[var(--border)]')}>
            <Filter size={17} />
            {filtersOn > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-bold text-white">{filtersOn}</span>}
          </button>
        </div>
        <div className="flex items-center justify-between gap-2 px-1">
          <p className="min-w-0 truncate text-[13px] font-semibold text-[var(--text-h)]">{pipeline.data?.name ?? 'Pipeline'}</p>
          {filtered && (
            <button type="button" onClick={() => setParams(new URLSearchParams(), { replace: true })} className="shrink-0 text-[12.5px] font-semibold text-[var(--accent-strong)]">
              Reset
            </button>
          )}
        </div>

        {backwards ? (
          <p className="py-6 text-center text-[13px] text-[var(--error)]">The start day is after the end day.</p>
        ) : list.isLoading ? (
          <PageLoader label="Loading calls…" />
        ) : list.isError ? (
          <p role="alert" className="py-6 text-center text-[13px] text-[var(--error)]">
            {errorText(list.error)}
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-4 gap-1 rounded-3xl bg-[var(--surface)] p-2 shadow-sm ring-1 ring-[var(--border)]">
              {[
                { label: 'Calls', value: (totals?.calls ?? 0).toLocaleString(), sub: `${totals?.unreviewed ?? 0} not reviewed`, color: 'var(--text-h)' },
                { label: 'Connected', value: (totals?.connected ?? 0).toLocaleString(), sub: `${pct(totals?.connected ?? 0, totals?.calls ?? 0)}% of calls`, color: 'var(--success)' },
                { label: 'Not connected', value: (totals?.not_connected ?? 0).toLocaleString(), sub: '', color: 'var(--error)' },
                { label: 'Talk time', value: talkTime(totals?.total_seconds ?? 0), sub: totals?.calls ? `${talkTime(Math.round(totals.total_seconds / totals.calls))} per call` : '', color: 'var(--accent-strong)' },
              ].map((t) => (
                <div key={t.label} className="min-w-0 px-0.5 py-1.5 text-center">
                  <dd className="break-words text-[17px] font-bold tabular-nums leading-tight" style={{ color: t.color }}>
                    {t.value}
                  </dd>
                  <dt className="mt-0.5 text-[11px] font-semibold leading-tight text-[var(--text-h)]">{t.label}</dt>
                  <dd className="text-[10.5px] leading-tight text-[var(--text-muted)]">{t.sub}</dd>
                </div>
              ))}
            </dl>

            {(summary?.by_staff.length ?? 0) > 0 && (
              <section className="space-y-2">
                <h2 className="text-[14px] font-semibold text-[var(--text-h)]">By staff</h2>
                <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  {summary!.by_staff.map((row) => {
                    const on = !!row.staff_id && row.staff_id === filters.staffId
                    return (
                      <li key={row.staff_id ?? 'none'}>
                        <button
                          type="button"
                          disabled={!row.staff_id}
                          aria-pressed={on}
                          onClick={() => patch({ staff: on ? '' : row.staff_id! })}
                          className={cn('block w-full rounded-2xl p-3 text-left ring-1', on ? 'bg-[var(--accent-bg)] ring-[var(--accent)]' : 'bg-[var(--surface)] ring-[var(--border)]')}
                        >
                          <span className="flex items-center gap-2">
                            <Avatar name={row.staff_name} size={28} />
                            <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-[var(--text-h)]">{row.staff_name}</span>
                            <span className="shrink-0 font-mono-num text-[13.5px] font-semibold text-[var(--text-h)]">{row.calls} calls</span>
                          </span>
                          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[var(--surface-hover)]">
                            <span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct(row.calls, mostCalls)}%` }} />
                          </span>
                          <span className="mt-1.5 block text-[12px] text-[var(--text-muted)]">
                            {row.connected} connected ({pct(row.connected, row.calls)}%) · {row.not_connected} not connected · {talkTime(row.total_seconds)}
                          </span>
                          <span className="block text-[11.5px] text-[var(--text-muted)]">Last call: {when(row.last_call_at)}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}

            <section className="space-y-2">
              <h2 className="text-[14px] font-semibold text-[var(--text-h)]">All calls · {list.total.toLocaleString()}</h2>
              {list.items.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">{filtered ? 'No calls match these filters.' : 'No calls yet in this pipeline.'}</p>
              ) : (
                <ul className="space-y-2">
                  {list.items.map((call) => (
                    <li key={call.id}>
                      <button type="button" onClick={() => setOpened(call)} className="flex w-full items-start gap-3 rounded-2xl bg-[var(--surface)] p-3 text-left ring-1 ring-[var(--border)]">
                        <TypeIcon type={call.call_type} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-[var(--text-h)]">{call.contact_name ?? 'Unknown'}</span>
                            <ResultBadge outcome={call.outcome} />
                          </span>
                          <span className="mt-0.5 block truncate text-[12px] text-[var(--text-muted)]">
                            {[call.staff_name ?? '—', when(call.occurred_at), call.duration_seconds != null ? talkTime(call.duration_seconds) : null].filter(Boolean).join(' · ')}
                          </span>
                          <span className="mt-1 line-clamp-2 break-words text-[13px] text-[var(--text)]">{call.remark || call.reason || 'No discussion noted'}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <InfiniteScrollFooter hasNextPage={Boolean(list.hasNextPage)} isFetchingNextPage={list.isFetchingNextPage} onLoadMore={() => void list.fetchNextPage()} />
            </section>
          </>
        )}
      </div>
      {filtersOpen && (
        <Dialog open variant="sheet" onClose={() => setFiltersOpen(false)}>
          <Dialog.Header>
            <Dialog.Title>Filter calls</Dialog.Title>
            <Dialog.CloseButton onClose={() => setFiltersOpen(false)} />
          </Dialog.Header>
          <Dialog.Body className="min-h-96 space-y-3">
            <ChoiceField label="Staff member" value={filters.staffId ?? ''} options={[{ value: '', label: 'Everyone' }, ...team.map((m) => ({ value: m.user_id, label: staffName(m) }))]} onChange={(staff) => patch({ staff })} />
            <ChoiceField
              label="Result"
              value={filters.result ?? ''}
              options={[{ value: '', label: 'All results' }, { value: 'connected', label: 'Connected' }, { value: 'not_connected', label: 'Not connected' }, { value: 'unreviewed', label: 'Not reviewed' }]}
              onChange={(result) => patch({ result })}
            />
            <div className="grid grid-cols-3 gap-2">
              {quickRanges().map((r) => {
                const on = filters.from === r.from && filters.to === r.to
                return (
                  <button key={r.label} type="button" aria-pressed={on} onClick={() => patch(on ? { from: '', to: '' } : { from: r.from, to: r.to })} className={cn('min-h-10 rounded-full px-2 text-[12.5px] font-semibold ring-1', on ? 'bg-[var(--accent)] text-white ring-[var(--accent)]' : 'text-[var(--text-h)] ring-[var(--border)]')}>
                    {r.label}
                  </button>
                )
              })}
            </div>
            {/* Picking one end fills the other, because the server needs both. */}
            <div className="grid grid-cols-2 gap-2">
              <CalendarField label="From date" value={filters.from ?? ''} onChange={(from) => patch({ from, to: from ? filters.to || from : '' })} />
              <CalendarField label="To date" value={filters.to ?? ''} onChange={(to) => patch({ to, from: to ? filters.from || to : '' })} />
            </div>
            {backwards && <p className="text-[12.5px] text-[var(--error)]">The start day is after the end day.</p>}
          </Dialog.Body>
          <Dialog.Footer>
            <Button variant="secondary" className="mr-auto" disabled={!filtersOn} onClick={() => patch({ staff: '', result: '', from: '', to: '' })}>
              Clear
            </Button>
            <Button onClick={() => setFiltersOpen(false)}>Done</Button>
          </Dialog.Footer>
        </Dialog>
      )}
      {opened && <CallDetail call={opened} onClose={() => setOpened(null)} />}
    </div>
  )
}

function CallDetail({ call, onClose }: { call: TeamCall; onClose: () => void }) {
  const facts: [string, string | null][] = [
    ['Called by', call.staff_name ?? '—'],
    ['When', when(call.occurred_at)],
    ['Type', call.call_type === 'incoming' ? 'Incoming' : call.call_type === 'missed' ? 'Missed' : 'Outgoing'],
    ['Number', call.contact_phone],
    ['Talk time', call.duration_seconds != null ? talkTime(call.duration_seconds) : 'Not recorded'],
    ['Lead status', call.lead_status],
    ['Reason', call.reason],
    ['Follow-up set', call.followup_date ? [formatDate(call.followup_date), call.followup_time ? call.followup_time.slice(11, 16) || call.followup_time.slice(0, 5) : ''].filter(Boolean).join(' · ') : null],
  ]
  return (
    <Dialog open onClose={onClose} className="sm:max-w-md">
      <Dialog.Header>
        <Dialog.Title className="truncate">{call.contact_name ?? 'Call'}</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <Dialog.Body className="space-y-3">
        <ResultBadge outcome={call.outcome} />
        <dl className="divide-y divide-[var(--border)] text-[13.5px]">
          {facts.map(
            ([label, value]) =>
              value && (
                <div key={label} className="flex justify-between gap-4 py-2">
                  <dt className="shrink-0 text-[var(--text-muted)]">{label}</dt>
                  <dd className="min-w-0 break-words text-right font-medium text-[var(--text-h)]">{value}</dd>
                </div>
              ),
          )}
        </dl>
        <div>
          <p className="mb-1 text-[12.5px] text-[var(--text-muted)]">What was discussed</p>
          <p className="whitespace-pre-wrap break-words rounded-lg bg-[var(--surface-hover)] p-3 text-[13.5px] text-[var(--text-h)]">
            {call.remark || (call.outcome ? 'No notes were written for this call.' : 'This call was synced from a phone and nobody has filed notes for it yet.')}
          </p>
        </div>
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        {call.lead_id && (
          <Link to={`/contacts/${call.lead_id}`} className="flex h-10 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-medium text-white">
            <ExternalLink size={14} /> Open contact
          </Link>
        )}
      </Dialog.Footer>
    </Dialog>
  )
}
