import type { AiConnection, AiMonthUsage, AiProviderId, SaveAiConnection } from '@/api/aiSettingsApi'

export const KEY_LINKS: Record<AiProviderId, string> = {
  openai: 'https://platform.openai.com/api-keys',
  gemini: 'https://aistudio.google.com/apikey',
  claude: 'https://console.anthropic.com/settings/keys',
  kie: 'https://kie.ai/api-key',
}

export const PROVIDER_BLURB: Record<AiProviderId, string> = {
  openai: 'GPT models',
  gemini: 'Gemini models',
  claude: 'Claude models',
  kie: 'Claude, GPT, Gemini, Grok, DeepSeek and Kimi with one key',
}

/** What each stored job name is called on screen. */
export const FEATURE_LABELS: Record<string, string> = {
  call_analysis: 'Call analysis',
  lead_insight: 'Customer insight',
  agent_reply: 'AI agent replies',
  agent_test: 'Agent test chat',
}

export const MIN_KEY = 8
export const MIN_LIMIT = 1000

/** The monthly limit text as a number: empty = no limit, otherwise a whole number of at least 1,000. */
export function parseLimit(text: string): { value: number | null; error: string | null } {
  const t = text.replace(/[, ]/g, '')
  if (!t) return { value: null, error: null }
  const n = Number(t)
  if (!Number.isInteger(n) || n < MIN_LIMIT) return { value: null, error: `The monthly limit must be a whole number of at least ${MIN_LIMIT.toLocaleString()} tokens, or empty for no limit.` }
  return { value: n, error: null }
}

export const providerLabel = (status: AiConnection, id: AiProviderId) => status.providers.find((p) => p.id === id)?.label ?? id

/** Only jobs with a model are kept; an empty one means "use the default model". */
export const cleanFeatureModels = (map: Record<string, string>) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v))

export interface AiForm {
  provider: AiProviderId
  model: string
  limit: string
  featureModels: Record<string, string>
  /** A key was typed or pasted. */
  newKey: string
}

/** The first thing wrong with the form, or null. */
export function aiProblem(form: AiForm, status: AiConnection): string | null {
  const reuseKey = status.configured && form.provider === status.provider
  if (!form.newKey && !reuseKey) return `Enter your ${providerLabel(status, form.provider)} API key.`
  if (form.newKey && form.newKey.length < MIN_KEY) return 'That API key is too short.'
  if (!form.model.trim()) return 'Choose a model: use Load models, or type a model name.'
  return parseLimit(form.limit).error
}

/** What is sent. The key is only included when one was typed. */
export function aiPayload(form: AiForm): SaveAiConnection {
  return {
    provider: form.provider,
    model: form.model.trim(),
    monthly_token_limit: parseLimit(form.limit).value,
    feature_models: cleanFeatureModels(form.featureModels),
    ...(form.newKey ? { api_key: form.newKey } : {}),
  }
}

/** What changes for every AI feature when a connected account is saved. */
export function aiChanges(form: AiForm, saved: AiConnection): string[] {
  const lines: string[] = []
  if (form.provider !== saved.provider) lines.push(`The provider changes to ${providerLabel(saved, form.provider)}. From now on this account is charged, not ${saved.provider_label}.`)
  else if (form.newKey) lines.push('The API key is replaced.')
  if (form.model.trim() !== (saved.model ?? '')) lines.push(`The default model changes to ${form.model.trim()}.`)
  const before = cleanFeatureModels(saved.feature_models ?? {})
  const after = cleanFeatureModels(form.featureModels)
  for (const job of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if ((before[job] ?? '') !== (after[job] ?? '')) lines.push(`${FEATURE_LABELS[job] ?? job} uses ${after[job] ? after[job] : 'the default model'}.`)
  }
  const limit = parseLimit(form.limit).value
  if (limit !== (saved.monthly_token_limit ?? null)) lines.push(limit === null ? 'The monthly limit is removed.' : `The monthly limit is ${limit.toLocaleString()} tokens. AI pauses for the month once it is used.`)
  return lines
}

export function usagePercent(usage: AiMonthUsage, limit: number | null | undefined): number | null {
  return limit ? Math.min(100, Math.round((usage.total_tokens / limit) * 100)) : null
}
