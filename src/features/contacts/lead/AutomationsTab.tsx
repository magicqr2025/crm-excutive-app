import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, History } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { PageLoader } from '@/components/ui/Spinner'
import { fetchContactFlowRuns } from '@/api/flowRunsApi'
import { OUTCOME, triggerText, whereItStopped } from '@/features/automation/flowRunText'
import { RunProblem, Steps } from '@/features/automation/flowRunUi'
import { formatDateTime } from '@/lib/dateFormat'
import { cn } from '@/lib/utils'

// Ported from orm-whatsapp's AutomationsTab: every bot automation that ran for this client, newest first, with
// the steps each one performed and where it stopped. The newest run starts open.

export function AutomationsTab({ contactId }: { contactId: string }) {
  const { data: runs, isLoading, error } = useQuery({
    queryKey: ['flow-runs', 'contact', contactId],
    queryFn: () => fetchContactFlowRuns(contactId),
    enabled: Boolean(contactId),
    // Keep a run that is still going up to date.
    refetchInterval: (query) => (query.state.data?.some((r) => r.outcome === 'waiting' || r.outcome === 'running') ? 15_000 : false),
  })
  const [open, setOpen] = useState<Record<string, boolean>>({})

  if (isLoading) return <PageLoader />
  if (error) return <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">{error instanceof Error ? error.message : 'Could not load the automation history.'}</p>
  if (!runs || runs.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-[var(--radius-card)] border border-dashed border-[var(--border)] px-4 py-8 text-center">
        <History size={20} className="text-[var(--text-muted)]" />
        <p className="text-[13.5px] font-medium text-[var(--text-h)]">No automations have run for this client</p>
        <p className="max-w-sm text-[12.5px] text-[var(--text-muted)]">When a bot automation (a keyword reply, button flow, reminder or AI call) runs for them, you’ll see what it did here.</p>
      </div>
    )
  }

  return (
    <ul className="space-y-2">
      {runs.map((run, index) => {
        const expanded = open[run.id] ?? index === 0
        const outcome = OUTCOME[run.outcome] ?? OUTCOME.completed
        return (
          <li key={run.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            <button type="button" onClick={() => setOpen((o) => ({ ...o, [run.id]: !expanded }))} aria-expanded={expanded} className="flex w-full items-start gap-2 p-3 text-left">
              <ChevronDown size={16} className={cn('mt-0.5 shrink-0 text-[var(--text-muted)] transition-transform', !expanded && '-rotate-90')} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-[14px] font-semibold text-[var(--text-h)]">{run.flow_name}</span>
                  <Badge tone={outcome.tone}>{outcome.label}</Badge>
                </span>
                <span className="mt-0.5 block text-[12px] text-[var(--text-muted)]">
                  {formatDateTime(run.started_at)} · {triggerText(run)} · {whereItStopped(run)}
                </span>
              </span>
            </button>
            {expanded && (
              <div className="flex flex-col gap-3 border-t border-[var(--border)] px-3 py-3 pl-9">
                <RunProblem run={run} />
                <Steps steps={run.steps ?? []} />
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
