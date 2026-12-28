import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Braces, History, MessageSquareReply } from 'lucide-react'
import { botLabel, fetchBots } from '@/api/botsApi'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/layout/PageHeader'
import { PageLoader } from '@/components/ui/Spinner'
import { errorText } from '@/features/team/teamUtils'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/useAuthStore'
import { BotRepliesPanel } from './BotRepliesPanel'
import { ErrorLogPanel } from './ErrorLogPanel'
import { RunHistoryPanel } from './RunHistoryPanel'
import { VariablesPanel } from './VariablesPanel'

const TABS = [
  { value: 'replies', label: 'Replies', icon: MessageSquareReply },
  { value: 'runs', label: 'History', icon: History },
  { value: 'errors', label: 'Errors', icon: AlertTriangle },
  { value: 'variables', label: 'Variables', icon: Braces },
] as const

/** Admin: what the connected number's bots are and what they have been doing. */
export function BotActivityPage() {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const bots = useQuery({ queryKey: ['bots', businessId], queryFn: fetchBots })
  // The tab, number and chosen automation live in the address, so Back from a chat returns here.
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((t) => t.value === params.get('tab'))?.value ?? 'replies'
  const bot = bots.data?.find((b) => b.id === params.get('bot')) ?? bots.data?.[0]
  const flowId = params.get('flow') ?? ''

  const go = (next: Record<string, string>) =>
    setParams(
      (current) => {
        const merged = new URLSearchParams(current)
        for (const [key, value] of Object.entries(next)) {
          if (value) merged.set(key, value)
          else merged.delete(key)
        }
        return merged
      },
      { replace: true },
    )

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader title="Bot Activity" />
      <div className="shrink-0 px-4 pt-3 md:px-6">
        <div className="mx-auto w-full max-w-4xl space-y-2">
          <div className="grid grid-cols-4 rounded-2xl bg-[var(--surface)] p-1 ring-1 ring-[var(--border)]" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={tab === t.value}
                onClick={() => go({ tab: t.value })}
                className={cn('flex min-w-0 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[11.5px] font-semibold', tab === t.value ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-[var(--text-muted)]')}
              >
                <t.icon size={16} aria-hidden />
                <span className="max-w-full truncate">{t.label}</span>
              </button>
            ))}
          </div>
          {bots.data && bots.data.length > 1 ? (
            <ChoiceField label="WhatsApp number" value={bot?.id ?? ''} options={bots.data.map((b) => ({ value: b.id, label: botLabel(b) }))} onChange={(id) => go({ bot: id, flow: '' })} />
          ) : (
            bot && (
              <p className="flex items-center justify-center gap-1.5 px-1 text-[12px] text-[var(--text-muted)]">
                <span className={cn('h-2 w-2 shrink-0 rounded-full', bot.meta ? 'bg-[var(--success)]' : 'bg-[var(--text-muted)]')} aria-hidden />
                <span className="truncate">{botLabel(bot)}</span>
              </p>
            )
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl px-4 pb-10 pt-2 md:px-6">
          {bot && !bot.meta && tab !== 'variables' && (
            <p className="mb-3 rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
              No WhatsApp number is connected to this bot. Connect one in Admin → WhatsApp connection.
            </p>
          )}
          {tab === 'variables' ? (
            <VariablesPanel />
          ) : bots.isLoading ? (
            <PageLoader />
          ) : bots.isError && !bots.data ? (
            <div className="space-y-3 py-10 text-center">
              <p role="alert" className="text-[13px] text-[var(--error)]">
                {errorText(bots.error)}
              </p>
              <Button variant="secondary" size="sm" onClick={() => void bots.refetch()}>
                Try again
              </Button>
            </div>
          ) : !bot ? (
            <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">No WhatsApp number is connected yet. Connect one in Admin → WhatsApp connection.</p>
          ) : tab === 'replies' ? (
            <BotRepliesPanel key={bot.id} botId={bot.id} onViewRuns={(id) => go({ tab: 'runs', flow: id })} />
          ) : tab === 'runs' ? (
            <RunHistoryPanel key={bot.id} botId={bot.id} flowId={flowId} onFlow={(id) => go({ flow: id })} />
          ) : (
            <ErrorLogPanel key={bot.id} botId={bot.id} />
          )}
        </div>
      </div>
    </div>
  )
}
