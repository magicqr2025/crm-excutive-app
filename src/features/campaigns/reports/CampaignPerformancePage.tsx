import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CircleDashed, Info, List, PhoneCall, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useLeadStageTypes, useLeadStatuses, useMyLeadCampaigns } from '@/api/queries'
import { fetchPayments } from '@/api/crmApi'
import { fetchReportLeads } from '@/api/pipelineReportsApi'
import { formatDate } from '@/lib/dateFormat'
import { cn } from '@/lib/utils'
import { rupees } from '@/features/performance/performanceUtils'
import { PageHeader } from '@/components/layout/PageHeader'
import { useTeam } from '@/features/team/teamQueries'
import { SELECT_CLASSES, errorText, staffName } from '@/features/team/teamUtils'
import { notStartedLink } from './notStartedLink'
import { conversion, isStuck, pipelineNumbers, revenuePeriod, untouchedShare, type PipelineNumbers, type ReportFilters } from './performanceData'

interface Row {
  id: string
  name: string
  createdAt: string
  numbers: PipelineNumbers
}

const SORTS: Record<string, { label: string; value: (r: Row) => number }> = {
  created: { label: 'Newest first', value: (r) => new Date(r.createdAt).getTime() || 0 },
  total: { label: 'Total leads', value: (r) => r.numbers.total },
  notStarted: { label: 'Not started', value: (r) => r.numbers.notStarted },
  inProgress: { label: 'In progress', value: (r) => r.numbers.inProgress },
  closed: { label: 'Closed', value: (r) => r.numbers.closed },
  conversion: { label: 'Conversion', value: (r) => conversion(r.numbers) },
  revenue: { label: 'Revenue', value: (r) => r.numbers.revenue },
}

/** Every pipeline's leads, progress, conversion and revenue. */
export function CampaignPerformancePage() {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('created')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filters: ReportFilters = {
    staffId: params.get('staff') ?? '',
    stageId: params.get('stage') ?? '',
    statusId: params.get('status') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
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

  const pipelines = useMyLeadCampaigns()
  const leads = useQuery({ queryKey: ['pipeline-report-leads', filters.staffId], queryFn: () => fetchReportLeads(filters.staffId) })
  const payments = useQuery({ queryKey: ['pipeline-report-payments'], queryFn: async () => (await fetchPayments()).payments })
  const stages = useLeadStageTypes()
  const statuses = useLeadStatuses()
  const { data: team = [] } = useTeam()

  // Every source must have arrived, so a half-loaded report is never shown as zeros.
  const sources = [pipelines, leads, payments, stages, statuses]
  const loading = sources.some((q) => q.isLoading)
  const failed = sources.find((q) => q.isError)

  const numbers = useMemo(
    () => pipelineNumbers((pipelines.data ?? []).map((p) => p.id), leads.data ?? [], statuses.data ?? [], stages.data ?? [], payments.data ?? [], filters),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `filters` is rebuilt from these five values
    [pipelines.data, leads.data, statuses.data, stages.data, payments.data, filters.staffId, filters.stageId, filters.statusId, filters.from, filters.to],
  )
  const rows: Row[] = (pipelines.data ?? [])
    .filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()))
    .map((p) => ({ id: p.id, name: p.name, createdAt: p.created_at, numbers: numbers.get(p.id)! }))
    .sort((a, b) => SORTS[sort].value(b) - SORTS[sort].value(a) || a.name.localeCompare(b.name))

  const period = revenuePeriod(filters.from, filters.to)
  const stageStatuses = (statuses.data ?? []).filter((s) => s.stage_id === filters.stageId)
  const newStage = stages.data?.find((s) => s.lead_stage.trim().toLowerCase() === 'new')
  const filtered = Object.values(filters).some(Boolean)
  const filterCount = Object.values(filters).filter(Boolean).length
  // A lead sits in one pipeline, so lead counts add up across the pipelines listed. Revenue does not, so it isn't totalled.
  const sum = rows.reduce(
    (t, r) => ({ ...t, total: t.total + r.numbers.total, notStarted: t.notStarted + r.numbers.notStarted, inProgress: t.inProgress + r.numbers.inProgress, closed: t.closed + r.numbers.closed }),
    { total: 0, notStarted: 0, inProgress: 0, closed: 0 },
  )
  const ready = !loading && !failed

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--bg)]">
      <PageHeader title="Campaign Performance" />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-2.5 px-3 pb-6 pt-3 md:px-6">
        <div className="flex items-center gap-1.5">
          <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search pipelines…" aria-label="Search pipelines" className="h-10 min-w-0 flex-1" />
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            aria-label={filterCount ? `Filters (${filterCount} on)` : 'Filters'}
            title="Filters"
            className={cn(
              'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border',
              filtersOpen || filtered ? 'border-[var(--accent-border)] bg-[var(--accent-bg)] text-[var(--accent-strong)]' : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)]',
            )}
          >
            <SlidersHorizontal size={16} />
            {filterCount > 0 && <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-semibold text-white">{filterCount}</span>}
          </button>
        </div>

        {filtersOpen && (
          <section aria-label="Filters" className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)]">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <select aria-label="Staff member" value={filters.staffId} onChange={(e) => patch({ staff: e.target.value })} className={SELECT_CLASSES}>
                <option value="">All staff</option>
                {team.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {staffName(m)}
                  </option>
                ))}
              </select>
              <select aria-label="Lead stage" value={filters.stageId} onChange={(e) => patch({ stage: e.target.value, status: '' })} className={SELECT_CLASSES}>
                <option value="">All stages</option>
                {(stages.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.lead_stage}
                  </option>
                ))}
              </select>
              {/* A status belongs to a stage, so the stage is picked first. */}
              <select aria-label="Lead status" value={filters.statusId} disabled={!filters.stageId} onChange={(e) => patch({ status: e.target.value })} className={cn(SELECT_CLASSES, 'disabled:opacity-60')}>
                <option value="">{filters.stageId ? 'All statuses' : 'Choose a stage first'}</option>
                {stageStatuses.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.lead_status}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:max-w-sm">
              <label className="text-[11.5px] font-medium text-[var(--text-muted)]">
                From
                <Input type="date" value={filters.from} onChange={(e) => patch({ from: e.target.value })} />
              </label>
              <label className="text-[11.5px] font-medium text-[var(--text-muted)]">
                To
                <Input type="date" value={filters.to} onChange={(e) => patch({ to: e.target.value })} />
              </label>
            </div>
            {filtered && (
              <Button variant="ghost" size="sm" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                Reset filters
              </Button>
            )}
          </section>
        )}

        <div className="scroll-x-quiet flex gap-1.5" role="group" aria-label="Sort by">
          {Object.entries(SORTS).map(([key, s]) => (
            <button
              key={key}
              type="button"
              aria-pressed={sort === key}
              title={key === 'created' ? s.label : `Most: ${s.label}`}
              onClick={() => setSort(key)}
              className={cn(
                'h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-[12.5px] font-semibold',
                sort === key ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)]',
              )}
            >
              {key === 'created' ? 'Newest' : s.label}
            </button>
          ))}
        </div>

        <p className="flex gap-1.5 text-[11.5px] leading-snug text-[var(--text-muted)]">
          <Info size={13} className="mt-px shrink-0" />
          <span>
            Leads: {filters.from || filters.to ? 'added in the chosen dates' : 'all time'}. Revenue: after refunds, {formatDate(period.from)} to {formatDate(period.to)}. A contact in two pipelines counts in both, so don’t add
            revenue across pipelines.
          </span>
        </p>

        {ready && rows.length > 0 && (
          <section aria-label="All pipelines listed" className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-bg)] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12.5px] font-semibold text-[var(--text-h)]">
                {rows.length} pipeline{rows.length === 1 ? '' : 's'} · {sum.total.toLocaleString()} leads
              </p>
              <p className="font-mono-num text-[12.5px] font-bold text-[var(--success)]">{conversion({ ...rows[0].numbers, ...sum })}% converted</p>
            </div>
            <Split {...sum} />
          </section>
        )}

        {loading ? (
          <PageLoader label="Loading leads and payments…" />
        ) : failed ? (
          <div className="space-y-2 py-8 text-center">
            <p role="alert" className="text-[13px] text-[var(--error)]">
              {errorText(failed.error)}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void Promise.all(sources.map((q) => q.refetch()))}>
              Try again
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">{pipelines.data?.length ? 'No pipeline matches.' : 'No pipelines yet.'}</p>
        ) : (
          <ul className="grid grid-cols-1 items-stretch gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {rows.map(({ id, name, createdAt, numbers: n }) => (
              <li key={id} className="flex flex-col gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)]">
                <div className="flex items-center gap-3">
                  {/* Conversion, as a ring. */}
                  <span
                    title="Conversion"
                    aria-label={`Conversion ${conversion(n)}%`}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
                    style={{ background: `conic-gradient(var(--success) ${Math.min(100, conversion(n))}%, var(--surface-hover) 0)` }}
                  >
                    <span className="font-mono-num flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface)] text-[11px] font-bold text-[var(--text-h)]">{conversion(n)}%</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-[14.5px] font-semibold leading-tight text-[var(--text-h)]">{name}</p>
                    <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                      {n.total.toLocaleString()} leads · {formatDate(createdAt)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono-num text-[15px] font-bold text-[var(--text-h)]">{rupees(n.revenue)}</p>
                    <p className="text-[10.5px] text-[var(--text-muted)]">Revenue</p>
                  </div>
                </div>
                <Split total={n.total} notStarted={n.notStarted} inProgress={n.inProgress} closed={n.closed} />
                {isStuck(n) && (
                  <p className="flex items-center gap-1.5 rounded-lg bg-[var(--warning-bg)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--warning)]">
                    <AlertTriangle size={13} aria-hidden /> {untouchedShare(n)}% of leads not started
                  </p>
                )}
                <div className="mt-auto flex gap-1.5">
                  <LinkButton to={`/campaigns/${id}/leads`}>
                    <List size={14} /> Leads
                  </LinkButton>
                  {n.notStarted > 0 && newStage && (
                    <LinkButton to={notStartedLink(id, newStage.id, filters)}>
                      <CircleDashed size={14} /> Not started
                    </LinkButton>
                  )}
                  <LinkButton to={`/campaigns/${id}/call-logs`}>
                    <PhoneCall size={14} /> Calls
                  </LinkButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

/** How the leads divide: one bar, with each part's count under it. */
function Split({ total, notStarted, inProgress, closed }: { total: number; notStarted: number; inProgress: number; closed: number }) {
  const parts = [
    { label: 'Not started', value: notStarted, color: 'var(--error)' },
    { label: 'In progress', value: inProgress, color: 'var(--accent)' },
    { label: 'Closed', value: closed, color: 'var(--success)' },
  ]
  return (
    <div className="mt-1">
      <div className="flex h-2 overflow-hidden rounded-full bg-[var(--surface-hover)]" aria-hidden>
        {parts.map((p) => (
          <div key={p.label} style={{ width: `${total > 0 ? (p.value / total) * 100 : 0}%`, background: p.color }} />
        ))}
      </div>
      <dl className="mt-1.5 grid grid-cols-3 gap-1">
        {parts.map((p) => (
          <div key={p.label} className="flex min-w-0 items-center gap-1.5">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />
            <dd className="font-mono-num text-[13px] font-bold text-[var(--text-h)]">{p.value.toLocaleString()}</dd>
            <dt className="truncate text-[11px] text-[var(--text-muted)]">{p.label}</dt>
          </div>
        ))}
      </dl>
    </div>
  )
}

function LinkButton({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link to={to} className="flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border)] px-3 text-[12.5px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]">
      {children}
    </Link>
  )
}
