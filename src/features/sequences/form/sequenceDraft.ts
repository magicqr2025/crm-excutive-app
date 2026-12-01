// The sequence form's rules: what must be fixed before saving, what is sent, and what an edit actually changes.
// The same rules as orm-whatsapp's form; the server checks them again.

import { specSignature, type ConditionSpec } from '../../conditions/conditionCatalog.ts'

export const MAX_STEPS = 20
/** The longest wait before a step: 90 days. */
export const MAX_DELAY_MINUTES = 90 * 24 * 60
/** WhatsApp delivers free text and images only within 24 hours of the contact's last message. */
export const WINDOW_MINUTES = 24 * 60
export const IMAGE_TYPES = ['image/jpeg', 'image/png']
export const IMAGE_MAX_MB = 5

export type StepType = 'text' | 'image' | 'template'
export type Unit = 'minutes' | 'hours' | 'days'
export const UNIT_MINUTES: Record<Unit, number> = { minutes: 1, hours: 60, days: 24 * 60 }

export interface StepDraft {
  key: string
  amount: string
  unit: Unit
  type: StepType
  body: string
  /** Set only on an image saved as a WhatsApp media id. */
  mediaId: string
  /** The stored image's link. */
  mediaUrl: string
  mediaMimeType: string
  fileName: string
  uploading: boolean
  caption: string
  templateId: string
}

export interface StepInput {
  delayMinutes: number
  messageType: StepType
  body?: string
  mediaId?: string
  mediaUrl?: string
  mediaMimeType?: string | null
  caption?: string | null
  templateId?: string
}

export interface SavedStep {
  delayMinutes: number
  messageType: StepType
  body: string | null
  mediaId: string | null
  mediaUrl?: string | null
  mediaMimeType: string | null
  caption: string | null
  templateId: string | null
}

let counter = 0
export const newStep = (patch: Partial<StepDraft> = {}): StepDraft => ({
  key: `step-${++counter}`,
  amount: '0',
  unit: 'hours',
  type: 'text',
  body: '',
  mediaId: '',
  mediaUrl: '',
  mediaMimeType: '',
  fileName: '',
  uploading: false,
  caption: '',
  templateId: '',
  ...patch,
})

export function draftFromStep(step: SavedStep): StepDraft {
  const m = step.delayMinutes
  const unit: Unit = m > 0 && m % UNIT_MINUTES.days === 0 ? 'days' : m % 60 === 0 ? 'hours' : 'minutes'
  return newStep({
    amount: String(m / UNIT_MINUTES[unit]),
    unit,
    type: step.messageType,
    body: step.body ?? '',
    mediaId: step.mediaId ?? '',
    mediaUrl: step.mediaUrl ?? '',
    mediaMimeType: step.mediaMimeType ?? '',
    fileName: step.mediaId || step.mediaUrl ? 'Saved image' : '',
    caption: step.caption ?? '',
    templateId: step.templateId ?? '',
  })
}

/** The wait in minutes, or null when what was typed isn't a whole number within the limit. */
export function delayOf(step: Pick<StepDraft, 'amount' | 'unit'>): number | null {
  if (!/^\d+$/.test(step.amount.trim())) return null
  const minutes = Number(step.amount) * UNIT_MINUTES[step.unit]
  return minutes <= MAX_DELAY_MINUTES ? minutes : null
}

/** Minutes after joining that each step goes out: the waits add up. */
export const elapsedMinutes = (steps: StepDraft[]) => steps.reduce<number[]>((all, s) => [...all, (all.at(-1) ?? 0) + (delayOf(s) ?? 0)], [])

/** "1 day 6 minutes". */
export function durationText(minutes: number): string {
  const days = Math.floor(minutes / UNIT_MINUTES.days)
  const hours = Math.floor((minutes % UNIT_MINUTES.days) / 60)
  const rest = minutes % 60
  const part = (n: number, word: string) => (n > 0 ? `${n} ${word}${n === 1 ? '' : 's'}` : '')
  return [part(days, 'day'), part(hours, 'hour'), part(rest, 'minute')].filter(Boolean).join(' ')
}

export const afterText = (minutes: number) => (minutes === 0 ? 'right away' : `after ${durationText(minutes)}`)

export interface TemplateChoice {
  id: string
  name: string
  type: string
  status: string
  headerType?: string
  variables?: string[]
}

/** Sequences can send approved templates with no media header and at most one variable (the contact's name). */
export const usableInSequence = (t: TemplateChoice) =>
  t.status === 'APPROVED' && (t.variables?.length ?? 0) <= 1 && t.type !== 'media' && !['image', 'video', 'document'].includes((t.headerType ?? '').toLowerCase())

export function stepProblem(step: StepDraft, elapsed: number, templates: TemplateChoice[]): string | null {
  if (delayOf(step) === null) return 'Enter the wait as a whole number, up to 90 days.'
  if (step.type !== 'template' && elapsed >= WINDOW_MINUTES) return 'It goes out 24 hours or more after joining, so it must be a template.'
  if (step.type === 'text') return step.body.trim() ? null : 'Write the message.'
  if (step.type === 'image') {
    if (step.uploading) return 'Wait for the image to finish uploading.'
    return step.mediaId || step.mediaUrl ? null : 'Upload an image.'
  }
  if (!step.templateId) return 'Choose a template.'
  const template = templates.find((t) => t.id === step.templateId)
  return template && usableInSequence(template) ? null : "This template can't be used in a sequence now. Choose another."
}

/** Only the chosen kind of message is sent for each step. Call once every step is free of problems. */
export function stepInputs(steps: StepDraft[]): StepInput[] {
  return steps.map((s) => {
    const base = { delayMinutes: delayOf(s) ?? 0, messageType: s.type }
    if (s.type === 'text') return { ...base, body: s.body.trim() }
    if (s.type === 'image') {
      const file = s.mediaId ? { mediaId: s.mediaId } : { mediaUrl: s.mediaUrl }
      return { ...base, ...file, mediaMimeType: s.mediaMimeType || null, caption: s.caption.trim() || null }
    }
    return { ...base, templateId: s.templateId }
  })
}

/** A form that matches this has the same steps, however they were typed. */
export const stepsSignature = (steps: StepDraft[]) =>
  JSON.stringify(steps.map((s) => [delayOf(s) ?? s.amount, s.type, s.type === 'text' ? s.body.trim() : s.type === 'image' ? [s.mediaId, s.mediaUrl, s.caption.trim()] : s.templateId]))

export interface FormValues {
  name: string
  stopOnReply: boolean
  steps: StepDraft[]
  stopRules: ConditionSpec
}

export interface SequenceChanges {
  name?: string
  stopOnReply?: boolean
  steps?: StepInput[]
  /** null removes every stop rule. */
  exitFilters?: ConditionSpec | null
}

/**
 * Only what differs from the saved sequence. Untouched steps and stop rules are left out, so renaming doesn't
 * rewrite them.
 */
export function changesBetween(start: FormValues, now: FormValues): SequenceChanges {
  return {
    ...(now.name.trim() !== start.name.trim() ? { name: now.name.trim() } : {}),
    ...(now.stopOnReply !== start.stopOnReply ? { stopOnReply: now.stopOnReply } : {}),
    ...(stepsSignature(now.steps) !== stepsSignature(start.steps) ? { steps: stepInputs(now.steps) } : {}),
    ...(specSignature(now.stopRules) !== specSignature(start.stopRules) ? { exitFilters: now.stopRules.rules.length ? now.stopRules : null } : {}),
  }
}
