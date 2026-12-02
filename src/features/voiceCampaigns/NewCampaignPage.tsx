import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Users } from 'lucide-react'
import { CAMPAIGNS_KEY, createCampaign, fetchCampaignsPage, previewAudience, type AudienceConfig } from '@/api/voiceCampaignsApi'
import { fetchGroups } from '@/api/leadSetupApi'
import { useLabels } from '@/api/queries'
import { fetchPurposes, fetchVoiceStatus, fetchVoiceUsage, VOICE_PURPOSES_KEY, VOICE_STATUS_KEY, VOICE_USAGE_KEY, type VoiceStatus } from '@/api/voiceSettingsApi'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { MultiSelectField } from '@/components/ui/MultiSelectField'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { COUNTRIES } from '@/features/broadcast/create/campaignDraft'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { SaveBar, Section, TeamHeader, ToggleRow } from '@/features/team/teamParts'
import { SELECT_CLASSES, errorText } from '@/features/team/teamUtils'
import { ApiError } from '@/lib/apiClient'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/useAuthStore'
import { audienceOf, campaignBody, campaignProblem, DAYS, dayShort, emptyForm, LIVE_STATUSES, RETRY_WAITS, SPEEDS, waitLabel, type CampaignForm } from './campaignUi'
import { LaunchDialog } from './LaunchDialog'

const BACK = '/admin/voice/campaigns'
const box = 'rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]'
const DEBOUNCE_MS = 500

/** Admin: set up a voice campaign. Starting it phones real people, so it ends in a review and a typed confirmation. */
export function NewCampaignPage() {
  const status = useQuery({ queryKey: VOICE_STATUS_KEY, queryFn: fetchVoiceStatus })
  const purposes = useQuery({ queryKey: VOICE_PURPOSES_KEY, queryFn: fetchPurposes })
  // Names of campaigns that are running or about to, so the same one can't be launched twice by accident.
  const live = useQuery({ queryKey: [...CAMPAIGNS_KEY, 'names'], queryFn: () => fetchCampaignsPage({ per_page: 100 }), refetchOnMount: 'always' })

  if (status.isLoading || purposes.isLoading || live.isLoading) {
    return (
      <div className="flex h-full flex-col">
        <TeamHeader title="New voice campaign" backTo={BACK} />
        <PageLoader />
      </div>
    )
  }
  const failed = status.error ?? purposes.error ?? live.error
  if (failed || !status.data || !purposes.data || !live.data) {
    return (
      <div className="flex h-full flex-col">
        <TeamHeader title="New voice campaign" backTo={BACK} />
        <div className="space-y-3 px-4 py-10 text-center">
          <p role="alert" className="text-[13px] text-[var(--error)]">
            {failed ? errorText(failed) : 'Could not load.'}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void status.refetch()
              void purposes.refetch()
              void live.refetch()
            }}
          >
            Try again
          </Button>
        </div>
      </div>
    )
  }
  const liveNames = live.data.items.filter((c) => LIVE_STATUSES.includes(c.status)).map((c) => c.name)
  return <Form status={status.data} purposes={purposes.data.filter((p) => p.is_active)} liveNames={liveNames} />
}

function Form({ status, purposes, liveNames }: { status: VoiceStatus; purposes: { id: string; name: string }[]; liveNames: string[] }) {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const labels = useLabels()
  const groups = useQuery({ queryKey: ['lead-setup-groups'], queryFn: fetchGroups })
  const usage = useQuery({ queryKey: VOICE_USAGE_KEY, queryFn: fetchVoiceUsage })
  const [form, setForm] = useState<CampaignForm>(() => emptyForm(Date.now(), status.call_window))
  // The count follows the audience a moment after the filters stop changing.
  const [applied, setApplied] = useState<AudienceConfig>(() => audienceOf(form))
  const timer = useRef<number | undefined>(undefined)
  const [now] = useState(() => Date.now())
  const [showProblems, setShowProblems] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [busy, setBusy] = useState(false)
  // true when a start was sent and it could not be confirmed either way. Starting again could phone people twice.
  const [unclear, setUnclear] = useState(false)
  const [touched, setTouched] = useState(false)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const count = useQuery({ queryKey: ['voice-audience', businessId, JSON.stringify(applied)], queryFn: () => previewAudience(applied), retry: false })
  const labelOptions = useMemo(() => (labels.data ?? []).filter((l) => !l.name.includes(',')).map((l) => ({ value: l.name, label: l.name })), [labels.data])
  const groupOptions = useMemo(() => (groups.data ?? []).map((g) => ({ value: g.id, label: g.name })), [groups.data])

  function patch(p: Partial<CampaignForm>) {
    const next = { ...form, ...p }
    setForm(next)
    setTouched(true)
    if ('includeLabels' in p || 'excludeLabels' in p || 'groupIds' in p || 'country' in p || 'recentOnly' in p) {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setApplied(audienceOf(next)), DEBOUNCE_MS)
    }
  }

  const problem = campaignProblem(form, { now, liveNames })
  const blocked = !status.configured ? 'Voice calls are not set up yet.' : !status.webhook_ready ? 'The server’s public address is not set, so Sarvam would have nowhere to send the results.' : purposes.length === 0 ? 'Create a call purpose first.' : null
  const people = count.data

  function review() {
    setShowProblems(true)
    if (problem || blocked || unclear) return
    setReviewing(true)
  }

  async function launch() {
    setBusy(true)
    const startedAt = Date.now() - 5 * 60 * 1000
    const body = campaignBody(form)
    try {
      const made = await createCampaign(body)
      void queryClient.invalidateQueries({ queryKey: CAMPAIGNS_KEY })
      toast.show({ title: 'Campaign sent to Sarvam', tone: 'success' })
      navigate(`/admin/voice/campaigns/${made.id}`, { replace: true })
    } catch (err) {
      const refused = err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 408
      if (refused) {
        toast.show({ title: errorText(err), tone: 'error' })
        setBusy(false)
        setReviewing(false)
        return
      }
      // Unclear: it may have started. Look before anything is sent again.
      const now = await fetchCampaignsPage({ per_page: 20 }).catch(() => null)
      const found = now?.items.find((c) => c.name === body.name && c.agent_id === body.agent_id && new Date(c.created_at).getTime() >= startedAt)
      void queryClient.invalidateQueries({ queryKey: CAMPAIGNS_KEY })
      if (found) {
        toast.show({ title: 'It reached the server. Check its status here.', tone: found.status === 'failed' ? 'error' : 'success' })
        return navigate(`/admin/voice/campaigns/${found.id}`, { replace: true })
      }
      if (now) {
        toast.show({ title: `${errorText(err)} Nothing was started, so it is safe to try again.`, tone: 'error' })
        setReviewing(false)
      } else {
        setUnclear(true)
        setReviewing(false)
      }
      setBusy(false)
    }
  }

  const purposeName = purposes.find((p) => p.id === form.agentId)?.name ?? ''
  const err = (match: string) => (showProblems && problem?.toLowerCase().includes(match) ? problem : undefined)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <TeamHeader title="New voice campaign" subtitle="An AI agent phones a list of your contacts." backTo={BACK} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          <p className="rounded-2xl bg-[var(--warning-bg)] px-4 py-3 text-[12.5px] text-[var(--text-h)]">This phones real people and costs call minutes. Nothing starts until you review everything and type the number of people.</p>
          {blocked && (
            <p className="flex items-start gap-2 rounded-2xl bg-[var(--error-bg)] px-4 py-3 text-[12.5px] text-[var(--text-h)]">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <span>
                {blocked}{' '}
                <Link to="/admin/voice" className="font-semibold underline">
                  Open voice calls
                </Link>
              </span>
            </p>
          )}
          {unclear && (
            <p role="alert" className="rounded-2xl bg-[var(--error-bg)] px-4 py-3 text-[12.5px] text-[var(--text-h)]">
              We couldn’t confirm whether this campaign started. Starting it again could phone people twice. Check{' '}
              <Link to={BACK} className="font-semibold underline">
                Voice campaigns
              </Link>{' '}
              first.
            </p>
          )}

          <Section title="Campaign" hint="What it is called and what the calls are for.">
            <Field label="Name *" error={err('name')} hint="For example “October EMI reminders”.">
              <Input value={form.name} onChange={(e) => patch({ name: e.target.value })} maxLength={120} className="h-11" />
            </Field>
            <Field label="What are the calls for? *" hint="The call purpose decides which Sarvam agent speaks and what happens after each call." error={err('what the calls')}>
              <select value={form.agentId} onChange={(e) => patch({ agentId: e.target.value })} className={SELECT_CLASSES}>
                <option value="">Choose a purpose…</option>
                {purposes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Note" hint="Optional.">
              <Textarea rows={2} value={form.description} onChange={(e) => patch({ description: e.target.value })} maxLength={150} />
            </Field>
          </Section>

          <Section title="Who to call" hint="Leave everything empty to call every contact with a phone number.">
            <Field label="Only contacts with these labels">
              <MultiSelectField options={labelOptions} value={form.includeLabels} onChange={(includeLabels) => patch({ includeLabels })} allLabel="Any label" />
            </Field>
            <Field label="Never call contacts with these labels">
              <MultiSelectField options={labelOptions} value={form.excludeLabels} onChange={(excludeLabels) => patch({ excludeLabels })} allLabel="No label left out" />
            </Field>
            {groupOptions.length > 0 && (
              <Field label="Only these groups">
                <MultiSelectField options={groupOptions} value={form.groupIds} onChange={(groupIds) => patch({ groupIds })} allLabel="Any group" />
              </Field>
            )}
            <Field label="Country">
              <select value={form.country} onChange={(e) => patch({ country: e.target.value })} className={SELECT_CLASSES}>
                <option value="">Any country</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <div className={box}>
              <ToggleRow title="Only contacts added in the last 30 days" text={form.recentOnly ? 'On.' : 'Off.'} checked={form.recentOnly} onChange={(recentOnly) => patch({ recentOnly })} />
            </div>
            <div className="flex items-start gap-2 rounded-xl bg-[var(--surface-hover)] px-3 py-2.5 text-[13px]">
              <Users size={15} className="mt-0.5 shrink-0 text-[var(--text-muted)]" />
              {count.isPending ? (
                <span className="text-[var(--text-muted)]">Counting…</span>
              ) : people ? (
                <span className="text-[var(--text)]">
                  <span className="font-semibold tabular-nums text-[var(--text-h)]">{people.count.toLocaleString()}</span> contacts would be called
                  {(people.invalid_phone > 0 || people.do_not_call > 0) && <span className="text-[var(--text-muted)]"> · left out: {people.invalid_phone} without a valid number, {people.do_not_call} marked do-not-call</span>}
                  {people.over_limit && <span className="block text-[var(--error)]">A campaign can have at most {people.limit.toLocaleString()} contacts. Narrow the filters.</span>}
                </span>
              ) : (
                <span className="text-[var(--error)]">{errorText(count.error)}</span>
              )}
            </div>
            <p className="text-[12px] text-[var(--text-muted)]">Contacts with the label “DND” or “Do not call” are never called. Sarvam also keeps its own do-not-disturb list for your workspace. The count is checked again before it starts.</p>
          </Section>

          <Section title="When to call" hint="India time. Sarvam only dials inside the daily window, on the days you pick.">
            <Field label="Starts *" hint="It can’t start sooner than 2 minutes from now." error={err('start')}>
              <Input type="datetime-local" value={form.startAt} onChange={(e) => patch({ startAt: e.target.value })} />
            </Field>
            <Field label="Ends *" hint="Calls still waiting at this time are dropped." error={err('end time')}>
              <Input type="datetime-local" value={form.endAt} onChange={(e) => patch({ endAt: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Daily window starts">
                <Input type="time" value={form.windowStart} onChange={(e) => patch({ windowStart: e.target.value })} className="h-11" />
              </Field>
              <Field label="Daily window ends" error={err('daily calling window')}>
                <Input type="time" value={form.windowEnd} onChange={(e) => patch({ windowEnd: e.target.value })} className="h-11" />
              </Field>
            </div>
            <Field label="Days" error={err('day')}>
              <div className="flex flex-wrap gap-2">
                {DAYS.map((d) => {
                  const on = form.days.includes(d)
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      onClick={() => patch({ days: on ? form.days.filter((x) => x !== d) : [...form.days, d] })}
                      className={cn('h-10 min-w-12 rounded-full px-3 text-[13px] font-medium', on ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface)] text-[var(--text-h)] ring-1 ring-[var(--border)]')}
                    >
                      {dayShort(d)}
                    </button>
                  )
                })}
              </div>
            </Field>
          </Section>

          <Section title="Speed and retries" hint="Each retry is another call to the same person.">
            <Field label="Dialling speed" hint="Slower is gentler on your phone lines.">
              <select value={form.speed} onChange={(e) => patch({ speed: Number(e.target.value) })} className={SELECT_CLASSES}>
                {SPEEDS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Retry up to">
              <select value={form.maxRetries} onChange={(e) => patch({ maxRetries: Number(e.target.value) })} className={SELECT_CLASSES}>
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n === 0 ? 'Don’t retry' : `${n} time${n > 1 ? 's' : ''}`}
                  </option>
                ))}
              </select>
            </Field>
            {form.maxRetries > 0 && (
              <>
                <Field label="Wait between tries">
                  <select value={form.retryMinutes} onChange={(e) => patch({ retryMinutes: Number(e.target.value) })} className={SELECT_CLASSES}>
                    {RETRY_WAITS.map((m) => (
                      <option key={m} value={m}>
                        {waitLabel(m)}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className={cn(box, 'divide-y divide-[var(--border)]')}>
                  {([['busy', 'Line busy'], ['no_answer', 'No answer'], ['failed', 'Call failed']] as const).map(([key, label]) => (
                    <ToggleRow key={key} title={`Retry when: ${label}`} text={form.retryOn[key] ? 'On.' : 'Off.'} checked={form.retryOn[key]} onChange={(v) => patch({ retryOn: { ...form.retryOn, [key]: v } })} />
                  ))}
                </div>
              </>
            )}
          </Section>

          <Section title="Consent" hint="Required before any call is made.">
            <div className={box}>
              <ToggleRow
                title="These people agreed to be called"
                text={form.consent ? 'Confirmed.' : 'I confirm these contacts have agreed to be called, and that this follows telemarketing and do-not-disturb rules where I operate.'}
                checked={form.consent}
                onChange={(consent) => patch({ consent })}
              />
            </div>
            {showProblems && problem?.includes('agreed') && <p className="text-[12.5px] text-[var(--error)]">{problem}</p>}
          </Section>
        </div>
      </div>

      <SaveBar note={showProblems && problem ? <span className="text-[var(--error)]">{problem}</span> : 'You review everything before it starts.'}>
        <Button variant="secondary" onClick={() => (touched ? setLeaving(true) : navigate(BACK))} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={review} disabled={busy || Boolean(blocked) || unclear || Boolean(people?.over_limit) || people?.count === 0}>
          Review and start
        </Button>
      </SaveBar>

      {reviewing && <LaunchDialog body={campaignBody(form)} purposeName={purposeName} rate={usage.data?.rate_per_minute ?? null} busy={busy} onLaunch={() => void launch()} onClose={() => setReviewing(false)} />}
      {leaving && (
        <ConfirmDialog title="Discard this campaign?" confirmLabel="Discard" busy={false} onConfirm={() => navigate(BACK)} onClose={() => setLeaving(false)}>
          <p>What you filled in will be lost. Nothing has been started.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
