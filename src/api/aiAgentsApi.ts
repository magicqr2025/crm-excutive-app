import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'

// The business's AI chat agents, served by crmbackend's /ai/agents. Admin only. An agent runs on the business's own
// AI connection and, once it is given a WhatsApp chat, writes the replies the customer sees.

export interface AiAgentHandoff {
  /** Words that always mean "I want a person". */
  phrases: string[]
  on_angry: boolean
  /** Hand over after this many AI replies in one chat; null = no limit. */
  max_replies: number | null
  /** What the customer is told when the chat is handed over; null = a standard line. */
  message: string | null
}

export interface AiAgentFaq {
  q: string
  a: string
}

export interface AiAgentProduct {
  name: string
  details: string
}

export interface AiAgentCorrection {
  id: string
  question: string
  wrong_answer: string | null
  correction: string
  is_active: boolean
  created_at: string
}

/** What the editor changes (everything but ids, sizes and times). Always sent whole. */
export interface AiAgentInput {
  name: string
  description: string | null
  is_active: boolean
  instructions: string
  tone: string | null
  /** null = reply in the language the customer writes in */
  language: string | null
  knowledge: string | null
  faqs: AiAgentFaq[]
  products: AiAgentProduct[]
  /** Also give the agent the active products on the Products page, with their AI training notes. */
  use_catalog: boolean
  rules: string | null
  handoff: AiAgentHandoff
  /** Lead stage ids the agent may work in; empty = every stage. */
  stage_ids: string[]
  include_no_lead: boolean
  /** Overrides the connection's model for this agent; null = use the connection's. */
  model: string | null
}

export interface AiAgent extends AiAgentInput {
  id: string
  /** Characters carried into every reply. */
  size: number
  size_limit: number
  created_at: string
  updated_at: string
  /** list only */
  corrections_count?: number
  /** detail only, newest first */
  corrections?: AiAgentCorrection[]
}

export interface AgentTestMessage {
  role: 'customer' | 'agent'
  text: string
}

export interface AgentTestResult {
  reply: string | null
  handoff: boolean
  handoff_reason: string | null
}

export const AI_AGENTS_KEY = ['ai-agents'] as const
export const aiAgentKey = (id: string) => ['ai-agent', id] as const

const headers = (): HeadersInit => crmSessionAuthHeaders()
const idPath = (id: string) => encodeURIComponent(id)

export const fetchAiAgents = () => apiRequest<AiAgent[]>('/ai/agents', { headers: headers() })
export const fetchAiAgent = (id: string) => apiRequest<AiAgent>(`/ai/agents/${idPath(id)}`, { headers: headers() })
export const createAiAgent = (input: AiAgentInput) => apiRequest<AiAgent>('/ai/agents', { method: 'POST', headers: headers(), body: JSON.stringify(input) })
/** The editor sends the whole agent; the on/off switch sends only `is_active`, which the server leaves everything else alone for. */
export const updateAiAgent = (id: string, input: Partial<AiAgentInput>) => apiRequest<AiAgent>(`/ai/agents/${idPath(id)}`, { method: 'PUT', headers: headers(), body: JSON.stringify(input) })
/** Chats the agent was answering are set free: nobody answers them until someone takes them. */
export const deleteAiAgent = (id: string) => apiRequest<null>(`/ai/agents/${idPath(id)}`, { method: 'DELETE', headers: headers() })

/** One reply, from a saved agent and/or the editor's unsaved values. Nothing is stored or sent to anyone. */
export const testAiAgent = (input: { agent_id?: string; config?: AiAgentInput; messages: AgentTestMessage[] }) =>
  apiRequest<AgentTestResult>('/ai/agents/test', { method: 'POST', headers: headers(), body: JSON.stringify(input) })

export const addAiCorrection = (agentId: string, input: { question: string; wrong_answer?: string | null; correction: string }) =>
  apiRequest<AiAgentCorrection>(`/ai/agents/${idPath(agentId)}/corrections`, { method: 'POST', headers: headers(), body: JSON.stringify(input) })
export const updateAiCorrection = (agentId: string, id: string, input: { is_active: boolean }) =>
  apiRequest<AiAgentCorrection>(`/ai/agents/${idPath(agentId)}/corrections/${idPath(id)}`, { method: 'PUT', headers: headers(), body: JSON.stringify(input) })
export const deleteAiCorrection = (agentId: string, id: string) => apiRequest<null>(`/ai/agents/${idPath(agentId)}/corrections/${idPath(id)}`, { method: 'DELETE', headers: headers() })
