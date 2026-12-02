import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { fetchVoiceCallsCsv, fetchVoiceReport, type StatsSummary } from '@/api/voiceReportsApi'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { Section, TeamHeader } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { rupees } from '@/features/voiceSettings/voiceUi'
import { useAuthStore } from '@/store/useAuthStore'
import { Chips } from './Chips'
import { dayLabel, fromFor, hourLabel, percent, RANGES, saveFile } from './callsUi'

const RANGE_OPTIONS = RANGES.map((r) => ({ value: r.days, label: r.label }))
const DAYS_SHOWN = 14

/** Admin: how the AI calls are doing, by purpose, campaign, day and hour. */
export function VoiceReportsPage() {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const toast = useToast()
  const [days, setDays] = useState(30)
  // Worked out when a period is chosen; a fresh time on every redraw would ask the server again and again.
  const [from, setFrom] = useState(() => fromFor(30))
  const [showAllDays, setShowAllDays] = useState(false)
  const [exporting, setExporting] = useState(false)
  const report = useQuery({ queryKey: ['voice', 'report', businessId, from], queryFn: () => fetchVoiceReport({ from }) })
  const data = report.data

  async function exportCsv() {
    setExporting(true)
    try {
      saveFile(await fetchVoiceCallsCsv({ from }), `ai-calls-last-${days}-days.csv`)
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
    } finally {
      setExporting(false)
    }
  }

  const byDay = data ? [...data.by_day].reverse() : []
  const dayRows = showAllDays ? byDay : byDay.slice(0, DAYS_SHOWN)
  const maxDay = Math.max(1, ...dayRows.map((d) => d.total))
  const hours = data?.by_hour.filter((h) => h.total > 0) ?? []
  const maxHour = Math.max(1, ...hours.map((h) => h.total))

  return (
    <div className="flex h-full flex-col">
      <TeamHeader title="AI call reports" subtitle="How your AI voice calls are doing." backTo="/admin/voice" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          <Chips
            label="Period"
            value={days}
            options={RANGE_OPTIONS}
            onChange={(d) => {
              setDays(d)
              setFrom(fromFor(d))
              setShowAllDays(false)
            }}
          />

          {report.isLoading ? (
            <PageLoader />
          ) : report.isError && !data ? (
            <div className="space-y-3 py-10 text-center">
              <p role="alert" className="text-[13px] text-[var(--error)]">
                {errorText(report.error)}
              </p>
              <Button variant="secondary" size="sm" onClick={() => void report.refetch()}>
                Try again
              </Button>
            </div>
          ) : data ? (
            <>
              {data.truncated && <p className="rounded-2xl bg-[var(--warning-bg)] px-4 py-3 text-[12.5px] text-[var(--text-h)]">This period has more calls than a report can add up, so these numbers cover the newest ones only. Choose a shorter period for exact numbers.</p>}

              <Section title={`Last ${days} days`} hint="An estimate from your call minutes. Your Sarvam bill is the real figure.">
                <Totals t={data.totals} />
              </Section>

              {data.totals.total === 0 ? (
                <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">No AI calls in this period.</p>
              ) : (
                <>
                  <Breakdown title="By call purpose" hint="Which agent got the best results." rows={data.by_agent} />
                  {data.by_campaign.length > 0 && <Breakdown title="By campaign" hint="The 25 with the most calls." rows={data.by_campaign} />}

                  <Section title="By day" hint="Calls placed, and how many were answered.">
                    <ul className="space-y-2">
                      {dayRows.map((d) => (
                        <Bar key={d.date} label={dayLabel(d.date)} total={d.total} connected={d.connected} max={maxDay} />
                      ))}
                    </ul>
                    {byDay.length > DAYS_SHOWN && (
                      <Button variant="secondary" size="sm" onClick={() => setShowAllDays((v) => !v)}>
                        {showAllDays ? 'Show fewer days' : `Show all ${byDay.length} days`}
                      </Button>
                    )}
                  </Section>

                  <Section title="Best time to call" hint="Answer rate by the hour the call was placed (India time).">
                    <ul className="space-y-2">
                      {hours.map((h) => (
                        <Bar key={h.hour} label={hourLabel(h.hour)} total={h.total} connected={h.connected} max={maxHour} rate={h.answer_rate} />
                      ))}
                    </ul>
                  </Section>
                </>
              )}

              <Section title="Export" hint="Every call in this period, newest 10,000, as a spreadsheet file.">
                <p className="text-[12px] text-[var(--text-muted)]">The file has your customers’ names, phone numbers and call summaries. Keep it safe.</p>
                <Button variant="secondary" onClick={() => void exportCsv()} disabled={exporting}>
                  <Download size={14} /> {exporting ? 'Preparing…' : 'Download calls (CSV)'}
                </Button>
              </Section>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-[var(--surface-hover)] px-2 py-3 text-center">
      <p className="text-[16px] font-semibold tabular-nums text-[var(--text-h)]">{value}</p>
      <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">{label}</p>
    </div>
  )
}

function Totals({ t }: { t: StatsSummary }) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        <Tile label="Calls" value={t.total.toLocaleString()} />
        <Tile label="Answered" value={t.connected.toLocaleString()} />
        <Tile label="Answer rate" value={percent(t.answer_rate)} />
        <Tile label="Talk time (min)" value={t.talk_minutes.toLocaleString()} />
        <Tile label="Estimated spend" value={rupees(t.estimated_spend)} />
        <Tile label="Average call" value={t.avg_duration_label ?? '—'} />
        <Tile label="Average score" value={t.avg_score === null ? '—' : String(t.avg_score)} />
        <Tile label="Hot leads (70+)" value={t.hot_leads.toLocaleString()} />
        <Tile label="Not answered" value={(t.no_answer + t.busy + t.failed).toLocaleString()} />
      </div>
      {t.queued > 0 && <p className="text-[12px] text-[var(--text-muted)]">{t.queued} call{t.queued === 1 ? ' is' : 's are'} still in progress and not counted in the answer rate.</p>}
    </div>
  )
}

function Breakdown({ title, hint, rows }: { title: string; hint: string; rows: (StatsSummary & { id: string; name: string })[] }) {
  return (
    <Section title={title} hint={hint}>
      <ul className="space-y-2.5">
        {rows.map((r) => (
          <li key={r.id} className="rounded-xl ring-1 ring-[var(--border)] px-3 py-2.5">
            <p className="break-words text-[14px] font-semibold text-[var(--text-h)]">{r.name}</p>
            <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">
              {r.total.toLocaleString()} calls · {percent(r.answer_rate)} answered · {r.talk_minutes.toLocaleString()} min · {rupees(r.estimated_spend)}
            </p>
            {(r.avg_score !== null || r.hot_leads > 0) && (
              <p className="text-[12.5px] text-[var(--text-muted)]">
                {r.avg_score !== null ? `Average score ${r.avg_score}` : ''}
                {r.avg_score !== null && r.hot_leads > 0 ? ' · ' : ''}
                {r.hot_leads > 0 ? `${r.hot_leads} hot lead${r.hot_leads === 1 ? '' : 's'}` : ''}
              </p>
            )}
          </li>
        ))}
      </ul>
    </Section>
  )
}

/** One row of a simple bar chart: the bar is the calls placed, the darker part is those answered. */
function Bar({ label, total, connected, max, rate }: { label: string; total: number; connected: number; max: number; rate?: number | null }): ReactNode {
  return (
    <li className="flex items-center gap-2 text-[12.5px]">
      <span className="w-12 shrink-0 text-[var(--text-muted)]">{label}</span>
      <span className="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--surface-hover)]" role="img" aria-label={`${total} calls, ${connected} answered`}>
        <span className="relative block h-full rounded-full bg-[var(--accent-bg)]" style={{ width: `${Math.max(2, (total / max) * 100)}%` }}>
          <span className="absolute inset-y-0 left-0 rounded-full bg-[var(--accent)]" style={{ width: `${total > 0 ? (connected / total) * 100 : 0}%` }} />
        </span>
      </span>
      <span className="w-24 shrink-0 text-right tabular-nums text-[var(--text-h)]">
        {connected}/{total}
        {rate !== undefined && rate !== null ? ` · ${rate}%` : ''}
      </span>
    </li>
  )
}
