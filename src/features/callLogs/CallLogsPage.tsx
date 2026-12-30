import { PageLoader } from '@/components/ui/Spinner'
import { PageHeader } from '@/components/layout/PageHeader'
import { SearchBox } from '@/components/ui/SearchBox'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { useAuthStore } from '@/store/useAuthStore'
import { useMyCallLogsPage } from '@/api/queries'
import { useState } from 'react'
import type { CrmCallLog } from '@/api/crmApi'
import { PlayRecordingButton } from './PlayRecordingButton'
import { format, isToday, isYesterday } from 'date-fns'
import { Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Timer } from 'lucide-react'
import { formatTalkTime } from '@/lib/utils'

type CallState = 'connected' | 'not-connected' | 'missed' | 'pending'

// One vocabulary for both kinds of row. A filed disposition says what the
// executive picked; a raw phone record is judged by whether anyone talked.
function callState(log: CrmCallLog): CallState {
  if (log.call_type === 'missed') return 'missed'
  if (log.source !== 'device_sync' && log.outcome) return log.outcome === 'connected' ? 'connected' : 'not-connected'
  if (log.duration_seconds === null) return 'pending'
  return log.duration_seconds > 0 ? 'connected' : 'not-connected'
}

const STATE_STYLE: Record<CallState, { label: string; color: string; text: string }> = {
  connected: { label: 'Connected', color: 'var(--success)', text: 'text-[var(--success)]' },
  'not-connected': { label: 'Not connected', color: 'var(--error)', text: 'text-[var(--error)]' },
  missed: { label: 'Missed', color: 'var(--error)', text: 'text-[var(--error)]' },
  pending: { label: 'Awaiting call details', color: 'var(--text-muted)', text: 'text-[var(--text-muted)]' },
}

const DIRECTION = {
  outgoing: { label: 'Outgoing', Icon: PhoneOutgoing },
  incoming: { label: 'Incoming', Icon: PhoneIncoming },
  missed: { label: 'Missed', Icon: PhoneMissed },
} as const

function dayLabel(iso: string) {
  const d = new Date(iso)
  if (isToday(d)) return 'Today'
  if (isYesterday(d)) return 'Yesterday'
  return format(d, 'dd/MM/yyyy')
}

function CallLogRow({ log }: { log: CrmCallLog }) {
  const state = callState(log)
  const style = STATE_STYLE[state]
  const direction = log.call_type ? DIRECTION[log.call_type as keyof typeof DIRECTION] : undefined
  const seconds = state === 'missed' ? null : log.duration_seconds
  const Icon = direction?.Icon ?? Phone

  return (
    <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)]">
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: `color-mix(in srgb, ${style.color} 15%, transparent)`, color: style.color }}>
          <Icon size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14.5px] font-semibold text-[var(--text-h)]">{log.contact_name ?? 'Unknown'}</p>
          {log.contact_phone && <p className="truncate font-mono-num text-[12px] text-[var(--text-muted)]">{log.contact_phone}</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono-num text-[12px] text-[var(--text-muted)]">{format(new Date(log.occurred_at), 'h:mm a')}</p>
          <p aria-label="Talk time" title="Talk time" className="mt-0.5 flex items-center justify-end gap-1 font-mono-num text-[15px] font-semibold text-[var(--text-h)]">
            <Timer size={13} aria-hidden className="text-[var(--text-muted)]" />
            {seconds === null ? '—' : formatTalkTime(seconds)}
          </p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full px-2.5 py-1 text-[11.5px] font-semibold" style={{ background: `color-mix(in srgb, ${style.color} 12%, transparent)`, color: style.color }}>
          {direction && state !== 'missed' ? `${direction.label} · ${style.label}` : style.label}
        </span>
        <PlayRecordingButton log={log} />
      </div>
      {log.remark && <p className="mt-2 line-clamp-2 rounded-xl bg-[var(--surface-hover)] px-3 py-2 text-[12.5px] text-[var(--text-h)]">{log.remark}</p>}
    </article>
  )
}

export function CallLogsPage() {
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const [search, setSearch] = useState('')
  const { items: logs, total, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } = useMyCallLogsPage(userId, search)
  // The list arrives newest first; rows of the same day sit under one heading.
  const days: { label: string; logs: CrmCallLog[] }[] = []
  for (const log of logs) {
    const label = dayLabel(log.occurred_at)
    const last = days[days.length - 1]
    if (last?.label === label) last.logs.push(log)
    else days.push({ label, logs: [log] })
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <PageHeader title="Call Logs" />
      <div className="mx-auto w-full max-w-5xl space-y-3 p-3 sm:p-4">
        <div className="[&_form]:max-w-none [&_input]:h-11 [&_input]:rounded-full">
          <SearchBox value={search} onSubmit={setSearch} placeholder="Search by name or phone…" />
        </div>
        {!isLoading && logs.length > 0 && (
          <p className="text-[12.5px] font-medium text-[var(--text-muted)]">
            {total} {search ? (total === 1 ? 'result' : 'results') : total === 1 ? 'call' : 'calls'}
            {search && ` for “${search}”`}
          </p>
        )}
        {isLoading ? (
          <PageLoader />
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center text-[13px] text-[var(--text-muted)]">
            <Phone size={28} aria-hidden />
            {search ? `No results for “${search}”.` : 'No call logs yet.'}
          </div>
        ) : (
          days.map((day) => (
            <section key={day.label} className="space-y-2">
              <h2 className="text-[11.5px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">{day.label}</h2>
              <div className="grid grid-cols-1 items-start gap-2 md:grid-cols-2">
                {day.logs.map((log) => (
                  <CallLogRow key={log.id} log={log} />
                ))}
              </div>
            </section>
          ))
        )}
        <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
      </div>
    </div>
  )
}
