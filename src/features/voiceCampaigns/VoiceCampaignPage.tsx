import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Pause, Play, Square } from 'lucide-react'
import { actOnCampaign, campaignKey, CAMPAIGNS_KEY, fetchCampaign, type CampaignAction } from '@/api/voiceCampaignsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { Section, TeamHeader } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { percent } from '@/features/voiceCalls/callsUi'
import { formatDateTime } from '@/lib/dateFormat'
import { ACTIONS, dayShort, IST, isLive, retrySummary, SPEEDS, STATUS } from './campaignUi'

const BACK = '/admin/voice/campaigns'

const COPY: Record<CampaignAction, { title: string; label: string; body: string }> = {
  pause: { title: 'Pause this campaign?', label: 'Pause', body: 'Calling stops. People already on a call finish it, and nobody else is phoned until you resume. You can resume at any time before it ends.' },
  resume: { title: 'Resume this campaign?', label: 'Resume calling', body: 'Calling starts again where it stopped, inside the daily window. People will be phoned, and call minutes are charged to your Sarvam account.' },
  cancel: { title: 'Cancel this campaign for good?', label: 'Stop it for good', body: 'Calls already in progress finish, and nobody else is phoned. A cancelled campaign can’t be started again: you would have to make a new one.' },
}

/** Admin: one voice campaign, how it is going, and the controls to pause, resume or stop it. */
export function VoiceCampaignPage() {
  const { campaignId = '' } = useParams()
  const toast = useToast()
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: campaignKey(campaignId),
    queryFn: () => fetchCampaign(campaignId),
    enabled: Boolean(campaignId),
    // A live campaign changes by itself.
    refetchInterval: (q) => (q.state.data && isLive(q.state.data.status) ? 20_000 : false),
  })
  const [action, setAction] = useState<CampaignAction | null>(null)
  const [busy, setBusy] = useState(false)
  const c = query.data

  /** The status is read again first, so a button is never acted on from a stale screen. */
  async function ask(a: CampaignAction) {
    setBusy(true)
    try {
      const result = await query.refetch()
      const fresh = result.data
      if (result.isError || !fresh) {
        toast.show({ title: 'Could not check the campaign. Nothing was changed.', tone: 'error' })
        return
      }
      if (!ACTIONS[a].allowedFrom.includes(fresh.status)) {
        toast.show({ title: `This campaign is now “${STATUS[fresh.status].label}”, so it can’t be ${ACTIONS[a].done}.`, tone: 'error' })
        return
      }
      setAction(a)
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  async function confirm() {
    if (!action) return
    setBusy(true)
    try {
      const updated = await actOnCampaign(campaignId, action)
      queryClient.setQueryData(campaignKey(campaignId), (old: typeof c) => (old ? { ...old, ...updated } : updated))
      void queryClient.invalidateQueries({ queryKey: CAMPAIGNS_KEY })
      toast.show({ title: `Sarvam reports it as “${STATUS[updated.status].label}”`, tone: 'success' })
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      void query.refetch()
    } finally {
      setBusy(false)
      setAction(null)
    }
  }

  const days = c?.allowed_schedule.allowed_days
  const speed = c ? (SPEEDS.find((s) => s.value === c.attempts_per_second)?.label.split(':')[0] ?? `${c.attempts_per_second} calls per second`) : ''

  return (
    <div className="flex h-full flex-col">
      <TeamHeader title={c?.name ?? 'Voice campaign'} subtitle={c?.agent_name ?? undefined} backTo={BACK} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          {query.isLoading ? (
            <PageLoader />
          ) : query.isError && !c ? (
            <div className="space-y-3 py-10 text-center">
              <p role="alert" className="text-[13px] text-[var(--error)]">
                {errorText(query.error)}
              </p>
              <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
                Try again
              </Button>
            </div>
          ) : c ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={STATUS[c.status].tone}>{STATUS[c.status].label}</Badge>
                {c.description && <span className="text-[12.5px] text-[var(--text-muted)]">{c.description}</span>}
              </div>
              {c.status === 'failed' && <p className="rounded-2xl bg-[var(--error-bg)] px-4 py-3 text-[12.5px] text-[var(--text-h)]">This campaign did not start{c.error ? `: ${c.error}` : '.'} Nobody was called from it.</p>}

              {isLive(c.status) && (
                <Section title="Controls" hint="Changes take effect with Sarvam straight away.">
                  <div className="flex flex-wrap gap-2">
                    {ACTIONS.pause.allowedFrom.includes(c.status) && (
                      <Button variant="secondary" onClick={() => void ask('pause')} disabled={busy}>
                        <Pause size={14} /> Pause
                      </Button>
                    )}
                    {ACTIONS.resume.allowedFrom.includes(c.status) && (
                      <Button variant="secondary" onClick={() => void ask('resume')} disabled={busy}>
                        <Play size={14} /> Resume
                      </Button>
                    )}
                    {ACTIONS.cancel.allowedFrom.includes(c.status) && (
                      <Button variant="secondary" onClick={() => void ask('cancel')} disabled={busy}>
                        <Square size={14} /> Cancel campaign
                      </Button>
                    )}
                  </div>
                </Section>
              )}

              <Section title="How it is going" hint="Updates by itself while the campaign is live.">
                <div className="grid grid-cols-3 gap-2">
                  <Tile label="Contacts" value={c.estimated_count} />
                  <Tile label="Reached" value={c.contacts_reached ?? 0} />
                  <Tile label="Calls made" value={c.counts.attempts} />
                  <Tile label="Answered" value={c.counts.connected} />
                  <Tile label="No answer" value={c.counts.no_answer} />
                  <Tile label="Busy" value={c.counts.busy} />
                  <Tile label="Failed" value={c.counts.failed} />
                  <Tile label="Waiting" value={c.counts.queued} />
                  <Tile label="Answer rate" value={percent(c.answer_rate)} />
                </div>
                {c.skipped_count > 0 && <p className="text-[12px] text-[var(--text-muted)]">{c.skipped_count.toLocaleString()} left out: no valid number, marked do-not-call, or refused by Sarvam.</p>}
                <Link to={`/admin/voice/calls?campaign=${c.id}`} className="inline-block text-[13px] font-semibold text-[var(--accent-strong)] underline">
                  See the calls
                </Link>
              </Section>

              <Section title="Schedule" hint="India time.">
                <dl className="space-y-2 text-[13px]">
                  <Row label="Starts" value={formatDateTime(c.start_at, IST)} />
                  <Row label="Ends" value={formatDateTime(c.end_at, IST)} />
                  <Row label="Days" value={days?.length === 7 ? 'Every day' : (days ?? []).map(dayShort).join(', ') || '—'} />
                  <Row label="Daily window" value={`${c.allowed_schedule.allowed_start_time ?? '—'} to ${c.allowed_schedule.allowed_end_time ?? '—'}`} />
                  <Row label="Speed" value={speed} />
                  <Row label="Retries" value={retrySummary(c)} />
                </dl>
              </Section>
            </>
          ) : null}
        </div>
      </div>

      {action && (
        <ConfirmDialog title={COPY[action].title} confirmLabel={COPY[action].label} busy={busy} onConfirm={() => void confirm()} onClose={() => setAction(null)}>
          <p>{COPY[action].body}</p>
        </ConfirmDialog>
      )}
    </div>
  )
}

function Tile({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl bg-[var(--surface-hover)] px-2 py-3 text-center">
      <p className="text-[16px] font-semibold tabular-nums text-[var(--text-h)]">{typeof value === 'number' ? value.toLocaleString() : value}</p>
      <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">{label}</p>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-[var(--text-muted)]">{label}</dt>
      <dd className="min-w-0 break-words text-right text-[var(--text-h)]">{value}</dd>
    </div>
  )
}
