import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { createSchedule, fetchSchedules, updateSchedule, type Schedule } from '@/api/availabilityApi'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { defaultTimezone } from '@/features/meetings/schedulingUi'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { ToggleRow } from '@/features/team/teamParts'
import { errorText, SELECT_CLASSES } from '@/features/team/teamUtils'
import { draftOf, draftProblem, inputOf, newDraft, WEEKDAYS, type AvailabilityDraft, type Range, type SpecialDate } from './availabilityForm'

function timezoneOptions(current: string): string[] {
  const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone') ?? ['UTC', 'Europe/London', 'America/New_York']
  return [...new Set(['Asia/Kolkata', current, ...supported])]
}

interface ScheduleDialogProps {
  /** null = a new one. */
  id: string | null
  queryKey: unknown[]
  onClose: () => void
}

/** Create or edit working hours. */
export function ScheduleDialog({ id, queryKey, onClose }: ScheduleDialogProps) {
  // Saving replaces everything, so an edit starts from a fresh read, never from an older copy of the list.
  const query = useQuery({ queryKey, queryFn: fetchSchedules, refetchOnMount: 'always', refetchOnWindowFocus: false })
  const [openedFresh, setOpenedFresh] = useState(id === null)
  if (!openedFresh && query.isFetchedAfterMount && !query.isError) setOpenedFresh(true)
  const saved = query.data?.find((s) => s.id === id)

  if (openedFresh && (id === null || saved)) return <ScheduleForm saved={saved ?? null} queryKey={queryKey} onClose={onClose} />
  return (
    <Dialog open onClose={onClose}>
      <Dialog.Header>
        <Dialog.Title>Edit availability</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <Dialog.Body>
        {query.isError ? (
          <div className="space-y-3 py-8 text-center">
            <p role="alert" className="text-[13px] text-[var(--error)]">
              {errorText(query.error)}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        ) : openedFresh ? (
          <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">This availability no longer exists.</p>
        ) : (
          <PageLoader />
        )}
      </Dialog.Body>
    </Dialog>
  )
}

const TIME_CLASS = 'h-11 w-0 min-w-0 flex-1 text-center'

function TimeRange({ value, onChange, label }: { value: Range; onChange: (next: Range) => void; label: string }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <Input type="time" value={value.start} onChange={(e) => onChange({ ...value, start: e.target.value })} aria-label={`${label} from`} className={TIME_CLASS} />
      <span aria-hidden className="text-[var(--text-muted)]">
        –
      </span>
      <Input type="time" value={value.end} onChange={(e) => onChange({ ...value, end: e.target.value })} aria-label={`${label} to`} className={TIME_CLASS} />
    </div>
  )
}

function ScheduleForm({ saved, queryKey, onClose }: { saved: Schedule | null; queryKey: unknown[]; onClose: () => void }) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  const [start] = useState(() => (saved ? draftOf(saved) : newDraft(defaultTimezone())))
  const [draft, setDraft] = useState<AvailabilityDraft>(start)
  const [discarding, setDiscarding] = useState(false)
  const problem = draftProblem(draft)
  const dirty = JSON.stringify(draft) !== JSON.stringify(start)

  const save = useMutation({
    mutationFn: () => (saved ? updateSchedule(saved.id, inputOf(draft)) : createSchedule(inputOf(draft))),
    onSuccess: async () => {
      show({ title: 'Availability saved', tone: 'success' })
      await queryClient.invalidateQueries({ queryKey })
      // The free times offered when booking come from these hours.
      for (const key of ['scheduling-link-days', 'scheduling-link-slots', 'meeting-free-times']) void queryClient.invalidateQueries({ queryKey: [key] })
      onClose()
    },
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
  })

  const close = () => {
    if (save.isPending) return
    if (dirty) setDiscarding(true)
    else onClose()
  }
  const set = (patch: Partial<AvailabilityDraft>) => setDraft((d) => ({ ...d, ...patch }))
  const setDay = (day: number, ranges: Range[]) => setDraft((d) => ({ ...d, days: { ...d.days, [day]: ranges } }))
  const setDate = (index: number, patch: Partial<SpecialDate>) => setDraft((d) => ({ ...d, dates: d.dates.map((x, i) => (i === index ? { ...x, ...patch } : x)) }))

  return (
    <Dialog open onClose={close}>
      <Dialog.Header>
        <Dialog.Title>{saved ? 'Edit availability' : 'New availability'}</Dialog.Title>
        <Dialog.CloseButton onClose={close} />
      </Dialog.Header>
      <Dialog.Body className="space-y-5">
        <Field label="Name *">
          <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} className="h-11" />
        </Field>
        <Field label="Time zone *">
          <select value={draft.timezone} onChange={(e) => set({ timezone: e.target.value })} className={`${SELECT_CLASSES} h-11 w-full`}>
            {timezoneOptions(draft.timezone).map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
        </Field>
        <div className="rounded-xl ring-1 ring-[var(--border)]">
          <ToggleRow title="Default availability" text="Only one can be the default. Turning this on moves it here." checked={draft.isDefault} onChange={(isDefault) => set({ isDefault })} />
        </div>

        <section className="space-y-2">
          <h3 className="text-[13.5px] font-semibold text-[var(--text-h)]">Weekly hours</h3>
          {WEEKDAYS.map((day) => {
            const ranges = draft.days[day.value] ?? []
            return (
              <div key={day.value} className="rounded-xl px-3 py-1.5 ring-1 ring-[var(--border)]">
                <label className="flex min-h-11 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={ranges.length > 0} onChange={(e) => setDay(day.value, e.target.checked ? [{ start: '09:00', end: '17:00' }] : [])} className="h-5 w-5 accent-[var(--accent)]" />
                  <span className="flex-1 text-[14px] font-medium text-[var(--text-h)]">{day.long}</span>
                  {ranges.length === 0 && <span className="text-[12.5px] text-[var(--text-muted)]">Unavailable</span>}
                </label>
                {ranges.length > 0 && (
                  <div className="space-y-2 pb-1.5">
                    {ranges.map((range, i) => (
                      <div key={i} className="flex items-center gap-1">
                        <TimeRange value={range} label={`${day.long} slot ${i + 1}`} onChange={(next) => setDay(day.value, ranges.map((r, j) => (j === i ? next : r)))} />
                        <Button variant="ghost" className="h-11 w-9 shrink-0 justify-center p-0" onClick={() => setDay(day.value, ranges.filter((_, j) => j !== i))} aria-label={`Remove ${day.long} slot ${i + 1}`}>
                          <X size={15} />
                        </Button>
                      </div>
                    ))}
                    <button type="button" onClick={() => setDay(day.value, [...ranges, { start: '', end: '' }])} className="flex h-9 items-center gap-1 text-[12.5px] font-medium text-[var(--accent-strong)]">
                      <Plus size={13} /> Add hours
                    </button>
                  </div>
                )}
              </div>
            )
          })}
          <p className="text-[12px] text-[var(--text-muted)]">An end time of 00:00 means midnight at the end of the day.</p>
        </section>

        <section className="space-y-2">
          <h3 className="text-[13.5px] font-semibold text-[var(--text-h)]">Special dates</h3>
          <p className="text-[12px] text-[var(--text-muted)]">Mark a day off, or give one date different hours.</p>
          {draft.dates.map((special, i) => (
            <div key={i} className="space-y-2 rounded-xl p-3 ring-1 ring-[var(--border)]">
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  <Input type="date" value={special.date} onChange={(e) => setDate(i, { date: e.target.value })} aria-label={`Special date ${i + 1}`} className="h-11" />
                </div>
                <Button variant="ghost" className="h-11 w-9 shrink-0 justify-center p-0" onClick={() => set({ dates: draft.dates.filter((_, j) => j !== i) })} aria-label={`Remove special date ${i + 1}`}>
                  <X size={15} />
                </Button>
              </div>
              <select value={special.off ? 'off' : 'hours'} onChange={(e) => setDate(i, { off: e.target.value === 'off' })} aria-label={`Special date ${i + 1} type`} className={`${SELECT_CLASSES} h-11 w-full`}>
                <option value="off">Unavailable all day</option>
                <option value="hours">Different hours</option>
              </select>
              {!special.off && (
                <div className="flex">
                  <TimeRange value={special} label={`Special date ${i + 1}`} onChange={(next) => setDate(i, next)} />
                </div>
              )}
            </div>
          ))}
          <Button variant="secondary" className="h-11 w-full justify-center gap-1.5" onClick={() => set({ dates: [...draft.dates, { date: '', off: true, start: '09:00', end: '17:00' }] })}>
            <Plus size={15} /> Add special date
          </Button>
        </section>
      </Dialog.Body>
      {problem && (
        <p role="alert" className="shrink-0 px-5 pb-1 pt-2 text-[12.5px] text-[var(--error)]">
          {problem}
        </p>
      )}
      <Dialog.Footer>
        <Button variant="secondary" onClick={close} disabled={save.isPending}>
          Cancel
        </Button>
        <Button onClick={() => save.mutate()} disabled={Boolean(problem) || (Boolean(saved) && !dirty) || save.isPending}>
          {save.isPending ? 'Saving…' : 'Save'}
        </Button>
      </Dialog.Footer>
      {discarding && (
        <ConfirmDialog title="Discard your changes?" confirmLabel="Discard" busy={false} onConfirm={onClose} onClose={() => setDiscarding(false)}>
          <p>The changes to these hours will be lost.</p>
        </ConfirmDialog>
      )}
    </Dialog>
  )
}
