import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check, PhoneCall, PhoneOff, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { CalendarField } from '@/components/ui/CalendarField'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { useToast } from '@/components/ui/useToast'
import { useCreateCallLog, useLeadFlags, useLeadStageTypes, useLeadStatuses } from '@/api/queries'
import { fetchContactActiveFollowups, updateFollowup, type CallOutcome, type CrmLead } from '@/api/crmApi'
import { cn } from '@/lib/utils'

const NOT_CONNECTED_REASONS = [
  'Did not pick',
  'Busy in another call',
  'User disconnected the call',
  'Switch off',
  'Out of coverage area / Network issue',
  'Other reason',
]
const QUICK_FOLLOWUPS = [
  { label: 'In 1 hour', hours: 1 },
  { label: 'In 6 hours', hours: 6 },
  { label: 'Tomorrow', hours: 24 },
]

// The next follow-up's time, picked in two app dropdowns so no list can run off the screen.
const HOUR_OPTIONS = [
  { value: '', label: 'Hour' },
  ...Array.from({ length: 24 }, (_, h) => ({ value: String(h).padStart(2, '0'), label: `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}` })),
]
const MINUTE_OPTIONS = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0')).map((m) => ({ value: m, label: `${m} min` }))

function formatElapsed(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

interface DispositionFormProps {
  lead: CrmLead
  onSubmitted: () => void
  /** Set when the call was started from this follow-up's page: this call closes it even if it isn't due yet. */
  followupId?: string
}

// YYYY-MM-DD of a local date (not toISOString, which is the UTC day and wrong late at night in India).
function localYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Today's IST day, which follow-up dates are stored in.
function istTodayYmd(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
}

export function DispositionForm({ lead, onSubmitted, followupId }: DispositionFormProps) {
  const queryClient = useQueryClient()
  const { data: leadStatuses = [] } = useLeadStatuses()
  const { data: stageTypes = [] } = useLeadStageTypes()
  const createCallLog = useCreateCallLog()
  const { show } = useToast()

  const [elapsed, setElapsed] = useState(0)
  const [timerStopped, setTimerStopped] = useState(false)
  const [outcome, setOutcome] = useState<CallOutcome | null>(null)
  const [reason, setReason] = useState('')
  const [stageTypeId, setStageTypeId] = useState('')
  const [leadStatusId, setLeadStatusId] = useState('')
  const [remark, setRemark] = useState('')
  const [quickHours, setQuickHours] = useState<number | null>(null)
  const [customDate, setCustomDate] = useState('')
  const [customHour, setCustomHour] = useState('')
  const [customMinute, setCustomMinute] = useState('00')
  // Counts only once both the date and the hour are chosen.
  const customDateTime = customDate && customHour ? `${customDate}T${customHour}:${customMinute}` : ''
  const customUnfinished = Boolean(customDate) !== Boolean(customHour)
  function clearCustom() {
    setCustomDate('')
    setCustomHour('')
    setCustomMinute('00')
  }
  // One flag per call (or none), from the business's active flags.
  const { data: allFlags = [] } = useLeadFlags()
  const pickableFlags = allFlags.filter((f) => f.active)
  const [flagId, setFlagId] = useState<string | null>(null)
  const [flagNote, setFlagNote] = useState('')

  // Reset the form whenever a new lead is loaded (sequential auto-advance
  // reuses this component across leads rather than remounting it). Flags
  // describe THIS call, not a standing edit of the lead — reset blank every
  // time, same as outcome/reason/remark above, rather than pre-filling from
  // whatever an earlier call already flagged.
  useEffect(() => {
    setElapsed(0)
    setTimerStopped(false)
    setOutcome(null)
    setReason('')
    setStageTypeId('')
    setLeadStatusId('')
    setRemark('')
    setQuickHours(null)
    clearCustom()
    setFlagId(null)
    setFlagNote('')
  }, [lead.id])

  // Timer runs automatically from when the lead is opened until submit -- no
  // CTI/telephony integration exists, so this is the closest proxy for call
  // duration around the executive's own phone call.
  useEffect(() => {
    if (timerStopped) return
    const id = setInterval(() => setElapsed((s) => s + 1), 1000)
    return () => clearInterval(id)
  }, [lead.id, timerStopped])

  const anyFlagOn = flagId !== null
  const outcomeValid = outcome === 'connected' ? leadStatusId.length > 0 : outcome === 'not_connected' ? reason.length > 0 : false
  const hasNext = quickHours !== null || customDateTime !== ''
  // A picked date & time can't be in the past (a minute of slack).
  const nextInPast = quickHours === null && customDateTime !== '' && new Date(customDateTime).getTime() < Date.now() - 60_000
  // Not connected: the client must be tried again, so a next follow-up is required.
  const nextRequired = outcome === 'not_connected'
  const valid = outcomeValid && (!anyFlagOn || flagNote.trim().length > 0) && !nextInPast && !customUnfinished && (!nextRequired || hasNext)

  // The call result, written as the note on the follow-up(s) this call closes.
  function callNote(): string {
    const status = leadStatuses.find((s) => s.id === leadStatusId)?.lead_status
    const head = outcome === 'connected' ? `Connected${status ? ` — ${status}` : ''}` : `Not connected — ${reason}`
    return (remark.trim() ? `${head}: ${remark.trim()}` : head).slice(0, 2000)
  }

  // Flags are mutually exclusive — checking one clears the others;
  // unchecking the active one leaves none selected.
  function selectFlag(id: string, checked: boolean) {
    setFlagId(checked ? id : null)
  }

  async function submit() {
    if (!outcome || !valid) return
    setTimerStopped(true)
    let followupDate: string | undefined
    let followupTime: string | undefined
    if (quickHours !== null) {
      const target = new Date(Date.now() + quickHours * 60 * 60 * 1000)
      followupDate = localYmd(target)
      followupTime = `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}:00`
    } else if (customDateTime) {
      const target = new Date(customDateTime)
      followupDate = customDateTime.slice(0, 10)
      followupTime = `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}:00`
    }

    // The open follow-ups this call answers: the one it was started from, plus any of this lead's that are
    // due today or overdue. Read before saving, so the next follow-up this call books isn't closed too.
    let toClose: string[] = followupId ? [followupId] : []
    try {
      const today = istTodayYmd()
      const open = await fetchContactActiveFollowups(lead.contact_id)
      toClose = [...new Set([...toClose, ...open.filter((f) => f.followup_date.slice(0, 10) <= today).map((f) => f.id)])]
    } catch {
      // Couldn't look them up; still save the call and close the one it was started from.
    }

    createCallLog.mutate(
      {
        leadId: lead.id,
        outcome,
        ...(outcome === 'not_connected' ? { reason } : {}),
        ...(outcome === 'connected' ? { leadStatusId } : {}),
        ...(remark.trim() ? { remark: remark.trim() } : {}),
        ...(followupDate ? { followupDate } : {}),
        ...(followupTime ? { followupTime } : {}),
        flagId,
        flagNote: flagNote.trim(),
      },
      {
        onSuccess: async () => {
          const note = callNote()
          const results = await Promise.allSettled(toClose.map((id) => updateFollowup(id, { status: '2', note })))
          const failed = results.some((r) => r.status === 'rejected')
          // The call may also have booked the next follow-up.
          queryClient.invalidateQueries({ queryKey: ['my-followups'] })
          queryClient.invalidateQueries({ queryKey: ['lead-activity'] })
          if (failed) {
            show({ title: 'Call saved, but the follow-up was not closed', description: 'Complete it from the Follow-ups page.', tone: 'error' })
          } else {
            show({ title: 'Call outcome saved', description: toClose.length > 0 ? 'Follow-up completed.' : undefined, tone: 'success' })
          }
          onSubmitted()
        },
        onError: (err) => show({ title: err instanceof Error ? err.message : 'Failed to save call outcome', tone: 'error' }),
      },
    )
  }

  const box = 'space-y-3 rounded-2xl bg-[var(--surface-hover)] p-3.5'
  const heading = 'text-[14px] font-semibold text-[var(--text-h)]'
  const clearButton = 'flex h-8 shrink-0 items-center gap-1 rounded-full bg-[var(--error-bg)] px-3 text-[12.5px] font-semibold text-[var(--error)]'
  const textArea = 'w-full resize-none rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text-h)]'
  // A tappable row around a real radio or tick box.
  const row = (on: boolean) =>
    cn('flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border bg-[var(--surface)] px-3 py-2 text-[13.5px] text-[var(--text-h)]', on ? 'border-[var(--accent)] font-semibold ring-2 ring-[var(--accent-bg)]' : 'border-[var(--border)]')
  const outcomeButton = (on: boolean, color: string) => ({
    className: cn('flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border-2 text-[13.5px] font-semibold', on ? 'text-white shadow-sm' : 'bg-[var(--surface)]'),
    style: on ? { background: color, borderColor: color } : { color, borderColor: `color-mix(in oklab, ${color} 35%, transparent)` },
  })

  return (
    <div className="space-y-3 rounded-3xl bg-[var(--surface)] p-4 shadow-sm ring-1 ring-[var(--border)]">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[16px] font-bold text-[var(--text-h)]">Call Status</p>
        <span className="flex items-center gap-1.5 rounded-full bg-[var(--accent-bg)] px-3 py-1.5">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--accent)] motion-reduce:animate-none" />
          <span className="font-mono-num text-[14px] font-semibold text-[var(--accent-strong)]">{formatElapsed(elapsed)}</span>
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" aria-pressed={outcome === 'not_connected'} onClick={() => setOutcome('not_connected')} {...outcomeButton(outcome === 'not_connected', 'var(--error)')}>
          <PhoneOff size={22} aria-hidden />
          Not Connected
        </button>
        <button type="button" aria-pressed={outcome === 'connected'} onClick={() => setOutcome('connected')} {...outcomeButton(outcome === 'connected', 'var(--success)')}>
          <PhoneCall size={22} aria-hidden />
          Yes Connected
        </button>
      </div>

      {outcome === 'not_connected' && (
        <div className={box}>
          <p className={heading}>Please specify the reason? *</p>
          <div className="space-y-1.5">
            {NOT_CONNECTED_REASONS.map((r) => (
              <label key={r} className={row(reason === r)}>
                <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} className="h-4 w-4 shrink-0 accent-[var(--accent)]" />
                {r}
              </label>
            ))}
          </div>
        </div>
      )}

      {outcome === 'connected' && (
        <div className={box}>
          <ChoiceField
            label="Stage *"
            value={stageTypeId}
            options={[{ value: '', label: 'Select stage' }, ...stageTypes.map((s) => ({ value: s.id, label: s.lead_stage }))]}
            onChange={setStageTypeId}
          />
          <div>
            <p className={cn(heading, 'mb-1.5')}>Status *</p>
            <div className="grid grid-cols-2 gap-1.5">
              {leadStatuses
                .filter((s) => s.stage_id === stageTypeId)
                .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0))
                .map((s) => (
                  <label key={s.id} className={row(leadStatusId === s.id)}>
                    <input type="radio" name="status" checked={leadStatusId === s.id} onChange={() => setLeadStatusId(s.id)} className="h-4 w-4 shrink-0 accent-[var(--accent)]" />
                    <span className="min-w-0 break-words">{s.lead_status}</span>
                  </label>
                ))}
            </div>
            {!stageTypeId && <p className="text-[12.5px] text-[var(--text-muted)]">Choose a stage to see its statuses.</p>}
            {stageTypeId && leadStatuses.filter((s) => s.stage_id === stageTypeId).length === 0 && (
              <p className="text-[12.5px] text-[var(--text-muted)]">No statuses configured for this stage yet.</p>
            )}
          </div>
        </div>
      )}

      {outcome && (
        <div className={box}>
          <div className="flex items-center justify-between gap-2">
            <p className={heading}>Select next action{nextRequired ? ' *' : ''}</p>
            {(quickHours !== null || customDate || customHour) && (
              <button
                type="button"
                onClick={() => {
                  setQuickHours(null)
                  clearCustom()
                }}
                className={clearButton}
              >
                <X size={13} aria-hidden /> Clear
              </button>
            )}
          </div>
          {nextRequired && !hasNext && <p className="text-[12.5px] text-[var(--text-muted)]">Not connected — pick when to try again.</p>}
          <div className="grid grid-cols-3 gap-1.5">
            {QUICK_FOLLOWUPS.map((opt) => (
              <button
                key={opt.label}
                type="button"
                aria-pressed={quickHours === opt.hours}
                onClick={() => {
                  setQuickHours((c) => (c === opt.hours ? null : opt.hours))
                  clearCustom()
                }}
                className={cn(
                  'flex h-11 items-center justify-center gap-1 rounded-full border text-[13px] font-semibold',
                  quickHours === opt.hours ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)]',
                )}
              >
                {opt.label}
                {quickHours === opt.hours && <X size={13} />}
              </button>
            ))}
          </div>
          {quickHours !== null && (
            <p className="rounded-xl bg-[var(--accent-bg)] px-3 py-2 text-[13px] font-semibold text-[var(--accent-strong)]">
              Follow-up: {new Date(Date.now() + quickHours * 60 * 60 * 1000).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })}
            </p>
          )}
          <p className="text-[12.5px] font-medium text-[var(--text-muted)]">Or choose your own date and time</p>
          <CalendarField
            label="Date"
            min={localYmd(new Date())}
            value={customDate}
            onChange={(date) => {
              setCustomDate(date)
              setQuickHours(null)
            }}
          />
          <div className="grid grid-cols-2 gap-2">
            <ChoiceField
              label="Hour"
              value={customHour}
              options={HOUR_OPTIONS}
              onChange={(hour) => {
                setCustomHour(hour)
                setQuickHours(null)
              }}
            />
            <ChoiceField label="Minute" value={customMinute} options={MINUTE_OPTIONS} onChange={setCustomMinute} />
          </div>
          {customUnfinished && <p className="text-[12px] text-[var(--error)]">Choose both a date and an hour.</p>}
          {nextInPast && <p className="text-[12px] text-[var(--error)]">Next follow-up can’t be earlier than now.</p>}
          <div>
            <p className={cn(heading, 'mb-1.5')}>Dispose Remark</p>
            <textarea
              value={remark}
              onChange={(e) => setRemark(e.target.value.slice(0, 1500))}
              placeholder="Type here…"
              maxLength={1500}
              className={cn(textArea, 'min-h-[80px]')}
            />
          </div>
        </div>
      )}

      {outcome && (
        <div className={box}>
          <div className="flex items-center justify-between gap-2">
            <p className={heading}>Flags</p>
            {anyFlagOn && (
              <button
                type="button"
                onClick={() => {
                  setFlagId(null)
                  setFlagNote('')
                }}
                className={clearButton}
              >
                <X size={13} aria-hidden /> Clear
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {pickableFlags.map((f) => (
              <label
                key={f.id}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border bg-[var(--surface)] px-3 py-2 text-[13.5px] font-medium text-[var(--text-h)]"
                style={flagId === f.id ? { borderColor: f.color, background: `color-mix(in oklab, ${f.color} 14%, var(--surface))` } : { borderColor: 'var(--border)' }}
              >
                <input type="checkbox" checked={flagId === f.id} onChange={(e) => selectFlag(f.id, e.target.checked)} className="sr-only" />
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white" style={{ backgroundColor: f.color }}>
                  {flagId === f.id && <Check size={13} aria-hidden />}
                </span>
                <span className="min-w-0 break-words">{f.name}</span>
              </label>
            ))}
          </div>
          {anyFlagOn && (
            <div>
              <p className={cn(heading, 'mb-1.5')}>What is the lead saying? *</p>
              <textarea
                value={flagNote}
                onChange={(e) => setFlagNote(e.target.value.slice(0, 2000))}
                placeholder="Type here…"
                maxLength={2000}
                className={cn(textArea, 'min-h-[70px]')}
              />
              <p className="mt-1 text-right text-[11px] text-[var(--text-muted)]">{flagNote.length}/2000</p>
            </div>
          )}
        </div>
      )}

      <Button className="h-12 w-full justify-center rounded-full" onClick={submit} disabled={!valid || createCallLog.isPending}>
        {createCallLog.isPending ? 'Submitting…' : 'Submit'}
      </Button>
    </div>
  )
}
