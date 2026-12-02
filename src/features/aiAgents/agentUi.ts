import type { AiAgent, AiAgentInput } from '@/api/aiAgentsApi'

// What the server allows (crmbackend ai.schema.js). Mirrored here so a problem shows before saving.
export const LIMITS = { total: 60_000, name: 120, description: 500, instructions: 4000, tone: 200, knowledge: 30_000, rules: 3000, faqs: 100, faqQ: 300, faqA: 1500, products: 50, productName: 120, productDetails: 3000, phrases: 20, phrase: 60, handoffMessage: 500, model: 200 }
export const MAX_TEST_MESSAGES = 40
export const MAX_TEST_TEXT = 2000

export const LANGUAGES = ['Hindi', 'English', 'Hinglish (Hindi written in English letters)', 'Marathi', 'Gujarati', 'Tamil', 'Telugu', 'Bengali', 'Kannada', 'Punjabi']
export const PHRASE_SUGGESTIONS = ['human', 'person', 'manager', 'call me', 'callback', 'complaint']

export const CONFIRM_WORD = 'DELETE'
export const typedOk = (typed: string) => typed.trim().toUpperCase() === CONFIRM_WORD

/** A new agent starts switched OFF: it can't answer anyone until it has been tried and switched on on purpose. */
export const EMPTY_AGENT: AiAgentInput = {
  name: '',
  description: null,
  is_active: false,
  instructions: '',
  tone: null,
  language: null,
  knowledge: null,
  faqs: [],
  products: [],
  use_catalog: true,
  rules: null,
  handoff: { phrases: [], on_angry: true, max_replies: null, message: null },
  stage_ids: [],
  include_no_lead: true,
  model: null,
}

const blankToNull = (v: string | null) => (v && v.trim() ? v.trim() : null)

/** An agent as the editor holds it, with every field present. */
export function inputFromAgent(a: AiAgent): AiAgentInput {
  return {
    name: a.name,
    description: a.description,
    is_active: a.is_active,
    instructions: a.instructions,
    tone: a.tone,
    language: a.language,
    knowledge: a.knowledge,
    faqs: a.faqs,
    products: a.products,
    use_catalog: a.use_catalog,
    rules: a.rules,
    handoff: { ...EMPTY_AGENT.handoff, ...a.handoff },
    stage_ids: a.stage_ids,
    include_no_lead: a.include_no_lead,
    model: a.model,
  }
}

/** The draft as the server wants it: blanks become null and empty rows are dropped. */
export function cleanAgent(d: AiAgentInput): AiAgentInput {
  return {
    ...d,
    name: d.name.trim(),
    description: blankToNull(d.description),
    instructions: d.instructions.trim(),
    tone: blankToNull(d.tone),
    language: blankToNull(d.language),
    knowledge: blankToNull(d.knowledge),
    rules: blankToNull(d.rules),
    model: blankToNull(d.model),
    faqs: d.faqs.map((f) => ({ q: f.q.trim(), a: f.a.trim() })).filter((f) => f.q && f.a),
    products: d.products.map((p) => ({ name: p.name.trim(), details: p.details.trim() })).filter((p) => p.name),
    handoff: { ...d.handoff, phrases: d.handoff.phrases.map((p) => p.trim()).filter(Boolean), message: blankToNull(d.handoff.message) },
  }
}

/** The same count as the server's: all of it goes to the AI with every reply. */
export function agentSize(a: Pick<AiAgentInput, 'instructions' | 'knowledge' | 'rules' | 'faqs' | 'products'>): number {
  return (
    a.instructions.length +
    (a.knowledge?.length ?? 0) +
    (a.rules?.length ?? 0) +
    a.faqs.reduce((n, f) => n + f.q.length + f.a.length, 0) +
    a.products.reduce((n, p) => n + p.name.length + p.details.length, 0)
  )
}

/** What stops a save, in plain words, or null. */
export function agentProblem(b: AiAgentInput): string | null {
  if (!b.name) return 'Give the agent a name.'
  if (!b.instructions) return 'Describe what this agent should do.'
  if (agentSize(b) > LIMITS.total) return 'This agent has too much text. Shorten it or remove what is rarely needed.'
  return null
}

/** The test chat can only run once the agent has a name and a job. */
export const canTest = (b: AiAgentInput) => Boolean(b.name && b.instructions)

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Plain lines for what a save changes, shown before changing an agent that is switched on. */
export function agentChanges(before: AiAgentInput, after: AiAgentInput): string[] {
  const lines: string[] = []
  if (before.name !== after.name) lines.push('The name')
  if (!same(before.description, after.description)) lines.push('The note for your team')
  if (before.is_active !== after.is_active) lines.push(after.is_active ? 'The agent is switched on' : 'The agent is switched off')
  if (before.instructions !== after.instructions) lines.push('What it does (instructions)')
  if (before.tone !== after.tone) lines.push('Its tone')
  if (before.language !== after.language) lines.push('The language it replies in')
  if (before.knowledge !== after.knowledge) lines.push('What it knows about your business')
  if (!same(before.products, after.products) || before.use_catalog !== after.use_catalog) lines.push('The products it can quote')
  if (!same(before.faqs, after.faqs)) lines.push('Its frequently asked questions')
  if (before.rules !== after.rules) lines.push('What it must never do')
  if (!same(before.handoff, after.handoff)) lines.push('When it hands over to a person')
  if (!same(before.stage_ids, after.stage_ids) || before.include_no_lead !== after.include_no_lead) lines.push('Where it works')
  if (before.model !== after.model) lines.push('The AI model it uses')
  return lines
}
