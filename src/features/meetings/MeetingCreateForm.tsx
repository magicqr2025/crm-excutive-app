import { useCallback, useState, type ReactNode } from 'react'
import { CalendarCheck, CalendarDays, Clock, Link2, MapPin, NotebookPen, UserCog, Video, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { useCreateMeeting, useStaffList } from '@/api/queries'
import type { MeetingReminder } from '@/api/crmApi'
import { useAuthStore } from '@/store/useAuthStore'
import { cn } from '@/lib/utils'
import { FreeTimeBooking } from './FreeTimeBooking'
import { FreeTimePicker } from './FreeTimePicker'
import { MeetingReminderPicker } from './MeetingReminderPicker'
import { DEFAULT_LENGTH, LENGTH_OPTIONS, SELECT_CLASS } from './meetingUi'

// The new meeting page's form. Two ways to add a meeting:
//  - "Booking link": books a free slot from one of your booking links and emails the invite.
//  - "Pick a free time": choose who holds it, how long, and one of their free times. Busy times are
//    never offered, so nobody gets two meetings at once. No invite is sent.

type Mode = 'link' | 'free'

const TYPE_OPTIONS = [
  { value: 'online', label: 'Online', icon: Video },
  { value: 'in-person', label: 'In person', icon: MapPin },
] as const

function lengthLabel(minutes: number) {
  if (minutes < 60 || minutes % 30 !== 0) return `${minutes} min`
  return `${minutes / 60} hr`
}

/** One block of the form: an icon, its name and the fields. */
export function FormSection({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)]">
      <h2 className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--text-h)]">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-strong)]">
          <Icon size={14} />
        </span>
        {title}
      </h2>
      {children}
    </section>
  )
}

const choice = (on: boolean) =>
  cn(
    'flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition-colors',
    on ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)] hover:bg-[var(--surface-hover)]',
  )

interface MeetingCreateFormProps {
  /** The client; null until one is chosen (Meetings page). */
  contactId: string | null
  onDone: () => void
}

export function MeetingCreateForm({ contactId, onDone }: MeetingCreateFormProps) {
  const { show } = useToast()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const { data: staff = [] } = useStaffList()
  const createMeeting = useCreateMeeting()

  const [mode, setMode] = useState<Mode>('free')
  const [assigneeId, setAssigneeId] = useState('') // '' = me
  const [length, setLength] = useState(DEFAULT_LENGTH)
  const [startIso, setStartIso] = useState('')
  const [type, setType] = useState<(typeof TYPE_OPTIONS)[number]['value']>('online')
  const [meetingLink, setMeetingLink] = useState('')
  const [pricing, setPricing] = useState('')
  const [summary, setSummary] = useState('')
  const [reminder, setReminder] = useState<MeetingReminder | null>(null)

  // The picker clears the time itself when another person, length or day makes it busy.
  const pickTime = useCallback((iso: string) => setStartIso(iso), [])
  const others = staff.filter((s) => s.user_id !== userId)
  const assignee = staff.find((s) => s.user_id === assigneeId)
  const assigneeName = assignee ? `${assignee.first_name ?? ''} ${assignee.last_name ?? ''}`.trim() || 'This person' : 'You'

  function submit() {
    if (!contactId || !startIso) return
    if (reminder && !reminder.remind_24h && !reminder.remind_1h) {
      show({ title: 'Choose when to send the reminder', tone: 'error' })
      return
    }
    createMeeting.mutate(
      {
        contactId,
        meetingTime: startIso,
        meetingType: type,
        durationMinutes: length,
        meetingLink: type === 'online' ? meetingLink.trim() || undefined : undefined,
        meetingSummary: summary.trim() || undefined,
        pricing: pricing ? Number(pricing) : undefined,
        reminder: reminder ?? undefined,
        assignToStaffId: assigneeId || undefined,
      },
      {
        onSuccess: () => {
          show({ title: 'Meeting scheduled', tone: 'success' })
          onDone()
        },
        onError: (err) => show({ title: err instanceof Error ? err.message : 'Could not schedule the meeting', tone: 'error' }),
      },
    )
  }

  return (
    <div className="space-y-2.5">
      <div role="tablist" className="flex gap-2">
        {(
          [
            { value: 'free', label: 'Free time', icon: Clock },
            { value: 'link', label: 'Booking link', icon: Link2 },
          ] as const
        ).map(({ value, label, icon: Icon }) => (
          <button key={value} type="button" role="tab" aria-selected={mode === value} onClick={() => setMode(value)} className={cn(choice(mode === value), 'flex-1')}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {mode === 'link' ? (
        <FormSection icon={Link2} title="Booking link">
          <p className="text-[12px] text-[var(--text-muted)]">Books a slot from your booking link and emails the client an invite.</p>
          <FreeTimeBooking contactId={contactId} onBooked={onDone} />
        </FormSection>
      ) : (
        <>
          <FormSection icon={UserCog} title="Who and how long">
            <select aria-label="Meeting assignee" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={SELECT_CLASS}>
              <option value="">Me</option>
              {others.map((s) => (
                <option key={s.user_id} value={s.user_id}>
                  {`${s.first_name ?? ''} ${s.last_name ?? ''}`.trim() || `Staff #${s.user_id}`}
                </option>
              ))}
            </select>
            <div className="scroll-x-quiet flex gap-1.5" role="group" aria-label="Length">
              {LENGTH_OPTIONS.map((m) => (
                <button key={m} type="button" aria-pressed={length === m} onClick={() => setLength(m)} className={cn(choice(length === m), 'shrink-0')}>
                  {lengthLabel(m)}
                </button>
              ))}
            </div>
          </FormSection>
          <FormSection icon={CalendarDays} title="Date and time">
            <FreeTimePicker staffId={assigneeId} staffName={assigneeName} durationMinutes={length} value={startIso} onChange={pickTime} />
          </FormSection>
          <FormSection icon={NotebookPen} title="Details">
            <div className="flex gap-2" role="group" aria-label="Meeting type">
              {TYPE_OPTIONS.map(({ value, label, icon: Icon }) => (
                <button key={value} type="button" aria-pressed={type === value} onClick={() => setType(value)} className={cn(choice(type === value), 'flex-1')}>
                  <Icon size={15} /> {label}
                </button>
              ))}
            </div>
            {type === 'online' && <Input aria-label="Meeting link" value={meetingLink} onChange={(e) => setMeetingLink(e.target.value)} placeholder="Meeting link (optional)" />}
            <Input type="number" inputMode="decimal" min="0" aria-label="Pricing" value={pricing} onChange={(e) => setPricing(e.target.value)} placeholder="Price ₹ (optional)" />
            <Textarea aria-label="Agenda or notes" value={summary} onChange={(e) => setSummary(e.target.value)} rows={2} placeholder="Agenda / notes (optional)" />
            <MeetingReminderPicker value={reminder} onChange={setReminder} />
          </FormSection>
          {/* Stays in reach at the bottom of the screen. */}
          <div className="sticky bottom-0 -mx-3 border-t border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 sm:-mx-4 sm:px-4">
            {(!contactId || !startIso) && <p className="mb-1.5 text-center text-[12px] text-[var(--text-muted)]">{!contactId ? 'Choose a contact first.' : 'Pick a free time.'}</p>}
            <Button className="h-11 w-full justify-center" onClick={submit} disabled={!contactId || !startIso || createMeeting.isPending}>
              <CalendarCheck size={16} />
              {createMeeting.isPending ? 'Scheduling…' : 'Schedule meeting'}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
