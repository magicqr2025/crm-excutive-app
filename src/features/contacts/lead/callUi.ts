import type { VoiceCallStatus } from '@/api/voiceApi'

// Wording and colours shared by every place an AI call is shown.

export type Tone = 'success' | 'info' | 'warning' | 'error' | 'neutral' | 'accent'

export const CALL_STATUS: Record<VoiceCallStatus, { label: string; tone: Tone }> = {
  queued: { label: 'In progress', tone: 'info' },
  connected: { label: 'Answered', tone: 'success' },
  no_answer: { label: 'No answer', tone: 'warning' },
  busy: { label: 'Busy', tone: 'warning' },
  failed: { label: 'Failed', tone: 'error' },
}

export const INTENT_LABEL: Record<string, string> = {
  wants_meeting: 'Wants a meeting',
  wants_callback: 'Wants a callback',
  interested: 'Interested',
  not_interested: 'Not interested',
  wrong_number: 'Wrong number',
  do_not_call: 'Asked not to be called again',
  payment_promised: 'Promised to pay',
  needs_more_info: 'Needs more information',
}

export const ACTION_LABEL: Record<string, string> = {
  label: 'Label',
  pipeline: 'Pipeline',
  assign: 'Assigned',
  status: 'Status',
  followup: 'Follow-up',
  meeting: 'Meeting',
  whatsapp: 'WhatsApp',
}

export const MAX_INTENTS_SHOWN = 2

export function formatSeconds(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '—'
  const s = Math.max(0, Math.round(seconds))
  const m = Math.floor(s / 60)
  return m > 0 ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`
}

export function scoreTone(score: number | null): Tone {
  if (score === null) return 'neutral'
  if (score >= 70) return 'success'
  if (score >= 40) return 'warning'
  return 'neutral'
}

export function sentimentTone(sentiment: string | null): Tone {
  if (!sentiment) return 'neutral'
  if (/positive|happy|good/.test(sentiment)) return 'success'
  if (/negative|angry|upset|bad/.test(sentiment)) return 'error'
  return 'neutral'
}
