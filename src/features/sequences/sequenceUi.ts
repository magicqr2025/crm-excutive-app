import type { Sequence, SequenceMessageStatus, SequenceStatus, SequenceStep } from '@/api/sequencesApi'

export const SEQUENCE_STATUS: Record<SequenceStatus, { label: string; tone: 'success' | 'neutral' }> = {
  active: { label: 'Active', tone: 'success' },
  paused: { label: 'Paused', tone: 'neutral' },
}

export const MESSAGE_STATUS: Record<SequenceMessageStatus, { label: string; tone: 'success' | 'info' | 'error' }> = {
  sent: { label: 'Sent', tone: 'info' },
  delivered: { label: 'Delivered', tone: 'info' },
  read: { label: 'Read', tone: 'success' },
  failed: { label: 'Failed', tone: 'error' },
}

/** "right away", "5 minutes later", "1 day later": the wait counts from the step before. */
export function waitText(minutes: number): string {
  if (minutes === 0) return 'right away'
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'} later`
  if (minutes % (24 * 60) === 0) return unit(minutes / (24 * 60), 'day')
  if (minutes % 60 === 0) return unit(minutes / 60, 'hour')
  return unit(minutes, 'minute')
}

export function stepContent(step: SequenceStep): string {
  if (step.messageType === 'template') return step.templateName ?? 'Template (no longer in the list)'
  if (step.messageType === 'image') return step.caption ?? 'No caption'
  return step.body ?? ''
}

export const STEP_TYPE: Record<SequenceStep['messageType'], string> = { text: 'Text', image: 'Image', template: 'Template' }

/** Where everyone who ever joined is now; empty groups are left out, except those still in it. */
export function contactGroups(counts: Sequence['counts']) {
  return [
    { label: 'Still in it', value: counts.active },
    { label: 'Finished', value: counts.completed },
    { label: 'Stopped: replied', value: counts.replied },
    { label: 'Stopped: stop rule', value: counts.exited },
    { label: 'Unsubscribed', value: counts.unsubscribed },
    { label: 'Failed', value: counts.failed },
  ].filter((g, i) => i === 0 || g.value > 0)
}
