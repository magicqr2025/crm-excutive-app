import type { ScheduleInput, ScheduleOverride, ScheduleRule } from '@/api/availabilityApi'

// The availability form: how saved hours become editable text and back, and what must be fixed before saving.
// Nothing is dropped quietly: a wrong time stops the save and says where.

export const WEEKDAYS = [
  { value: 1, long: 'Monday' },
  { value: 2, long: 'Tuesday' },
  { value: 3, long: 'Wednesday' },
  { value: 4, long: 'Thursday' },
  { value: 5, long: 'Friday' },
  { value: 6, long: 'Saturday' },
  { value: 7, long: 'Sunday' },
]

export interface Range {
  start: string
  end: string
}

export interface SpecialDate {
  date: string
  off: boolean
  start: string
  end: string
}

export interface AvailabilityDraft {
  name: string
  timezone: string
  isDefault: boolean
  days: Record<number, Range[]>
  dates: SpecialDate[]
}

const pad = (n: number) => String(n).padStart(2, '0')
/** An end of 24:00 can't be typed into a time box, so it is shown as 00:00 (midnight at the end of the day). */
export const timeText = (minutes: number) => `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`
const startMinutes = (text: string) => {
  const [h, m] = text.split(':').map(Number)
  return h * 60 + m
}
const endMinutes = (text: string) => (text === '00:00' ? 1440 : startMinutes(text))

export function newDraft(timezone: string): AvailabilityDraft {
  const days: Record<number, Range[]> = {}
  for (const day of WEEKDAYS) days[day.value] = day.value <= 5 ? [{ start: '09:00', end: '17:00' }] : []
  return { name: 'Working hours', timezone, isDefault: false, days, dates: [] }
}

export function draftOf(saved: { name: string; timezone: string; is_default: boolean; rules: ScheduleRule[]; overrides: ScheduleOverride[] }): AvailabilityDraft {
  const days: Record<number, Range[]> = {}
  for (const day of WEEKDAYS) {
    days[day.value] = saved.rules.filter((r) => r.weekday === day.value).map((r) => ({ start: timeText(r.start_minute), end: timeText(r.end_minute) }))
  }
  const dates = saved.overrides.map((o) => ({ date: o.date, off: o.is_unavailable, start: timeText(o.start_minute ?? 540), end: timeText(o.end_minute ?? 1020) }))
  return { name: saved.name, timezone: saved.timezone, isDefault: saved.is_default, days, dates }
}

function rangeProblem({ start, end }: Range): string | null {
  if (!start || !end) return 'fill in both times'
  return endMinutes(end) > startMinutes(start) ? null : 'the end time must be after the start time'
}

/** The first thing to fix, in words, or null when the form can be saved. */
export function draftProblem(draft: AvailabilityDraft): string | null {
  if (!draft.name.trim()) return 'Give this availability a name.'
  for (const day of WEEKDAYS) {
    const ranges = draft.days[day.value] ?? []
    for (const range of ranges) {
      const problem = rangeProblem(range)
      if (problem) return `${day.long}: ${problem}.`
    }
    const sorted = ranges.map((r) => [startMinutes(r.start), endMinutes(r.end)]).sort((a, b) => a[0] - b[0])
    if (sorted.some((r, i) => i > 0 && r[0] < sorted[i - 1][1])) return `${day.long}: two time slots overlap.`
  }
  const seen = new Set<string>()
  for (const special of draft.dates) {
    if (!special.date) return 'Choose a date for every special date, or remove it.'
    if (seen.has(special.date)) return 'The same special date is listed twice.'
    seen.add(special.date)
    const problem = special.off ? null : rangeProblem(special)
    if (problem) return `Special date ${special.date}: ${problem}.`
  }
  return null
}

/** Only for a draft with no problem. */
export function inputOf(draft: AvailabilityDraft): ScheduleInput {
  return {
    name: draft.name.trim(),
    timezone: draft.timezone,
    is_default: draft.isDefault,
    rules: WEEKDAYS.flatMap((day) => (draft.days[day.value] ?? []).map((r) => ({ weekday: day.value, start_minute: startMinutes(r.start), end_minute: endMinutes(r.end) }))),
    overrides: draft.dates.map((s) => ({
      date: s.date,
      is_unavailable: s.off,
      start_minute: s.off ? null : startMinutes(s.start),
      end_minute: s.off ? null : endMinutes(s.end),
    })),
  }
}

/** "Mon–Fri 09:00–17:00" style lines, one per day that has hours. */
export function hoursSummary(rules: ScheduleRule[]): { day: string; text: string }[] {
  return WEEKDAYS.map((day) => ({
    day: day.long.slice(0, 3),
    text:
      rules
        .filter((r) => r.weekday === day.value)
        .map((r) => `${timeText(r.start_minute)}–${timeText(r.end_minute)}`)
        .join(', ') || 'Unavailable',
  }))
}
