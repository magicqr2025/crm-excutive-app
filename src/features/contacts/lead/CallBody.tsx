import { useEffect, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Headphones } from 'lucide-react'
import { fetchVoiceCall, fetchVoiceRecording, type VoiceCallDetail } from '@/api/voiceApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageLoader, Spinner } from '@/components/ui/Spinner'
import { formatDateTime } from '@/lib/dateFormat'
import { cn } from '@/lib/utils'
import { ACTION_LABEL, CALL_STATUS, INTENT_LABEL, formatSeconds, scoreTone, sentimentTone } from './callUi'

/** Everything about one call, loaded when it is opened. */
export function CallBody({ callId }: { callId: string }) {
  const { data: call, isLoading, isError } = useQuery({
    queryKey: ['voice', 'call', callId],
    queryFn: () => fetchVoiceCall(callId),
    // A call that hasn't reported back yet is checked again until it does.
    refetchInterval: (query) => (query.state.data?.status === 'queued' ? 8_000 : false),
  })
  return (
    <div className="border-t border-[var(--border)] bg-[var(--bg)] p-3">
      {isLoading ? (
        <PageLoader />
      ) : isError || !call ? (
        <p className="py-4 text-center text-[12.5px] text-[var(--error)]">This call could not be loaded.</p>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-3">
              <SummaryCard call={call} />
              <AfterCard call={call} />
              {call.has_recording && <RecordingCard key={call.id} callId={call.id} />}
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              <DetailsCard call={call} />
              <VariablesCard title="Collected on the call" entries={Object.entries(call.output_variables ?? {})} empty="The agent did not collect any values on this call." />
              <VariablesCard title="Sent to the agent" entries={Object.entries(call.initial_variables ?? {})} empty="No values were sent." />
            </div>
          </div>
          <TranscriptCard call={call} />
        </div>
      )}
    </div>
  )
}

function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
      {title && <p className="mb-2.5 text-[13px] font-semibold text-[var(--text-h)]">{title}</p>}
      {children}
    </section>
  )
}

function SummaryCard({ call }: { call: VoiceCallDetail }) {
  const status = CALL_STATUS[call.status]
  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={status.tone}>{status.label}</Badge>
        {call.score !== null && <Badge tone={scoreTone(call.score)}>Score {call.score}</Badge>}
        {call.sentiment && (
          <Badge tone={sentimentTone(call.sentiment)} className="capitalize">
            {call.sentiment}
          </Badge>
        )}
        {call.retry_attempt > 0 && <Badge tone="neutral">Retry {call.retry_attempt}</Badge>}
      </div>
      <p className="mt-3 font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Summary</p>
      <p className="mt-1 text-[13.5px] text-[var(--text-h)]">
        {call.summary ??
          (call.status === 'queued'
            ? 'The call is in progress. The result appears here when it ends.'
            : call.status === 'connected'
              ? 'No summary was returned for this call.'
              : (call.failure_reason ?? 'The call was not answered.'))}
      </p>
    </Panel>
  )
}

function AfterCard({ call }: { call: VoiceCallDetail }) {
  const log = call.actions_log ?? []
  const hasInsight = call.intents.length > 0 || call.meeting_time || call.callback_time
  if (!hasInsight && log.length === 0 && call.status !== 'connected') return null
  return (
    <Panel title="What the client wanted">
      {hasInsight ? (
        <div className="flex flex-col gap-2">
          {call.intents.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {call.intents.map((i) => (
                <Badge key={i} tone={i === 'not_interested' || i === 'wrong_number' || i === 'do_not_call' ? 'neutral' : 'accent'}>
                  {INTENT_LABEL[i] ?? i}
                </Badge>
              ))}
            </div>
          )}
          {call.meeting_time && <p className="text-[12.5px] text-[var(--text)]">Asked for a meeting on {formatDateTime(call.meeting_time)}.</p>}
          {call.callback_time && <p className="text-[12.5px] text-[var(--text)]">Asked to be called back on {formatDateTime(call.callback_time)}.</p>}
          {call.analysis_source && (
            <p className="text-[11.5px] text-[var(--text-muted)]">{call.analysis_source === 'ai' ? 'Read from the call transcript by AI.' : 'From the values the voice agent returned.'}</p>
          )}
        </div>
      ) : (
        <p className="text-[12.5px] text-[var(--text-muted)]">Nothing specific was picked up from this call.</p>
      )}
      <p className="mb-2 mt-4 text-[13px] font-semibold text-[var(--text-h)]">What the CRM did next</p>
      {log.length === 0 ? (
        <p className="text-[12.5px] text-[var(--text-muted)]">No rule applied to this call.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {log.map((entry, i) => (
            <li key={i} className="flex items-start gap-2 text-[12.5px]">
              {entry.ok ? <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[var(--success)]" /> : <AlertTriangle size={14} className="mt-0.5 shrink-0 text-[var(--error)]" />}
              <span className="min-w-0 text-[var(--text)]">
                <span className="font-medium text-[var(--text-h)]">{ACTION_LABEL[entry.action] ?? entry.action}:</span> {entry.detail}
                <span className="ml-1.5 text-[11.5px] text-[var(--text-muted)]">· rule “{entry.rule}”</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function DetailsCard({ call }: { call: VoiceCallDetail }) {
  const [showNumber, setShowNumber] = useState(false)
  const rows: [string, ReactNode][] = [
    [
      'Number',
      <>
        <span className="font-mono-num">{showNumber ? call.phone : call.phone_masked}</span>
        <button type="button" onClick={() => setShowNumber((v) => !v)} className="ml-2 align-middle text-[var(--text-muted)] hover:text-[var(--text-h)]" aria-label={showNumber ? 'Hide number' : 'Show number'}>
          {showNumber ? <EyeOff size={13} /> : <Eye size={13} />}
        </button>
      </>,
    ],
    ['Length', formatSeconds(call.duration_seconds)],
    ['Purpose', call.agent_name ?? '—'],
    ['Campaign', call.campaign_name ?? '—'],
  ]
  if (call.failure_reason) rows.push(['Reason', call.failure_reason])
  return (
    <Panel title="Details">
      <dl className="flex flex-col gap-2.5 text-[13px]">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-start justify-between gap-3">
            <dt className="shrink-0 text-[var(--text-muted)]">{label}</dt>
            <dd className="min-w-0 text-right text-[var(--text-h)]">{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}

function VariablesCard({ title, entries, empty }: { title: string; entries: [string, unknown][]; empty: string }) {
  return (
    <Panel title={title}>
      {entries.length === 0 ? (
        <p className="text-[12.5px] text-[var(--text-muted)]">{empty}</p>
      ) : (
        <dl className="flex flex-col gap-2 text-[13px]">
          {entries.map(([key, value]) => (
            <div key={key} className="flex items-start justify-between gap-3">
              <dt className="min-w-0 truncate text-[var(--text-muted)]" title={key}>
                {key}
              </dt>
              <dd className="min-w-0 break-words text-right text-[var(--text-h)]">{typeof value === 'string' ? value : JSON.stringify(value)}</dd>
            </div>
          ))}
        </dl>
      )}
    </Panel>
  )
}

function TranscriptCard({ call }: { call: VoiceCallDetail }) {
  return (
    <Panel title="Transcript">
      {call.transcript && call.transcript.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {call.transcript.map((t, i) => (
            <li key={i} className={cn('flex', t.role === 'user' ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[85%] rounded-2xl px-3.5 py-2 text-[13px]', t.role === 'user' ? 'bg-[var(--accent-bg)] text-[var(--text-h)]' : 'bg-[var(--bg)] text-[var(--text)]')}>
                <p className="mb-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{t.role === 'user' ? 'Client' : 'AI agent'}</p>
                {t.text}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-[var(--text-muted)]">{call.status === 'connected' ? 'No transcript was returned for this call.' : 'There is no conversation to show.'}</p>
      )}
      <p className="mt-3 text-[11.5px] text-[var(--text-muted)]">Transcripts are shown in English, translated if the call was in another language.</p>
    </Panel>
  )
}

function RecordingCard({ callId }: { callId: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )

  async function load() {
    setLoading(true)
    setError(null)
    try {
      setUrl(URL.createObjectURL(await fetchVoiceRecording(callId)))
    } catch {
      setError('The recording could not be loaded. It may not be ready yet.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Panel title="Recording">
      {url ? (
        <audio controls autoPlay src={url} className="w-full" />
      ) : (
        <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
          {loading ? <Spinner size={13} /> : <Headphones size={13} />} {loading ? 'Loading…' : 'Load recording'}
        </Button>
      )}
      {error && <p className="mt-2 text-[12.5px] text-[var(--error)]">{error}</p>}
    </Panel>
  )
}
