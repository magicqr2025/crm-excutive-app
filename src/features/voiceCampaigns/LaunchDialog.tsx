import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { previewAudience, type CreateCampaignInput } from '@/api/voiceCampaignsApi'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { errorText } from '@/features/team/teamUtils'
import { rupees } from '@/features/voiceSettings/voiceUi'
import { formatDateTime } from '@/lib/dateFormat'
import { dayShort, exampleSpend, IST, mostCalls, SPEEDS, typedCountOk, waitLabel } from './campaignUi'

const EXAMPLE_MINUTES = 2

/**
 * The last look before people are phoned. The audience is counted fresh here, and the person must type that exact
 * number, so a launch is never a stray tap and never based on a count that has gone out of date.
 */
export function LaunchDialog({ body, purposeName, rate, busy, onLaunch, onClose }: { body: CreateCampaignInput; purposeName: string; rate: number | null; busy: boolean; onLaunch: () => void; onClose: () => void }) {
  const [typed, setTyped] = useState('')
  const audience = useQuery({ queryKey: ['voice-audience-final', JSON.stringify(body.config)], queryFn: () => previewAudience(body.config), refetchOnMount: 'always', refetchOnWindowFocus: false, gcTime: 0, retry: false })
  const ready = audience.isFetchedAfterMount && !audience.isError && audience.data !== undefined
  const a = audience.data
  const count = ready ? a!.count : 0
  const blocked = ready && (a!.over_limit || a!.count === 0)
  const close = () => !busy && onClose()

  const speed = SPEEDS.find((s) => s.value === body.attempts_per_second)?.label.split(':')[0] ?? `${body.attempts_per_second} calls per second`
  const retries = body.max_retries === 0 ? 'No retries' : `Up to ${body.max_retries} ${body.max_retries === 1 ? 'retry' : 'retries'}, every ${waitLabel(body.retry_interval_minutes)}`
  const rows: [string, string][] = [
    ['Name', body.name],
    ['Calls are for', purposeName],
    ['Starts', formatDateTime(body.start_at, IST)],
    ['Ends', formatDateTime(body.end_at, IST)],
    ['Days', body.allowed_days.length === 7 ? 'Every day' : body.allowed_days.map(dayShort).join(', ')],
    ['Daily window', `${body.allowed_start_time} to ${body.allowed_end_time}`],
    ['Speed', speed],
    ['Retries', retries],
  ]

  return (
    <Dialog open onClose={close} variant="sheet" className="sm:max-w-md">
      <Dialog.Header>
        <Dialog.Title>Start this campaign?</Dialog.Title>
        <Dialog.CloseButton onClose={close} />
      </Dialog.Header>
      <Dialog.Body className="space-y-4 text-[13.5px] text-[var(--text)]">
        {audience.isError ? (
          <p role="alert" className="text-[var(--error)]">
            {errorText(audience.error)} Nothing was started.
          </p>
        ) : !ready ? (
          <PageLoader label="Counting who would be called…" />
        ) : (
          <>
            <div className="rounded-xl bg-[var(--warning-bg)] px-3.5 py-3">
              <p className="flex items-start gap-2 text-[var(--text-h)]">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                <span>
                  <span className="font-semibold tabular-nums">{a!.count.toLocaleString()} real people</span> will be phoned by an AI agent
                  {a!.count > 0 && body.max_retries > 0 ? `, up to ${mostCalls(a!.count, body.max_retries).toLocaleString()} calls with retries` : ''}.
                </span>
              </p>
              {(a!.invalid_phone > 0 || a!.do_not_call > 0) && (
                <p className="mt-1 pl-6 text-[12.5px] text-[var(--text-muted)]">
                  Left out: {a!.invalid_phone} without a valid number, {a!.do_not_call} marked do-not-call.
                </p>
              )}
            </div>
            {a!.over_limit && <p className="text-[var(--error)]">A campaign can have at most {a!.limit.toLocaleString()} contacts. Go back and narrow who to call.</p>}
            {a!.count === 0 && <p className="text-[var(--error)]">No contacts match this audience. Go back and change who to call.</p>}

            <dl className="space-y-1.5 text-[13px]">
              {rows.map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-[var(--text-muted)]">{k}</dt>
                  <dd className="min-w-0 break-words text-right text-[var(--text-h)]">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="text-[12px] text-[var(--text-muted)]">
              Times are India time. Sarvam charges your account for each connected minute{rate !== null ? ` (about ${rupees(rate)} a minute)` : ''}.
              {rate !== null && a!.count > 0 ? ` For example, if everyone answered and talked for ${EXAMPLE_MINUTES} minutes it would be about ${rupees(exampleSpend(a!.count, EXAMPLE_MINUTES, rate))}.` : ''} This is an illustration, not a quote.
            </p>
            <p className="text-[12px] text-[var(--text-muted)]">You can pause or cancel it afterwards, but calls already made can’t be taken back.</p>

            {!blocked && (
              <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-[var(--text-h)]">Type {a!.count.toLocaleString('en-US').replace(/,/g, '')} to confirm</span>
                <Input value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="numeric" autoComplete="off" className="h-11" />
              </label>
            )}
          </>
        )}
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="secondary" onClick={close} disabled={busy}>
          Go back
        </Button>
        <Button onClick={onLaunch} disabled={busy || !ready || blocked || !typedCountOk(typed, count)}>
          {busy ? 'Starting…' : 'Start calling'}
        </Button>
      </Dialog.Footer>
    </Dialog>
  )
}
