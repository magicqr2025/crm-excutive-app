import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, ChevronRight, CircleDot, Clock, History, MessagesSquare, SlidersHorizontal, XCircle } from 'lucide-react'
import { fetchFlowRun, fetchFlowRuns, fetchFlowRunSummary, type FlowRun, type FlowRunSummary } from '@/api/flowRunsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { PageLoader } from '@/components/ui/Spinner'
import { errorText } from '@/features/team/teamUtils'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { formatDateTime } from '@/lib/dateFormat'
import { usePagedList } from '@/lib/usePagedList'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/useAuthStore'
import { OUTCOME, triggerText, whereItStopped } from '../flowRunText'
import { CodeChip, RunProblem, Steps } from '../flowRunUi'
import { useBotReplies } from './useBotReplies'

const PER_PAGE = 20
const PERIODS = [7, 30, 90]

type OutcomeFilter = '' | 'completed' | 'completed_with_errors' | 'waiting' | 'failed'

const FILTERS: { value: OutcomeFilter; label: string }[] = [
  { value: '', label: 'All results' },
  { value: 'completed', label: 'Completed' },
  { value: 'completed_with_errors', label: 'Completed with errors' },
  { value: 'waiting', label: 'Waiting' },
  { value: 'failed', label: 'Stopped: failed' },
]

const MARK: Partial<Record<FlowRun['outcome'], { icon: typeof Clock; tone: string }>> & { running: { icon: typeof Clock; tone: string } } = {
  completed: { icon: CheckCircle2, tone: 'text-[var(--success)]' },
  completed_with_errors: { icon: AlertTriangle, tone: 'text-[var(--warning)]' },
  waiting: { icon: Clock, tone: 'text-[var(--info)]' },
  failed: { icon: XCircle, tone: 'text-[var(--error)]' },
  running: { icon: CircleDot, tone: 'text-[var(--text-muted)]' },
}

const who = (r: FlowRun) => r.contact_name ?? (r.contact_phone ? `+${r.contact_phone.replace(/^\+/, '')}` : 'Unknown')

/** Every time an automation ran for a customer: how it ended and, for one automation, how far each step got. */
export function RunHistoryPanel({ botId, flowId, onFlow }: { botId: string; flowId: string; onFlow: (id: string) => void }) {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const { data: replies = [] } = useBotReplies(botId)
  const [outcome, setOutcome] = useState<OutcomeFilter>('')
  const [days, setDays] = useState(30)
  const [openId, setOpenId] = useState<string | null>(null)
  const [filtering, setFiltering] = useState(false)

  const base = { bot_id: botId, keyword_reply_id: flowId || undefined, days }
  const summary = useQuery({ queryKey: ['flow-runs', businessId, 'summary', base], queryFn: () => fetchFlowRunSummary(base), refetchInterval: 30_000 })
  const list = usePagedList({
    queryKey: ['flow-runs', businessId, 'list', base, outcome],
    fetchPage: async (page) => {
      const result = await fetchFlowRuns({ ...base, outcome: outcome || undefined, page, per_page: PER_PAGE })
      return { items: result.items, page: result.page, totalPages: Math.max(1, Math.ceil(result.total / result.per_page)), total: result.total }
    },
    // Runs that are waiting or running finish on their own.
    refetchInterval: 30_000,
  })
  const chosen = replies.find((r) => r.id === flowId)
  const filterCount = [flowId, outcome, days !== 30].filter(Boolean).length

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold text-[var(--text-h)]">{flowId ? (chosen?.referenceName ?? 'Deleted automation') : 'All automations'}</p>
          <p className="truncate text-[12px] text-[var(--text-muted)]">
            {FILTERS.find((f) => f.value === outcome)?.label} · Last {days} days
          </p>
        </div>
        <button type="button" onClick={() => setFiltering(true)} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 text-[13px] font-semibold text-[var(--text-h)] ring-1 ring-[var(--border)]">
          <SlidersHorizontal size={15} /> Filter
          {filterCount > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[11px] text-white">{filterCount}</span>}
        </button>
      </div>

      {summary.data && <SummaryCards summary={summary.data} active={outcome} onPick={(v) => setOutcome((c) => (c === v ? '' : v))} />}
      {summary.data && flowId && summary.data.steps.length > 0 && <StepFunnel steps={summary.data.steps} />}

      {list.isLoading ? (
        <PageLoader />
      ) : list.isError && list.items.length === 0 ? (
        <p role="alert" className="py-10 text-center text-[13px] text-[var(--error)]">
          {errorText(list.error)}
        </p>
      ) : list.items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-center text-[13px] text-[var(--text-muted)]">
          <History size={24} aria-hidden />
          {outcome || flowId ? 'No run matches these filters.' : 'No runs in this period. They appear when a customer triggers an automation.'}
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-[var(--surface)] shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)]">
          {list.items.map((r) => {
            const result = OUTCOME[r.outcome] ?? OUTCOME.completed
            const mark = MARK[r.outcome] ?? MARK.running
            return (
              <li key={r.id}>
                <button type="button" onClick={() => setOpenId(r.id)} className="flex w-full items-start gap-2.5 p-3 text-left hover:bg-[var(--surface-hover)]">
                  <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-hover)]', mark.tone)}>
                    <mark.icon size={18} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[var(--text-h)]">{who(r)}</span>
                      <Badge tone={result.tone}>{result.label}</Badge>
                    </span>
                    <span className="block truncate text-[12.5px] text-[var(--text)]">{r.flow_name}</span>
                    <span className="block truncate text-[12px] text-[var(--text-muted)]">{triggerText(r)}</span>
                    <span className="block text-[11.5px] text-[var(--text-muted)]">
                      {formatDateTime(r.started_at)} · {whereItStopped(r)}
                    </span>
                    {r.error_code && (
                      <span className="mt-1 block">
                        <CodeChip code={r.error_code} />
                      </span>
                    )}
                  </span>
                  <ChevronRight size={16} aria-hidden className="mt-2.5 shrink-0 text-[var(--text-muted)]" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <InfiniteScrollFooter hasNextPage={Boolean(list.hasNextPage)} isFetchingNextPage={list.isFetchingNextPage} onLoadMore={() => void list.fetchNextPage()} />
      <p className="text-[12px] text-[var(--text-muted)]">History is kept for 90 days.</p>

      {filtering && (
        <Dialog open onClose={() => setFiltering(false)} variant="sheet">
          <Dialog.Header className="gap-2">
            <Dialog.Title>Filter runs</Dialog.Title>
            <Dialog.CloseButton onClose={() => setFiltering(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-3">
            <ChoiceField
              label="Automation"
              value={flowId}
              options={[
                { value: '', label: 'All automations' },
                ...replies.map((r) => ({ value: r.id, label: r.referenceName })),
                // A deleted automation still has its history.
                ...(flowId && !chosen ? [{ value: flowId, label: 'Deleted automation' }] : []),
              ]}
              onChange={onFlow}
            />
            <ChoiceField label="Result" value={outcome} options={FILTERS} onChange={(v) => setOutcome(v as OutcomeFilter)} />
            <ChoiceField label="Period" value={String(days)} options={PERIODS.map((p) => ({ value: String(p), label: `Last ${p} days` }))} onChange={(v) => setDays(Number(v))} />
          </Dialog.Body>
          <Dialog.Footer>
            <Button className="w-full justify-center rounded-full" onClick={() => setFiltering(false)}>
              Show runs
            </Button>
          </Dialog.Footer>
        </Dialog>
      )}
      {openId && <RunDialog id={openId} onClose={() => setOpenId(null)} />}
    </div>
  )
}

function SummaryCards({ summary, active, onPick }: { summary: FlowRunSummary; active: OutcomeFilter; onPick: (value: OutcomeFilter) => void }) {
  const o = summary.by_outcome
  const cards: { value: OutcomeFilter; label: string; count: number; tone: string }[] = [
    { value: 'completed', label: 'Completed', count: o.completed, tone: 'text-[var(--success)]' },
    { value: 'completed_with_errors', label: 'With errors', count: o.completed_with_errors, tone: 'text-[var(--warning)]' },
    { value: 'waiting', label: 'Waiting', count: o.waiting, tone: 'text-[var(--info)]' },
    { value: 'failed', label: 'Failed', count: o.failed, tone: 'text-[var(--error)]' },
  ]
  return (
    <div className="rounded-2xl bg-[var(--surface)] p-2 shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)]">
      <p className="px-1 pb-1.5 pt-0.5 text-[12px] text-[var(--text-muted)]">
        <span className="font-semibold text-[var(--text-h)]">{summary.total.toLocaleString()}</span> run{summary.total === 1 ? '' : 's'} in the last {summary.days} days
      </p>
      <div className="grid grid-cols-4 gap-1">
        {cards.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-pressed={active === c.value}
            onClick={() => onPick(c.value)}
            className={cn('min-w-0 rounded-xl px-0.5 py-1.5 text-center', active === c.value ? 'bg-[var(--accent-bg)] ring-2 ring-[var(--accent)]' : 'bg-[var(--surface-hover)]')}
          >
            <span className={cn('block text-[19px] font-bold leading-tight tabular-nums', c.tone)}>{c.count.toLocaleString()}</span>
            <span className="block text-[10.5px] leading-tight text-[var(--text-muted)]">{c.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** For one automation: what happened at each step. */
function StepFunnel({ steps }: { steps: FlowRunSummary['steps'] }) {
  return (
    <section className="rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]">
      <h3 className="border-b border-[var(--border)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-h)]">Step by step</h3>
      <ol className="divide-y divide-[var(--border)]">
        {steps.map((s, i) => (
          <li key={s.node_id} className="flex gap-2.5 px-3.5 py-2.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[12px] font-semibold text-white">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="break-words text-[13px] font-semibold text-[var(--text-h)]">{s.title}</p>
              {s.detail && <p className="line-clamp-2 break-words text-[12px] text-[var(--text-muted)]">{s.detail}</p>}
              <p className="mt-1.5 flex flex-wrap gap-1 text-[11.5px] tabular-nums text-[var(--text-h)] [&>span]:rounded-full [&>span]:bg-[var(--surface-hover)] [&>span]:px-2 [&>span]:py-0.5">
                <span>Reached {s.reached}</span>
                <span className="text-[var(--success)]">Worked {s.ok + s.waiting}</span>
                <span className={s.failed > 0 ? 'font-semibold text-[var(--error)]' : ''}>Failed {s.failed}</span>
                <span className={s.skipped > 0 ? 'text-[var(--warning)]' : ''}>Skipped {s.skipped}</span>
                <span>Waiting now {s.waiting_now}</span>
                <span>Ended here {s.ended_here + s.stopped_failed}</span>
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

function RunDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const navigate = useNavigate()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const { data: run, isError, error } = useQuery({
    queryKey: ['flow-runs', businessId, 'detail', id],
    queryFn: () => fetchFlowRun(id),
    refetchInterval: (q) => (q.state.data?.outcome === 'waiting' || q.state.data?.outcome === 'running' ? 10_000 : false),
  })

  return (
    <Dialog open onClose={onClose}>
      <Dialog.Header className="gap-2">
        <Dialog.Title className="min-w-0 break-words">{run?.flow_name ?? 'Run'}</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <Dialog.Body className="space-y-3">
        {!run ? (
          isError ? (
            <p role="alert" className="py-8 text-center text-[13px] text-[var(--error)]">
              {errorText(error)}
            </p>
          ) : (
            <PageLoader />
          )
        ) : (
          <>
            <div className="space-y-1">
              <Badge tone={(OUTCOME[run.outcome] ?? OUTCOME.completed).tone}>{(OUTCOME[run.outcome] ?? OUTCOME.completed).label}</Badge>
              <p className="text-[13px] text-[var(--text-h)]">
                {who(run)} · {triggerText(run)}
              </p>
              <p className="text-[12px] text-[var(--text-muted)]">
                {formatDateTime(run.started_at)} · {whereItStopped(run)}
              </p>
            </div>
            <RunProblem run={run} />
            <Steps steps={run.steps ?? []} />
          </>
        )}
      </Dialog.Body>
      <Dialog.Footer>
        {run?.conversation_id && (
          <Button variant="secondary" className="gap-1.5" onClick={() => navigate(`/inbox/${run.conversation_id}`, { state: { backTo: '/admin/bots' } })}>
            <MessagesSquare size={15} /> Open chat
          </Button>
        )}
        <Button onClick={onClose}>Close</Button>
      </Dialog.Footer>
    </Dialog>
  )
}
