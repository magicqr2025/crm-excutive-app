import type { MessageTemplate } from '@/api/templatesApi'

/** The template's buttons, whichever way they are stored (the same choice as orm-whatsapp's preview). */
export function templateButtons(template: MessageTemplate): { id: string; text: string }[] {
  const buttons =
    template.variant === 'mixed'
      ? (template.mixedButtons ?? [])
      : template.buttonMode === 'cta'
        ? (template.ctaButtons ?? [])
        : template.buttonMode === 'quick-reply'
          ? (template.quickReplyButtons ?? []).map((text, i) => ({ id: `quick-${i}`, text }))
          : []
  return buttons.filter((b) => b.text?.trim()).map((b, i) => ({ id: b.id || `button-${i}`, text: b.text }))
}
