import { useState } from 'react'
import { CalendarField } from '@/components/ui/CalendarField'
import { Button } from '@/components/ui/Button'
import { toDatetimeLocalValue } from './meetingUi'

interface RescheduleMeetingFormProps {
  currentTime: string
  isSaving: boolean
  onSubmit: (meetingTime: string) => void
}

export function RescheduleMeetingForm({ currentTime, isSaving, onSubmit }: RescheduleMeetingFormProps) {
  const initial = toDatetimeLocalValue(currentTime)
  const [value, setValue] = useState(initial)

  const [date, time = ''] = value.split('T')
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <CalendarField label="New date" min={today} value={date} onChange={(d) => setValue(`${d}T${time}`)} />
        <label className="flex min-h-12 min-w-0 flex-col justify-center rounded-2xl bg-[var(--surface)] px-3 ring-1 ring-[var(--border)]">
          <span className="text-[10.5px] font-medium text-[var(--text-muted)]">New time</span>
          <input type="time" value={time} onChange={(e) => setValue(`${date}T${e.target.value}`)} className="w-full min-w-0 bg-transparent text-[13px] font-semibold text-[var(--text-h)] outline-none" />
        </label>
      </div>
      <Button className="h-12 w-full justify-center rounded-2xl" disabled={!date || !time || value === initial || isSaving} onClick={() => onSubmit(value)}>
        {isSaving ? 'Saving…' : 'Reschedule'}
      </Button>
    </div>
  )
}
