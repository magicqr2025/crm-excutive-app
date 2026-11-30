import type { CreateTemplateInput, HeaderFormat } from '@/api/templatesApi'

// The new-template form: what must be fixed before it can be submitted, and what is sent.

export const BODY_MAX = 1024
export const HEADER_TEXT_MAX = 60
export const FOOTER_MAX = 60

export const LANGUAGES = [
  { value: 'en_US', label: 'English (US)' },
  { value: 'en_GB', label: 'English (UK)' },
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'Hindi' },
  { value: 'mr', label: 'Marathi' },
  { value: 'gu', label: 'Gujarati' },
  { value: 'ta', label: 'Tamil' },
  { value: 'te', label: 'Telugu' },
  { value: 'bn', label: 'Bengali' },
  { value: 'es', label: 'Spanish' },
  { value: 'pt_BR', label: 'Portuguese (Brazil)' },
]

export type MediaFormat = 'IMAGE' | 'VIDEO' | 'DOCUMENT'

/** WhatsApp's own limits for a header sample. */
export const SAMPLE_RULES: Record<MediaFormat, { types: string[]; maxMb: number; hint: string; header: string }> = {
  IMAGE: { types: ['image/jpeg', 'image/png'], maxMb: 5, hint: 'JPG or PNG, up to 5 MB', header: 'Image' },
  VIDEO: { types: ['video/mp4'], maxMb: 16, hint: 'MP4, up to 16 MB', header: 'Video' },
  DOCUMENT: { types: ['application/pdf'], maxMb: 100, hint: 'PDF, up to 100 MB', header: 'Document' },
}

export const isMediaFormat = (format: HeaderFormat): format is MediaFormat => format === 'IMAGE' || format === 'VIDEO' || format === 'DOCUMENT'

export function sampleProblem(format: MediaFormat, file: { type: string; size: number }): string | null {
  const rules = SAMPLE_RULES[format]
  if (!rules.types.includes(file.type)) return `That file type isn't accepted here: ${rules.hint}.`
  if (file.size > rules.maxMb * 1024 * 1024) return `That file is too large: ${rules.hint}.`
  return null
}

export interface TemplateDraft {
  name: string
  category: 'MARKETING' | 'UTILITY'
  language: string
  headerFormat: HeaderFormat
  headerText: string
  body: string
  /** Example value per variable number. */
  examples: Record<string, string>
  footer: string
}

export const EMPTY_DRAFT: TemplateDraft = {
  name: '',
  category: 'MARKETING',
  language: 'en_US',
  headerFormat: 'NONE',
  headerText: '',
  body: '',
  examples: {},
  footer: '',
}

/** WhatsApp's template name: lowercase letters, digits and underscores (the server does the same). */
export const toTemplateName = (name: string) =>
  name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')

/** The numbered slots in the message, in number order, each once. */
export function variablesOf(body: string): string[] {
  const numbers = (body.match(/\{\{\s*\d+\s*\}\}/g) ?? []).map((m) => m.replace(/\D/g, ''))
  return [...new Set(numbers)].sort((a, b) => Number(a) - Number(b))
}

function bodyProblem(body: string): string | null {
  if (!body.trim()) return 'Write the message.'
  if (body.length > BODY_MAX) return `Keep the message under ${BODY_MAX} characters.`
  if ((body.match(/\{\{[^}]*\}\}/g) ?? []).some((slot) => !/^\{\{\d+\}\}$/.test(slot))) return 'Variables are numbers without spaces: {{1}}, {{2}}…'
  // The examples are sent by position, so a gap would put them against the wrong slot.
  if (variablesOf(body).some((n, i) => Number(n) !== i + 1)) return 'Number the variables in order, starting at {{1}}, with none skipped.'
  return null
}

export type DraftField = 'name' | 'header' | 'body' | 'examples'

/** What is wrong, by part of the form. `sample` is the header file's upload state. */
export function draftProblems(draft: TemplateDraft, sample: 'none' | 'uploading' | 'ready' | 'failed'): Partial<Record<DraftField, string>> {
  const problems: Partial<Record<DraftField, string>> = {}
  if (!toTemplateName(draft.name)) problems.name = 'Give the template a name (letters or numbers).'
  if (draft.headerFormat === 'TEXT') {
    if (!draft.headerText.trim()) problems.header = 'Enter the header text.'
    else if (draft.headerText.includes('{{')) problems.header = "The header can't contain variables."
  } else if (isMediaFormat(draft.headerFormat) && sample !== 'ready') {
    problems.header = sample === 'uploading' ? 'Wait for the sample file to finish uploading.' : 'Upload a sample file. WhatsApp needs it to approve the template.'
  }
  const body = bodyProblem(draft.body)
  if (body) problems.body = body
  if (variablesOf(draft.body).some((n) => !draft.examples[n]?.trim())) problems.examples = 'Give an example for every variable.'
  return problems
}

/** Only for a draft with no problem. */
export function inputOfTemplate(draft: TemplateDraft, sample: { handle?: string; mediaUrl?: string }, buttons: CreateTemplateInput['buttons']): CreateTemplateInput {
  const variables = variablesOf(draft.body)
  return {
    name: draft.name.trim(),
    category: draft.category,
    language: draft.language,
    bodyText: draft.body.trim(),
    exampleValues: variables.length ? variables.map((n) => draft.examples[n].trim()) : undefined,
    header:
      draft.headerFormat === 'NONE'
        ? undefined
        : draft.headerFormat === 'TEXT'
          ? { format: 'TEXT', text: draft.headerText.trim() }
          : { format: draft.headerFormat, handle: sample.handle, mediaUrl: sample.mediaUrl },
    footerText: draft.footer.trim() || undefined,
    buttons: buttons?.length ? buttons : undefined,
  }
}
