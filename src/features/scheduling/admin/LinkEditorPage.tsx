import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { createSchedule, deleteSchedule, fetchCalendarStatus, fetchSchedules, updateSchedule, type Schedule } from '@/api/availabilityApi'
import { createLink, fetchHostChoices, fetchLinkDetails, updateLink, type HostChoice, type LinkDetails } from '@/api/linkEditorApi'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { defaultTimezone, formatDuration } from '@/features/meetings/schedulingUi'
import { chipClass } from '@/features/reports/reportStyles'
import { SaveBar, Section } from '@/features/team/teamParts'
import { errorText, SELECT_CLASSES } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'
import { draftOf, draftProblem, inputOf, newDraft, type Range } from './availabilityForm'
import { CUSTOM_PREFIX, DAYS_AHEAD_CHOICES, DURATION_CHOICES, draftOfLink, inputOfLink, linkProblem, toAddress, type LinkDraft, type LocationKind } from './linkForm'
import { LinkPeople } from './LinkPeople'
import { WeeklyHours } from './WeeklyHours'

const BACK = '/meetings/links'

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
  const problem = linkProblem(draft) ?? hoursProblem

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

  const durations = [...new Set([...DURATION_CHOICES, draft.duration])].sort((a, b) => a - b)
  const daysAheadChoices = [...new Set([...DAYS_AHEAD_CHOICES, draft.daysAhead])].sort((a, b) => a - b)
  const slugShown = draft.slugTouched ? draft.slug : toAddress(draft.title)
  const addressChanged = Boolean(existing) && toAddress(draft.slug) !== (existing!.address_slug ?? existing!.slug)
  const noMeet = draft.locationKind === 'meet' && calendar.data && (!calendar.data.connected || calendar.data.needs_reconnect)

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
        action={
          <Button size="sm" variant="secondary" onClick={() => (dirty ? setLeaving(true) : navigate(BACK))}>
            <ArrowLeft size={14} /> Back
          </Button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          <Section title="Basics" hint="What people book.">
            <Field label="Name *">
              <Input value={draft.title} onChange={(e) => set({ title: e.target.value })} maxLength={120} placeholder="e.g. Product demo" className="h-11" />
            </Field>
            <Field label="Web address *" hint={addressChanged ? 'The old address keeps working too.' : 'Lowercase letters, numbers and dashes.'}>
              <Input value={slugShown} onChange={(e) => set({ slug: e.target.value, slugTouched: true })} maxLength={60} autoCapitalize="none" className="h-11" />
            </Field>
            {draft.slugTouched && draft.slug !== toAddress(draft.slug) && <p className="text-[12px] text-[var(--text-muted)]">Will be saved as “{toAddress(draft.slug)}”.</p>}
            <Field label="Description">
              <Textarea rows={3} value={draft.description} onChange={(e) => set({ description: e.target.value })} maxLength={3000} placeholder="What the meeting is about" />
            </Field>
            <div className="space-y-1.5">
              <p className="text-[13px] font-medium text-[var(--text-h)]">Meeting length *</p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Meeting length">
                {durations.map((d) => (
                  <button key={d} type="button" aria-pressed={draft.duration === d} onClick={() => set({ duration: d })} className={chipClass(draft.duration === d)}>
                    {formatDuration(d)}
                  </button>
                ))}
              </div>
            </div>
            <Field label="How you meet *">
              <select value={draft.locationKind} onChange={(e) => set({ locationKind: e.target.value as LocationKind, locationValue: '' })} className={`${SELECT_CLASSES} h-11 w-full`}>
                <option value="meet">Google Meet (new link for every booking)</option>
                <option value="link">My own meeting link (Meet, Zoom…)</option>
                <option value="phone">Phone call</option>
                <option value="in_person">In person</option>
              </select>
            </Field>
            {noMeet && <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">Google Calendar isn't connected, so bookings won't get a Meet link. Connect it in the admin web app: Control Panel → Integrations.</p>}
            {draft.locationKind !== 'meet' && (
              <Field label={draft.locationKind === 'link' ? 'Meeting link *' : draft.locationKind === 'phone' ? 'Phone number' : 'Address'} hint={draft.locationKind === 'link' ? 'Every booking uses this same link.' : undefined}>
                <Input value={draft.locationValue} onChange={(e) => set({ locationValue: e.target.value })} maxLength={500} placeholder={draft.locationKind === 'link' ? 'https://…' : ''} className="h-11" />
              </Field>
            )}
          </Section>

          <LinkPeople draft={draft} existing={existing} hosts={hosts} onChange={set} />

          <Section title="Hours" hint="When people can book.">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Which hours">
              <button type="button" aria-pressed={mode === 'saved'} onClick={() => setMode('saved')} className={chipClass(mode === 'saved')}>
                Saved availability
              </button>
              <button type="button" aria-pressed={mode === 'custom'} onClick={() => setMode('custom')} className={chipClass(mode === 'custom')}>
                Custom for this link
              </button>
            </div>
            {mode === 'saved' ? (
              <>
                <select value={scheduleId} onChange={(e) => setScheduleId(e.target.value)} aria-label="Saved availability" className={`${SELECT_CLASSES} h-11 w-full`}>
                  {savedChoices.length === 0 && <option value="">No saved availability yet</option>}
                  {savedChoices.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.timezone})
                    </option>
                  ))}
                </select>
                <button type="button" onClick={() => (dirty ? setLeaving(true) : navigate('/admin/scheduling'))} className="text-[12.5px] font-medium text-[var(--accent-strong)]">
                  Manage availability
                </button>
              </>
            ) : (
              <>
                <p className="text-[12.5px] text-[var(--text-muted)]">Time zone: {timezone}</p>
                <WeeklyHours value={days} onChange={setDays} />
              </>
            )}
            <Field label="People can book up to">
              <select value={draft.daysAhead} onChange={(e) => set({ daysAhead: Number(e.target.value) })} className={`${SELECT_CLASSES} h-11 w-full`}>
                {daysAheadChoices.map((d) => (
                  <option key={d} value={d}>
                    {d} days ahead
                  </option>
                ))}
              </select>
            </Field>
          </Section>

          <Section title="Options" hint="The four limits are fixed, as in the admin web app.">
            <dl className="grid grid-cols-2 gap-3">
              {fixed.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[12px] text-[var(--text-muted)]">{label}</dt>
                  <dd className="text-[13.5px] font-medium text-[var(--text-h)]">{value}</dd>
                </div>
              ))}
            </dl>
            <Field label="Event name" hint="Use {{INVITEE_NAME}} and {{HOST_NAME}}.">
              <Input value={draft.eventName} onChange={(e) => set({ eventName: e.target.value })} maxLength={200} className="h-11" />
            </Field>
          </Section>
        </div>
      </div>

      <SaveBar note={problem && dirty ? <span className="text-[var(--error)]">{problem}</span> : dirty ? 'You have unsaved changes.' : existing ? 'Everything is saved.' : 'Fill in the link.'}>
        <Button onClick={() => save.mutate()} disabled={Boolean(problem) || (Boolean(existing) && !dirty) || save.isPending}>
          {save.isPending ? 'Saving…' : existing ? 'Save link' : 'Create link'}
        </Button>
      </SaveBar>

      {leaving && (
        <ConfirmDialog title="Discard your changes?" confirmLabel="Discard" busy={false} onConfirm={() => navigate(BACK)} onClose={() => setLeaving(false)}>
          <p>The changes to this booking link will be lost.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
