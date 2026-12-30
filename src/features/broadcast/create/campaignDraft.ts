// The campaign form's rules: what is saved, what must be fixed first, and who is asked about. The same shapes and
// checks as orm-whatsapp's campaign form; the server checks them again.

export const MAX_RECIPIENTS = 5000
export const RECENT_DAYS = 30
export const MAX_REPLY_BUTTONS = 3
export const MAX_REPLY_LENGTH = 20
export const MAX_LINK_LABEL = 25
export const COPY_CODE_MAX = 20
const MAX_TEXT_PLAIN = 4096
/** Captions and messages with buttons are capped lower than plain text. */
const MAX_TEXT_RICH = 1024
const MB = 1024 * 1024

export const COUNTRIES = ['India (+91)', 'United States (+1)', 'United Kingdom (+44)', 'United Arab Emirates (+971)', 'Australia (+61)']

export type VariableSource = 'name' | 'phone' | 'text' | 'email' | 'lead_status' | 'owner' | 'pipeline' | 'product' | 'business'

export const VARIABLE_SOURCES: { value: VariableSource; label: string }[] = [
  { value: 'name', label: "Contact's name" },
  { value: 'phone', label: 'Phone number' },
  { value: 'email', label: 'Email' },
  { value: 'lead_status', label: 'Lead status' },
  { value: 'owner', label: 'Owner (staff) name' },
  { value: 'pipeline', label: 'Pipeline' },
  { value: 'product', label: 'Products' },
  { value: 'business', label: 'Business name (same for everyone)' },
  { value: 'text', label: 'Fixed text (same for everyone)' },
]
/** These can be empty for some contacts, so they take an "if empty" text. */
export const NEEDS_FALLBACK: VariableSource[] = ['name', 'email', 'lead_status', 'owner', 'pipeline', 'product']

export interface VariableValue {
  source: VariableSource
  text?: string
  fallback?: string
}

export interface CustomMedia {
  kind: 'image' | 'file'
  fileName: string
  mimeType: string
  /** Older campaigns, and ones made in the admin web app, carry a WhatsApp media id instead of a link. */
  mediaId?: string
  url?: string
}

export interface HeaderMedia {
  mediaId?: string
  url?: string
  fileName: string
  mimeType: string
}

export interface CampaignConfig {
  templateId: string
  templateVariables: Record<string, VariableValue>
  templateButtonValues?: Record<string, string>
  headerMedia?: HeaderMedia | null
  audienceType: 'any' | 'session'
  sessionWindowHours?: number
  includeLabelIds: string
  excludeLabelIds: string
  includeGroupIds?: string[]
  excludeGroupIds?: string[]
  country: string
  useRecentSubscribers: boolean
  assignLabelAfterBroadcast: string
  sendLater: boolean
  messageText?: string
  customMedia?: CustomMedia | null
  customButtons?: string[]
  customLink?: { label: string; url: string } | null
  // Anything else a saved campaign carries is sent back untouched.
  [key: string]: unknown
}

export const DEFAULT_CONFIG: CampaignConfig = {
  templateId: '',
  templateVariables: {},
  audienceType: 'any',
  sessionWindowHours: 24,
  includeLabelIds: '',
  excludeLabelIds: '',
  includeGroupIds: [],
  excludeGroupIds: [],
  country: '',
  useRecentSubscribers: false,
  assignLabelAfterBroadcast: '',
  sendLater: false,
  messageText: '',
  customMedia: null,
  customButtons: [],
  customLink: null,
}

export const splitTags = (value: string) =>
  value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)

export const windowHours = (config: CampaignConfig) => Math.max(1, Math.min(168, Math.round(config.sessionWindowHours ?? 24) || 24))

/** A free-form message is only possible for people who wrote within the last 24 hours. */
export const customAllowed = (config: CampaignConfig) => config.audienceType === 'session' && windowHours(config) <= 24

/** Only what decides who receives it: this is what the live count is asked about. */
export function audienceConfig(config: CampaignConfig) {
  return {
    audienceType: config.audienceType,
    sessionWindowHours: windowHours(config),
    includeLabelIds: config.includeLabelIds,
    excludeLabelIds: config.excludeLabelIds,
    includeGroupIds: config.includeGroupIds ?? [],
    excludeGroupIds: config.excludeGroupIds ?? [],
    country: config.country,
    useRecentSubscribers: config.useRecentSubscribers,
  }
}

/** No filter at all on "any contact" means the whole contact list. */
export const reachesEveryone = (c: CampaignConfig) => c.audienceType === 'any' && !c.includeLabelIds.trim() && !c.excludeLabelIds.trim() && !c.includeGroupIds?.length && !c.excludeGroupIds?.length && !c.country && !c.useRecentSubscribers

// ---- The chosen template ----

export interface TemplateFacts {
  id: string
  name: string
  type: string
  headerType?: string
  headerMediaUrl?: string
  variables?: string[]
  mixedButtons?: { text?: string; kind?: string; urlType?: string; value?: string; example?: string; index?: number }[]
}

export type HeaderKind = 'Image' | 'Video' | 'Document' | 'unknown' | null

/** 'unknown' = a media template synced before headers were stored: it has to be synced again. */
export function headerKindOf(template: TemplateFacts | undefined): HeaderKind {
  if (!template) return null
  const kind = template.headerType === 'Image' || template.headerType === 'Video' || template.headerType === 'Document' ? template.headerType : null
  return kind ?? (template.type === 'media' ? 'unknown' : null)
}

/** Documents are held to 20 MB, the same as a custom message's file. */
export const HEADER_RULES: Record<'Image' | 'Video' | 'Document', { types: string[]; maxMb: number; hint: string }> = {
  Image: { types: ['image/jpeg', 'image/png'], maxMb: 5, hint: 'JPG or PNG, up to 5 MB' },
  Video: { types: ['video/mp4'], maxMb: 16, hint: 'MP4, up to 16 MB' },
  Document: { types: ['application/pdf'], maxMb: 20, hint: 'PDF, up to 20 MB' },
}
export const CUSTOM_RULES: Record<'image' | 'file', { accept: string; maxMb: number; hint: string }> = {
  image: { accept: 'image/jpeg,image/png', maxMb: 5, hint: 'JPG or PNG, up to 5 MB' },
  file: { accept: '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv', maxMb: 20, hint: 'PDF, Office, TXT or CSV, up to 20 MB' },
}
const DOCUMENT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
}

/**
 * The type a custom message's file is stored as, or null if it isn't allowed. Documents go by their extension:
 * some devices report no type, or a different one, and storage accepts only these.
 */
export function customFileType(kind: 'image' | 'file', file: { name: string; type: string }): string | null {
  if (kind === 'image') return file.type === 'image/jpeg' || file.type === 'image/png' ? file.type : null
  return DOCUMENT_TYPES[file.name.split('.').pop()?.toLowerCase() ?? ''] ?? null
}

export const tooLarge = (size: number, maxMb: number) => size > maxMb * MB

const SAVED_MIME: Record<string, string> = { Image: 'image/jpeg', Video: 'video/mp4', Document: 'application/pdf' }

/** The template's own saved file, sent by its link, so nothing has to be uploaded again. */
export function savedHeader(template: TemplateFacts): HeaderMedia | null {
  const kind = headerKindOf(template)
  if (!kind || kind === 'unknown' || !template.headerMediaUrl) return null
  const fileName = decodeURIComponent(template.headerMediaUrl.split('?')[0].split('/').pop() || 'file')
  return { url: template.headerMediaUrl, fileName, mimeType: SAVED_MIME[kind] }
}

export interface ButtonInput {
  index: number
  kind: 'url' | 'copy_code'
  text: string
  defaultValue: string
}

/** Buttons needing a value on every send: a link ending in {{1}}, or a copy-code button. Mirrors the server. */
export function buttonInputs(template: TemplateFacts | undefined): ButtonInput[] {
  return (template?.mixedButtons ?? [])
    .map((b, i) => ({ b, index: Number.isInteger(b.index) ? (b.index as number) : i }))
    .filter(({ b }) => (b.kind === 'visit-website' && b.urlType === 'dynamic') || b.kind === 'copy-offer-code')
    .map(({ b, index }) => ({
      index,
      kind: b.kind === 'copy-offer-code' ? ('copy_code' as const) : ('url' as const),
      text: b.text || (b.kind === 'copy-offer-code' ? 'Copy offer code' : 'Link'),
      defaultValue: (b.kind === 'copy-offer-code' ? b.example || b.value : b.example) || '',
    }))
}

export function buttonValueProblem(input: ButtonInput, typed: string | undefined): string | null {
  const value = typed?.trim() || input.defaultValue
  if (!value) return input.kind === 'copy_code' ? 'Enter the offer code.' : 'Enter the value for the link.'
  return input.kind === 'copy_code' && value.length > COPY_CODE_MAX ? `The offer code can be at most ${COPY_CODE_MAX} characters.` : null
}

// ---- What is wrong ----

export type MessageKind = 'template' | 'custom'

export const textLimit = (c: CampaignConfig) => (c.customMedia || (c.customButtons ?? []).length > 0 || c.customLink ? MAX_TEXT_RICH : MAX_TEXT_PLAIN)

function customProblem(config: CampaignConfig, uploading: boolean): string | null {
  const text = (config.messageText ?? '').trim()
  const media = config.customMedia
  const buttons = (config.customButtons ?? []).map((b) => b.trim())
  const link = config.customLink
  if (!text && !media) return 'Add text, an image or a file.'
  if ((config.messageText ?? '').length > textLimit(config)) return `Keep the text under ${textLimit(config)} characters.`
  if (media && uploading) return 'Wait for the upload to finish.'
  if (media && !media.mediaId && !media.url) return 'The upload failed. Choose the file again, or remove it.'
  if (link) {
    if (!text) return 'A link button needs message text.'
    if (!link.label.trim() || link.label.trim().length > MAX_LINK_LABEL) return `Give the link button a label of up to ${MAX_LINK_LABEL} characters.`
    let secure = false
    try {
      secure = new URL(link.url.trim()).protocol === 'https:'
    } catch {
      secure = false
    }
    return secure ? null : 'Enter a full web address for the link button, starting with https://'
  }
  if (buttons.length > MAX_REPLY_BUTTONS) return `At most ${MAX_REPLY_BUTTONS} buttons.`
  if (buttons.length > 0) {
    if (!text) return 'Buttons need message text.'
    if (buttons.some((b) => !b || b.length > MAX_REPLY_LENGTH)) return `Fill in every button, with up to ${MAX_REPLY_LENGTH} characters.`
    if (new Set(buttons.map((b) => b.toLowerCase())).size !== buttons.length) return 'Button labels must be different.'
  }
  return null
}

export interface DraftState {
  name: string
  config: CampaignConfig
  kind: MessageKind
  template: TemplateFacts | undefined
  uploading: boolean
  /** Local date and time as typed, only used when scheduling. */
  date: string
  time: string
}

export function scheduledAt(state: Pick<DraftState, 'config' | 'date' | 'time'>): Date | null {
  if (!state.config.sendLater || !state.date || !state.time) return null
  const at = new Date(`${state.date}T${state.time}`)
  return Number.isNaN(at.getTime()) ? null : at
}

export type CampaignField = 'name' | 'message' | 'schedule'

export function campaignProblems(state: DraftState, now: number): Partial<Record<CampaignField, string>> {
  const { config, template, kind, uploading } = state
  const problems: Partial<Record<CampaignField, string>> = {}
  if (!state.name.trim()) problems.name = 'Give the campaign a name.'
  if (kind === 'custom' && !customAllowed(config)) {
    problems.message = `WhatsApp only allows a custom message within 24 hours. For ${windowHours(config)} hours, use a template or choose 24h.`
  } else if (kind === 'custom') {
    const custom = customProblem(config, uploading)
    if (custom) problems.message = custom
  } else if (!config.templateId || !template) {
    problems.message = 'Choose an approved template.'
  } else {
    const header = headerKindOf(template)
    const missing = (template.variables ?? []).filter((v) => {
      const value = config.templateVariables[v]
      return !value || (value.source === 'text' && !value.text?.trim())
    })
    const badButton = buttonInputs(template)
      .map((b) => buttonValueProblem(b, config.templateButtonValues?.[String(b.index)]))
      .find(Boolean)
    if (header === 'unknown') problems.message = "Sync your templates first, so this template's header is known."
    else if (header && uploading) problems.message = 'Wait for the header file to finish uploading.'
    else if (header && !config.headerMedia?.mediaId && !config.headerMedia?.url) problems.message = `Choose the header ${header.toLowerCase()} for this template.`
    else if (missing.length) problems.message = `Fill in ${missing.map((v) => `{{${v}}}`).join(', ')}.`
    else if (badButton) problems.message = badButton
  }
  if (config.sendLater) {
    const at = scheduledAt(state)
    if (!at) problems.schedule = 'Pick a date and time.'
    else if (at.getTime() <= now) problems.schedule = 'Pick a time in the future.'
  }
  return problems
}

/** What is saved: only the chosen kind of message, so a campaign never carries two. */
export function savedConfig({ config, kind, template }: Pick<DraftState, 'config' | 'kind' | 'template'>): CampaignConfig {
  const base = { ...config, sessionWindowHours: windowHours(config), assignLabelAfterBroadcast: config.assignLabelAfterBroadcast.trim() }
  if (kind === 'custom') {
    return {
      ...base,
      templateId: '',
      templateVariables: {},
      templateButtonValues: {},
      headerMedia: null,
      messageText: (config.messageText ?? '').trim(),
      customButtons: config.customLink ? [] : (config.customButtons ?? []).map((b) => b.trim()),
      customLink: config.customLink ? { label: config.customLink.label.trim(), url: config.customLink.url.trim() } : null,
    }
  }
  return {
    ...base,
    messageText: '',
    customMedia: null,
    customButtons: [],
    customLink: null,
    // Only this template's variables and typed button values, so nothing is left over from another template.
    templateVariables: Object.fromEntries((template?.variables ?? []).map((v) => [v, config.templateVariables[v]])),
    templateButtonValues: Object.fromEntries(
      buttonInputs(template)
        .map((b) => [String(b.index), (config.templateButtonValues?.[String(b.index)] ?? '').trim()])
        .filter(([, value]) => value),
    ),
    headerMedia: headerKindOf(template) ? (config.headerMedia ?? null) : null,
  }
}
