import { AlertTriangle, CheckCircle2, Clock, Info, MinusCircle, XCircle } from 'lucide-react'
import type { FlowRun, FlowRunStep, StepStatus } from '@/api/flowRunsApi'
import { cn } from '@/lib/utils'
import { whereItStopped } from './flowRunText'

// The step timeline and the "stopped / waiting" box of an automation run.

const STEP: Record<StepStatus, { icon: typeof CheckCircle2; className: string; label: string }> = {
  ok: { icon: CheckCircle2, className: 'text-[var(--success)]', label: 'Done' },
  failed: { icon: XCircle, className: 'text-[var(--error)]', label: 'Failed' },
  waiting: { icon: Clock, className: 'text-[var(--info)]', label: 'Waiting' },
  skipped: { icon: MinusCircle, className: 'text-[var(--warning)]', label: 'Skipped' },
  info: { icon: Info, className: 'text-[var(--text-muted)]', label: 'Note' },
}

export function CodeChip({ code }: { code: string | null }) {
  if (!code) return null
  return <code className="rounded bg-[var(--surface-hover)] px-1.5 py-0.5 text-[10.5px] font-semibold tracking-wide text-[var(--text-muted)]">{code}</code>
}

export function Steps({ steps }: { steps: FlowRunStep[] }) {
  if (steps.length === 0) return <p className="text-[12.5px] text-[var(--text-muted)]">No steps were recorded for this run.</p>
  return (
    <ol className="flex flex-col">
      {steps.map((s, i) => {
        const { icon: Icon, className, label } = STEP[s.status] ?? STEP.info
        return (
          <li key={s.id} className="relative flex gap-3 pb-3 last:pb-0">
            {i < steps.length - 1 && <span aria-hidden className="absolute left-[8px] top-5 h-[calc(100%-12px)] w-px bg-[var(--border)]" />}
            <Icon size={17} className={cn('relative mt-0.5 shrink-0 bg-[var(--surface)]', className)} aria-label={label} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-[var(--text-h)]">
                {s.title}
                <span className="text-[11px] font-normal text-[var(--text-muted)]">{label}</span>
                <CodeChip code={s.error_code} />
              </p>
              {s.message && <p className="mt-0.5 break-words text-[12.5px] text-[var(--text)]">{s.message}</p>}
              {s.hint && (
                <p className="mt-1 rounded-md bg-[var(--warning-bg)] px-2.5 py-1.5 text-[12px] text-[var(--text)]">
                  <span className="font-semibold">What to do: </span>
                  {s.hint}
                </p>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export function RunProblem({ run }: { run: FlowRun }) {
  if (run.outcome === 'waiting' || run.outcome === 'running') {
    return (
      <p className="flex items-start gap-2 rounded-lg border border-[var(--info-border)] bg-[var(--info-bg)] px-3 py-2.5 text-[12.5px] text-[var(--text)]">
        <Clock size={15} className="mt-0.5 shrink-0 text-[var(--info)]" />
        <span>
          {run.waiting_text ?? 'Running'}
          {run.stopped_step ? <> at “{run.stopped_step}”.</> : '.'} It carries on by itself; nothing needs doing.
        </span>
      </p>
    )
  }
  if (run.outcome === 'completed' || (!run.error_code && run.outcome !== 'failed' && run.outcome !== 'interrupted')) return null
  const isError = run.outcome === 'failed'
  return (
    <div className={cn('rounded-lg border px-3 py-2.5 text-[12.5px]', isError ? 'border-[var(--error-border)] bg-[var(--error-bg)]' : 'border-[var(--warning-border)] bg-[var(--warning-bg)]')}>
      <p className="flex flex-wrap items-center gap-2 font-medium text-[var(--text-h)]">
        <AlertTriangle size={14} className={isError ? 'text-[var(--error)]' : 'text-[var(--warning)]'} />
        {isError ? `Stopped${run.stopped_step ? ` at “${run.stopped_step}”` : ''}` : whereItStopped(run)}
        <CodeChip code={run.error_code} />
      </p>
      {run.error_message && <p className="mt-1 break-words text-[var(--text)]">{run.error_message}</p>}
      {run.hint && (
        <p className="mt-1.5 text-[var(--text)]">
          <span className="font-semibold">What to do: </span>
          {run.hint}
        </p>
      )}
    </div>
  )
}
