import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { botLabel, fetchBots } from '@/api/botsApi'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { chipClass } from '@/features/reports/reportStyles'
import { TeamHeader } from '@/features/team/teamParts'
import { errorText, SELECT_CLASSES } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'
import { BotRepliesPanel } from './BotRepliesPanel'
import { ErrorLogPanel } from './ErrorLogPanel'
import { RunHistoryPanel } from './RunHistoryPanel'
import { VariablesPanel } from './VariablesPanel'

const TABS = [
  { value: 'replies', label: 'Bot replies' },
  { value: 'runs', label: 'Run history' },
  { value: 'errors', label: 'Error log' },
  { value: 'variables', label: 'Variables' },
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
      <TeamHeader title="Bot Activity" subtitle={bot ? botLabel(bot) : 'Your WhatsApp bots.'} backTo="/admin" />
      <div className="shrink-0 space-y-2 px-4 pt-3 md:px-6">
        <div className="mx-auto w-full max-w-4xl space-y-2">
          <div className="scrollbar-thin flex gap-1.5 overflow-x-auto pb-1" role="tablist">
            {TABS.map((t) => (
              <button key={t.value} type="button" role="tab" aria-selected={tab === t.value} onClick={() => go({ tab: t.value })} className={chipClass(tab === t.value)}>
                {t.label}
              </button>
            ))}
          </div>
          {bots.data && bots.data.length > 1 && (
            <select value={bot?.id ?? ''} onChange={(e) => go({ bot: e.target.value, flow: '' })} aria-label="WhatsApp number" className={`${SELECT_CLASSES} h-11 w-full`}>
              {bots.data.map((b) => (
                <option key={b.id} value={b.id}>
                  {botLabel(b)}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl px-4 pb-10 pt-2 md:px-6">
          {bot && !bot.meta && tab !== 'variables' && (
            <p className="mb-3 rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
              No WhatsApp number is connected to this bot. Connect one in the admin web app: Control Panel → Integrations → WhatsApp.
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
            <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">No WhatsApp number is connected yet. Connect one in the admin web app: Control Panel → Integrations → WhatsApp.</p>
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
