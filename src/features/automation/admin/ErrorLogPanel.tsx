import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, ExternalLink, MessagesSquare, Send } from 'lucide-react'
import { fetchBotErrorLogs } from '@/api/botsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { Segmented } from '@/features/broadcast/create/Segmented'
import { errorText } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { useAuthStore } from '@/store/useAuthStore'

const URL_RE = /(https?:\/\/\S+)/g

/** Meta's reasons often end in a long fix-it address: shown as a short link. */
function Reason({ text }: { text: string | null }) {
  if (!text) return <>WhatsApp gave no reason</>
  return (
    <>
      {text.split(URL_RE).map((part, i) =>
        /^https?:\/\//.test(part) ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-medium text-[var(--accent-strong)] underline">
            Open in Meta <ExternalLink size={11} />
          </a>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  )
}

/** The text before Meta's own detail, to count the same failure together. */
const reasonTitle = (reason: string | null) => (reason ? reason.split(':')[0].trim() : 'No reason given')

/** Messages from this number that WhatsApp reported as failed. */
export function ErrorLogPanel({ botId }: { botId: string }) {
  const navigate = useNavigate()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const [days, setDays] = useState(30)
  const query = useQuery({ queryKey: ['bot-error-logs', businessId, botId, days], queryFn: () => fetchBotErrorLogs(botId, days) })
  const items = useMemo(() => query.data?.items ?? [], [query.data])

  // The commonest reasons first: usually one account problem explains most failures.
  const topReasons = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of items) counts.set(reasonTitle(item.reason), (counts.get(reasonTitle(item.reason)) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
  }, [items])

  return (
    <div className="space-y-3">
      <Segmented label="Period" value={String(days)} options={[7, 30, 90].map((d) => ({ value: String(d), label: `${d} days` }))} onChange={(v) => setDays(Number(v))} />

      {query.isLoading ? (
        <PageLoader />
      ) : query.isError && !query.data ? (
        <div className="space-y-3 py-10 text-center">
          <p role="alert" className="text-[13px] text-[var(--error)]">
            {errorText(query.error)}
          </p>
          <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-center text-[13px] text-[var(--text-muted)]">
          <CheckCircle2 size={24} aria-hidden />
          No failed messages in the last {days} days.
        </div>
      ) : (
        <>
          <div className="rounded-2xl bg-[var(--error-bg)] p-3.5">
            <p className="flex items-baseline gap-2 text-[var(--error)]">
              <span className="text-[26px] font-bold leading-none tabular-nums">{query.data!.total.toLocaleString()}</span>
              <span className="text-[13px] font-semibold">
                failed message{query.data!.total === 1 ? '' : 's'}
                {query.data!.total > items.length ? `, showing the latest ${items.length}` : ''}
              </span>
            </p>
            <ul className="mt-2.5 space-y-1.5">
              {topReasons.map(([title, count]) => (
                <li key={title} className="flex items-center gap-2 rounded-xl bg-[var(--surface)] px-2.5 py-2 text-[12.5px] text-[var(--text-h)]">
                  <AlertTriangle size={14} className="shrink-0 text-[var(--error)]" aria-hidden />
                  <span className="min-w-0 flex-1 break-words">{title}</span>
                  <span className="shrink-0 font-bold tabular-nums">{count}</span>
                </li>
              ))}
            </ul>
          </div>
          <ul className="space-y-2.5">
            {items.map((item) => (
              <li key={item.id} className="space-y-2 rounded-2xl bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)]">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[14px] font-semibold uppercase text-[var(--accent-strong)]" aria-hidden>
                    {item.contactName.charAt(0)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-[var(--text-h)]">{item.contactName}</p>
                    <p className="truncate text-[11.5px] text-[var(--text-muted)]">+{item.contactPhone.replace(/^\+/, '')}</p>
                    <p className="truncate text-[11.5px] text-[var(--text-muted)]">{formatDateTime(item.timestamp)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/inbox/${item.conversationId}`, { state: { backTo: '/admin/bots' } })}
                    className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-bg)] px-3 text-[12.5px] font-semibold text-[var(--accent-strong)]"
                  >
                    <MessagesSquare size={14} /> Open chat
                  </button>
                </div>
                <div className="rounded-xl rounded-tl-sm bg-[var(--surface-hover)] px-2.5 py-2">
                  <p className="line-clamp-2 break-words text-[12.5px] text-[var(--text-h)]">{item.body || '—'}</p>
                </div>
                <p className="flex items-start gap-1.5 text-[12px] text-[var(--error)]">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden />
                  <span className="min-w-0 break-words">
                    <Reason text={item.reason} />
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={item.source === 'broadcast' ? 'info' : 'neutral'}>
                    {item.source === 'broadcast' ? <Send size={10} /> : <MessagesSquare size={10} />} {item.source === 'broadcast' ? (item.campaignName ?? 'Broadcast') : 'Chat / auto-reply'}
                  </Badge>
                  <Badge tone="neutral">
                    <span className="capitalize">{item.messageType}</span>
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
