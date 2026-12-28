import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Clock, FileText, SlidersHorizontal } from 'lucide-react'
import { createSchedule, deleteSchedule, fetchCalendarStatus, fetchSchedules, updateSchedule, type Schedule } from '@/api/availabilityApi'
import { createLink, fetchHostChoices, fetchLinkDetails, updateLink, type HostChoice, type LinkDetails } from '@/api/linkEditorApi'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { defaultTimezone, formatDuration } from '@/features/meetings/schedulingUi'
import { Segmented } from '@/features/broadcast/create/Segmented'
import { SaveBar, Section } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { useAuthStore } from '@/store/useAuthStore'
import { draftOf, draftProblem, inputOf, newDraft, type Range } from './availabilityForm'
import { CUSTOM_PREFIX, DAYS_AHEAD_CHOICES, DURATION_CHOICES, draftOfLink, inputOfLink, linkProblem, toAddress, type LinkDraft, type LocationKind } from './linkForm'
import { LinkPeople } from './LinkPeople'
import { WeeklyHours } from './WeeklyHours'

const BACK = '/meetings/links'

/** What was typed in a number box, as a whole number from 0 to `max`. */
const wholeUpTo = (value: string, max: number) => Math.min(max, Math.max(0, Math.trunc(Number(value)) || 0))

/** Admin: create or edit a booking link. */
export function LinkEditorPage() {
  const { linkId } = useParams()
  const navigate = useNavigate()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  // A save replaces the whole link, so the form starts from fresh reads and is not refreshed while being filled in.
  const fresh = { refetchOnMount: 'always', refetchOnWindowFocus: false } as const
  const links = useQuery({ queryKey: ['scheduling-link-editor', businessId], queryFn: fetchLinkDetails, ...fresh })
  const schedules = useQuery({ queryKey: ['scheduling-schedules', businessId], queryFn: fetchSchedules, ...fresh })
  const hosts = useQuery({ queryKey: ['scheduling-hosts', businessId], queryFn: fetchHostChoices, ...fresh })

  const queries = [links, schedules, hosts]
  const failed = queries.find((q) => q.isError)
  const [opened, setOpened] = useState(false)
  if (!opened && !failed && queries.every((q) => q.isFetchedAfterMount)) setOpened(true)

  const existing = linkId ? links.data?.find((l) => l.id === linkId) : null
  if (opened && (!linkId || existing)) {
    return <LinkForm key={linkId ?? 'new'} existing={existing ?? null} links={links.data ?? []} schedules={schedules.data ?? []} hosts={hosts.data ?? []} />
  }
  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Booking link"
        action={
          <Button size="sm" variant="secondary" onClick={() => navigate(BACK)}>
            <ArrowLeft size={14} /> Back
          </Button>
        }
      />
      {failed ? (
        <div className="space-y-3 py-10 text-center">
          <p role="alert" className="px-4 text-[13px] text-[var(--error)]">
            {errorText(failed.error)}
          </p>
          <Button variant="secondary" size="sm" onClick={() => queries.forEach((q) => void q.refetch())}>
            Try again
          </Button>
        </div>
      ) : opened ? (
        <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">This booking link was not found.</p>
      ) : (
        <PageLoader />
      )}
    </div>
  )
}

interface LinkFormProps {
  existing: LinkDetails | null
  links: LinkDetails[]
  schedules: Schedule[]
  hosts: HostChoice[]
}

function LinkForm({ existing, links, schedules, hosts }: LinkFormProps) {
  const navigate = useNavigate()
  const { show } = useToast()
  const queryClient = useQueryClient()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const calendar = useQuery({ queryKey: ['google-calendar-status', businessId], queryFn: fetchCalendarStatus })

  const current = schedules.find((s) => s.id === existing?.schedule_id) ?? null
  const isCustomNow = Boolean(current?.name.startsWith(CUSTOM_PREFIX))
  const savedChoices = schedules.filter((s) => !s.name.startsWith(CUSTOM_PREFIX))

  const [startDraft] = useState(() => draftOfLink(existing))
  const [draft, setDraft] = useState<LinkDraft>(startDraft)
  const [startHours] = useState(() => ({
    mode: isCustomNow ? ('custom' as const) : ('saved' as const),
    scheduleId: current && !isCustomNow ? current.id : ((savedChoices.find((s) => s.is_default) ?? savedChoices[0])?.id ?? ''),
    days: (isCustomNow && current ? draftOf(current) : newDraft('UTC')).days,
  }))
  const [mode, setMode] = useState<'saved' | 'custom'>(startHours.mode)
  const [scheduleId, setScheduleId] = useState(startHours.scheduleId)
  const [days, setDays] = useState<Record<number, Range[]>>(startHours.days)
  const [leaving, setLeaving] = useState(false)
  // A length that is not in the list is typed by hand.
  const [customLength, setCustomLength] = useState(() => !DURATION_CHOICES.includes(startDraft.duration))

  const set = (patch: Partial<LinkDraft>) => setDraft((d) => ({ ...d, ...patch }))
  const timezone = isCustomNow && current ? current.timezone : defaultTimezone()
  const custom = { ...newDraft(timezone), name: 'Custom hours', days }
  const hoursProblem =
    mode === 'saved'
      ? scheduleId
        ? null
        : 'Pick saved availability, or set custom hours.'
      : Object.values(days).every((ranges) => ranges.length === 0)
        ? 'Set at least one day of custom hours.'
        : draftProblem(custom)
  const lengthProblem = draft.duration >= 5 && draft.duration <= 1440 ? null : 'Meeting length must be from 5 minutes to 24 hours.'
  const problem = linkProblem(draft) ?? lengthProblem ?? hoursProblem

  const daysChanged = JSON.stringify(days) !== JSON.stringify(startHours.days)
  const dirty =
    JSON.stringify(draft) !== JSON.stringify(startDraft) || mode !== startHours.mode || (mode === 'saved' ? scheduleId !== startHours.scheduleId : daysChanged)

  const save = useMutation({
    mutationFn: async () => {
      let useId = scheduleId
      /** Custom hours made by this save, removed again if the link itself is refused. */
      let created: string | null = null
      if (mode === 'custom') {
        // The link's own hours are changed in place only if no other link uses them.
        const own = isCustomNow && current && !links.some((l) => l.id !== existing?.id && l.schedule_id === current.id) ? current : null
        if (own && !daysChanged) useId = own.id
        else {
          const input = {
            ...inputOf(custom),
            name: `${CUSTOM_PREFIX}${draft.title.trim()}`.slice(0, 80),
            // Special dates already on these hours stay.
            overrides: isCustomNow && current ? current.overrides : [],
          }
          if (own) useId = (await updateSchedule(own.id, input)).id
          else created = useId = (await createSchedule(input)).id
        }
      }
      try {
        const body = inputOfLink(draft, existing, useId)
        return await (existing ? updateLink(existing.id, body) : createLink(body))
      } catch (e) {
        if (created) await deleteSchedule(created).catch(() => {})
        throw e
      }
    },
    onSuccess: async () => {
      show({ title: existing ? 'Booking link saved' : 'Booking link created', tone: 'success' })
      await Promise.all(
        ['scheduling-event-types', 'scheduling-link-editor', 'scheduling-schedules', 'scheduling-link-days', 'scheduling-link-slots'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      )
      navigate(BACK, { replace: true })
    },
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
  })

  const daysAheadChoices = [...new Set([...DAYS_AHEAD_CHOICES, draft.daysAhead])].sort((a, b) => a - b)
  const slugShown = draft.slugTouched ? draft.slug : toAddress(draft.title)
  const addressChanged = Boolean(existing) && toAddress(draft.slug) !== (existing!.address_slug ?? existing!.slug)
  const noMeet = draft.locationKind === 'meet' && calendar.data && (!calendar.data.connected || calendar.data.needs_reconnect)

  const leave = () => (dirty ? setLeaving(true) : navigate(BACK))

  const fixed = [
    ['Minimum notice', (existing?.min_notice_minutes ?? 30) === 0 ? 'None' : `${formatDuration(existing?.min_notice_minutes ?? 30)} before`],
    ['Most bookings a day', existing?.max_per_day ? String(existing.max_per_day) : 'No limit'],
    ['Break between meetings', Math.max(existing?.buffer_before_minutes ?? 0, existing?.buffer_after_minutes ?? 0) ? `${Math.max(existing?.buffer_before_minutes ?? 0, existing?.buffer_after_minutes ?? 0)} min` : 'No break'],
    ['Email reminder', existing?.reminder_hours_before ? `${existing.reminder_hours_before} h before` : 'None'],
  ]

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title={existing ? 'Edit booking link' : 'New booking link'}
        subtitle={existing?.title}
        // Not the app's own Back: this one asks before throwing changes away.
        leading={
          <button type="button" onClick={leave} aria-label="Back" className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--text-h)] ring-1 ring-[var(--border)]">
            <ArrowLeft size={17} />
          </button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-3 py-3 md:px-6">
          <Section title="Basics" hint="What people book." icon={<FileText size={19} />}>
            <Field label="Name *">
              <Input value={draft.title} onChange={(e) => set({ title: e.target.value })} maxLength={120} placeholder="e.g. Product demo" className="h-11 rounded-xl" />
            </Field>
            <Field label="Web address *" hint={addressChanged ? 'The old address keeps working too.' : 'Lowercase letters, numbers and dashes.'}>
              <Input value={slugShown} onChange={(e) => set({ slug: e.target.value, slugTouched: true })} maxLength={60} autoCapitalize="none" className="h-11 rounded-xl" />
            </Field>
            {draft.slugTouched && draft.slug !== toAddress(draft.slug) && <p className="text-[12px] text-[var(--text-muted)]">Will be saved as “{toAddress(draft.slug)}”.</p>}
            <Field label="Description">
              <Textarea rows={3} value={draft.description} onChange={(e) => set({ description: e.target.value })} maxLength={3000} placeholder="What the meeting is about" className="rounded-xl" />
            </Field>
            <ChoiceField
              label="Meeting length *"
              value={customLength ? 'custom' : String(draft.duration)}
              onChange={(value) => {
                setCustomLength(value === 'custom')
                if (value !== 'custom') set({ duration: Number(value) })
              }}
              options={[...DURATION_CHOICES.map((d) => ({ value: String(d), label: formatDuration(d) })), { value: 'custom', label: 'Custom' }]}
            />
            {customLength && (
              <div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Hours">
                    <Input type="number" inputMode="numeric" min={0} max={24} value={Math.floor(draft.duration / 60) || ''} onChange={(e) => set({ duration: wholeUpTo(e.target.value, 24) * 60 + (draft.duration % 60) })} placeholder="0" className="h-11 rounded-xl" />
                  </Field>
                  <Field label="Minutes">
                    <Input type="number" inputMode="numeric" min={0} max={59} value={draft.duration % 60 || ''} onChange={(e) => set({ duration: Math.floor(draft.duration / 60) * 60 + wholeUpTo(e.target.value, 59) })} placeholder="0" className="h-11 rounded-xl" />
                  </Field>
                </div>
                <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                  {lengthProblem ?? `Every meeting will be ${formatDuration(draft.duration)}.`}
                </p>
              </div>
            )}
            <ChoiceField
              label="How you meet *"
              value={draft.locationKind}
              onChange={(value) => set({ locationKind: value as LocationKind, locationValue: '' })}
              options={[
                { value: 'meet', label: 'Google Meet (new link for every booking)' },
                { value: 'link', label: 'My own meeting link (Meet, Zoom…)' },
                { value: 'phone', label: 'Phone call' },
                { value: 'in_person', label: 'In person' },
              ]}
            />
            {noMeet && <p className="rounded-xl bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">Google Calendar isn't connected, so bookings won't get a Meet link. Connect it in Admin → Integrations.</p>}
            {draft.locationKind !== 'meet' && (
              <Field label={draft.locationKind === 'link' ? 'Meeting link *' : draft.locationKind === 'phone' ? 'Phone number' : 'Address'} hint={draft.locationKind === 'link' ? 'Every booking uses this same link.' : undefined}>
                <Input value={draft.locationValue} onChange={(e) => set({ locationValue: e.target.value })} maxLength={500} placeholder={draft.locationKind === 'link' ? 'https://…' : ''} className="h-11 rounded-xl" />
              </Field>
            )}
          </Section>

          <LinkPeople draft={draft} existing={existing} hosts={hosts} onChange={set} />

          <Section title="Hours" hint="When people can book." icon={<Clock size={19} />}>
            <Segmented
              label="Which hours"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'saved', label: 'Saved availability' },
                { value: 'custom', label: 'Custom for this link' },
              ]}
            />
            {mode === 'saved' ? (
              <>
                <ChoiceField
                  label="Saved availability"
                  value={scheduleId}
                  onChange={setScheduleId}
                  disabled={savedChoices.length === 0}
                  options={savedChoices.length === 0 ? [{ value: '', label: 'No saved availability yet' }] : savedChoices.map((s) => ({ value: s.id, label: `${s.name} (${s.timezone})` }))}
                />
                <button type="button" onClick={() => (dirty ? setLeaving(true) : navigate('/admin/scheduling'))} className="h-10 w-full rounded-full bg-[var(--accent-bg)] text-[13px] font-semibold text-[var(--accent-strong)]">
                  Manage availability
                </button>
              </>
            ) : (
              <>
                <p className="text-[12.5px] text-[var(--text-muted)]">Time zone: {timezone}</p>
                <WeeklyHours value={days} onChange={setDays} />
              </>
            )}
            <ChoiceField
              label="People can book up to"
              value={String(draft.daysAhead)}
              onChange={(value) => set({ daysAhead: Number(value) })}
              options={daysAheadChoices.map((d) => ({ value: String(d), label: `${d} days ahead` }))}
            />
          </Section>

          <Section title="Options" hint="The four limits are fixed, as in the admin web app." icon={<SlidersHorizontal size={19} />}>
            <dl className="grid grid-cols-2 gap-2">
              {fixed.map(([label, value]) => (
                <div key={label} className="rounded-xl bg-[var(--surface-hover)] px-3 py-2">
                  <dt className="text-[12px] text-[var(--text-muted)]">{label}</dt>
                  <dd className="text-[13.5px] font-medium text-[var(--text-h)]">{value}</dd>
                </div>
              ))}
            </dl>
            <Field label="Event name" hint="Use {{INVITEE_NAME}} and {{HOST_NAME}}.">
              <Input value={draft.eventName} onChange={(e) => set({ eventName: e.target.value })} maxLength={200} className="h-11 rounded-xl" />
            </Field>
          </Section>
        </div>
      </div>

      <SaveBar note={problem && dirty ? <span className="text-[var(--error)]">{problem}</span> : dirty ? 'You have unsaved changes.' : existing ? 'Everything is saved.' : 'Fill in the link.'}>
        <div className="flex w-full gap-2">
          <Button variant="secondary" onClick={leave} className="h-11 justify-center rounded-full px-5">
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={Boolean(problem) || (Boolean(existing) && !dirty) || save.isPending} className="h-11 flex-1 justify-center rounded-full">
            {save.isPending ? 'Saving…' : existing ? 'Save link' : 'Create link'}
          </Button>
        </div>
      </SaveBar>

      {leaving && (
        <ConfirmDialog title="Discard your changes?" confirmLabel="Discard" busy={false} onConfirm={() => navigate(BACK)} onClose={() => setLeaving(false)}>
          <p>The changes to this booking link will be lost.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
