import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { History, MessagesSquare } from 'lucide-react'
import { fetchFlowRun, fetchFlowRuns, fetchFlowRunSummary, type FlowRun, type FlowRunSummary } from '@/api/flowRunsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { PageLoader } from '@/components/ui/Spinner'
import { errorText, SELECT_CLASSES } from '@/features/team/teamUtils'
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

const who = (r: FlowRun) => r.contact_name ?? (r.contact_phone ? `+${r.contact_phone.replace(/^\+/, '')}` : 'Unknown')

/** Every time an automation ran for a customer: how it ended and, for one automation, how far each step got. */
export function RunHistoryPanel({ botId, flowId, onFlow }: { botId: string; flowId: string; onFlow: (id: string) => void }) {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const { data: replies = [] } = useBotReplies(botId)
  const [outcome, setOutcome] = useState<OutcomeFilter>('')
  const [days, setDays] = useState(30)
  const [openId, setOpenId] = useState<string | null>(null)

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

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select value={flowId} onChange={(e) => onFlow(e.target.value)} aria-label="Automation" className={`${SELECT_CLASSES} h-11 min-w-0 flex-1 basis-full sm:basis-48`}>
          <option value="">All automations</option>
          {replies.map((r) => (
            <option key={r.id} value={r.id}>
              {r.referenceName}
            </option>
          ))}
          {/* A deleted automation still has its history. */}
          {flowId && !chosen && <option value={flowId}>Deleted automation</option>}
        </select>
        <select value={outcome} onChange={(e) => setOutcome(e.target.value as OutcomeFilter)} aria-label="Result" className={`${SELECT_CLASSES} h-11 min-w-0 flex-1 basis-40`}>
          {FILTERS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period" className={`${SELECT_CLASSES} h-11 min-w-0 flex-1 basis-32`}>
          {PERIODS.map((p) => (
            <option key={p} value={p}>
              Last {p} days
            </option>
          ))}
        </select>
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
        <ul className="space-y-2">
          {list.items.map((r) => {
            const result = OUTCOME[r.outcome] ?? OUTCOME.completed
            return (
              <li key={r.id}>
                <button type="button" onClick={() => setOpenId(r.id)} className="block w-full rounded-2xl bg-[var(--surface)] p-3.5 text-left ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)]">
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 break-words text-[14px] font-semibold text-[var(--text-h)]">{r.flow_name}</span>
                    <Badge tone={result.tone}>{result.label}</Badge>
                  </span>
                  <span className="mt-1 block text-[12.5px] text-[var(--text)]">
                    {who(r)} · {triggerText(r)}
                  </span>
                  <span className="mt-0.5 block text-[12px] text-[var(--text-muted)]">
                    {formatDateTime(r.started_at)} · {whereItStopped(r)}
                  </span>
                  {r.error_code && (
                    <span className="mt-1 block">
                      <CodeChip code={r.error_code} />
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <InfiniteScrollFooter hasNextPage={Boolean(list.hasNextPage)} isFetchingNextPage={list.isFetchingNextPage} onLoadMore={() => void list.fetchNextPage()} />
      <p className="text-[12px] text-[var(--text-muted)]">History is kept for 90 days.</p>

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
    <div>
      <p className="mb-1.5 text-[12.5px] text-[var(--text-muted)]">
        {summary.total.toLocaleString()} run{summary.total === 1 ? '' : 's'} in the last {summary.days} days
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cards.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-pressed={active === c.value}
            onClick={() => onPick(c.value)}
            className={cn('rounded-xl bg-[var(--surface)] px-3 py-2 text-left ring-1', active === c.value ? 'ring-2 ring-[var(--accent)]' : 'ring-[var(--border)]')}
          >
            <span className={cn('block text-[20px] font-semibold tabular-nums', c.tone)}>{c.count.toLocaleString()}</span>
            <span className="block text-[12px] text-[var(--text-muted)]">{c.label}</span>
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
          <li key={s.node_id} className="px-3.5 py-2.5">
            <p className="text-[13px] font-medium text-[var(--text-h)]">
              {i + 1}. {s.title}
            </p>
            {s.detail && <p className="line-clamp-2 break-words text-[12px] text-[var(--text-muted)]">{s.detail}</p>}
            <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] tabular-nums text-[var(--text)]">
              <span>Reached {s.reached}</span>
              <span className="text-[var(--success)]">Worked {s.ok + s.waiting}</span>
              <span className={s.failed > 0 ? 'font-semibold text-[var(--error)]' : ''}>Failed {s.failed}</span>
              <span className={s.skipped > 0 ? 'text-[var(--warning)]' : ''}>Skipped {s.skipped}</span>
              <span>Waiting now {s.waiting_now}</span>
              <span>Ended here {s.ended_here + s.stopped_failed}</span>
            </p>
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
