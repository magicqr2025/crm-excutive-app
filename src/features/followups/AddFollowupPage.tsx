import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarClock, Check, NotebookPen, UserRound } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { ContactPicker } from '@/components/ui/ContactPicker'
import { Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { useCreateFollowup } from '@/api/queries'
import type { CrmContact } from '@/api/crmApi'
import { FormSection } from '@/features/meetings/MeetingCreateForm'
import { canGoBack } from '@/lib/history'
import { useAuthStore } from '@/store/useAuthStore'
import { FollowupWhenPicker, initialWhen, resolveWhen, whenIsValid, type When } from './FollowupWhenPicker'

/** A new follow-up on its own page. */
export function AddFollowupPage() {
  const navigate = useNavigate()
  const { show } = useToast()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const createFollowup = useCreateFollowup()
  const [contact, setContact] = useState<CrmContact | null>(null)
  const [when, setWhen] = useState<When>(initialWhen)
  const [note, setNote] = useState('')
  const missing = !contact ? 'Choose a contact first.' : !whenIsValid(when) ? 'Choose a date and time that is still to come.' : ''

  function submit() {
    if (!contact || !whenIsValid(when)) return
    // A 1 / 2 / 4 hr button is relative to now, so it's worked out at submit time.
    const { date, time } = resolveWhen(when)
    // Executives always assign follow-ups to themselves.
    createFollowup.mutate(
      { contactId: contact.id, assignToStaffId: userId, followupDate: date, followupTime: time, note: note.trim() || undefined },
      {
        onSuccess: () => {
          show({ title: 'Follow-up scheduled', tone: 'success' })
          if (canGoBack()) navigate(-1)
          else navigate('/followups', { replace: true })
        },
        onError: (err) => show({ title: err instanceof Error ? err.message : 'Failed to schedule follow-up', tone: 'error' }),
      },
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader title="New follow-up" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-xl space-y-2.5 p-3 sm:p-4">
          <FormSection icon={UserRound} title="Contact">
            <ContactPicker value={contact} onChange={setContact} />
          </FormSection>
          <FormSection icon={CalendarClock} title="Date and time">
            <FollowupWhenPicker value={when} onChange={setWhen} />
          </FormSection>
          <FormSection icon={NotebookPen} title="Discussion (optional)">
            <Textarea aria-label="Discussion" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="What was discussed, or what to cover in this follow-up" className="rounded-2xl" />
          </FormSection>
        </div>
      </div>
      {/* Stays in reach at the bottom of the screen. */}
      <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
        <div className="mx-auto w-full max-w-xl">
          {missing && <p className="mb-1.5 text-center text-[12px] text-[var(--text-muted)]">{missing}</p>}
          <Button className="h-11 w-full justify-center rounded-full" onClick={submit} disabled={Boolean(missing) || createFollowup.isPending}>
            <Check size={16} />
            {createFollowup.isPending ? 'Saving…' : 'Create follow-up'}
          </Button>
        </div>
      </div>
    </div>
  )
}
