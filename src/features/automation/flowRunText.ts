import type { FlowRun, RunOutcome, RunTrigger } from '@/api/flowRunsApi'

// The words for an automation run, shared by a contact's Automations tab and the admin Run History.

export const OUTCOME: Record<RunOutcome, { label: string; tone: 'success' | 'warning' | 'error' | 'info' }> = {
  completed: { label: 'Completed', tone: 'success' },
  completed_with_errors: { label: 'Completed with errors', tone: 'warning' },
  waiting: { label: 'Waiting', tone: 'info' },
  failed: { label: 'Stopped: failed', tone: 'error' },
  running: { label: 'Running', tone: 'info' },
  interrupted: { label: 'Interrupted', tone: 'warning' },
}

export function triggerText(run: FlowRun): string {
  const detail = run.trigger_detail ? ` “${run.trigger_detail}”` : ''
  const words: Record<RunTrigger, string> = {
    keyword: `Client wrote${detail}`,
    button_reply: `Client tapped${detail}`,
    delay: 'A delay finished',
    session_reminder: 'Session reminder came due',
    calling_window: 'Calling hours opened',
    voice_call: 'An AI call finished',
    api: 'Started from outside (API)',
  }
  return words[run.trigger] ?? run.trigger
}

export function whereItStopped(run: FlowRun): string {
  switch (run.outcome) {
    case 'waiting':
      return run.waiting_text ?? 'Waiting'
    case 'failed':
      return run.stopped_step ? `Stopped at “${run.stopped_step}”` : 'Stopped'
    case 'completed_with_errors':
      return `${run.failed_steps} step${run.failed_steps === 1 ? '' : 's'} failed, the rest ran`
    case 'interrupted':
      return run.stopped_step ? `Cut off after “${run.stopped_step}”` : 'Cut off'
    case 'running':
      return 'Running now'
    default:
      return run.stopped_step ? `Finished after “${run.stopped_step}”` : 'Finished'
  }
}
