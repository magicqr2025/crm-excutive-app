import type { VoiceCallStatus } from '@/api/voiceApi'

/** How far back the calls list and the reports look. 0 = everything. */
export const RANGES = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
] as const

/** The start of the period, as the time the server expects. Called when a choice is made, never while drawing. */
export function fromFor(days: number): string | undefined {
  return days > 0 ? new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString() : undefined
}

export const STATUS_CHIPS: { value: '' | VoiceCallStatus; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'connected', label: 'Answered' },
  { value: 'no_answer', label: 'No answer' },
  { value: 'busy', label: 'Busy' },
  { value: 'failed', label: 'Failed' },
  { value: 'queued', label: 'In progress' },
]

export const percent = (n: number | null) => (n === null ? '—' : `${n}%`)

/** Hands a downloaded file to the person. */
export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** "2026-12-01" as "1 Dec", read as a plain calendar day so a time zone can't shift it. */
export function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  if (!y || !m || !d) return date
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

/** 14 as "2 PM". */
export function hourLabel(hour: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12
  return `${h} ${hour < 12 ? 'AM' : 'PM'}`
}
