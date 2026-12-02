import type { ConversationAi } from '@/api/inboxApi'

// What an AI agent is doing in a chat, in words for the team. Pure, so the wording and the "should we ask first" rule can be checked.

export type AiTone = 'live' | 'warn' | 'neutral'

export interface AiView {
  kind: 'live' | 'off' | 'handed_over' | 'stopped'
  message: string
  tone: AiTone
  /** The agent is writing replies, so staff can stop it. */
  canStop: boolean
  /** Stopped or handed over: staff can start it again. */
  canResume: boolean
}

/** True when the agent will write the next reply to the customer by itself. */
export const isAiAnswering = (ai: ConversationAi | null | undefined): boolean => Boolean(ai && ai.status === 'active' && ai.agentActive)

export function aiView(ai: ConversationAi | null | undefined): AiView | null {
  if (!ai) return null
  const name = ai.agentName || 'The AI agent'
  if (ai.status === 'active' && !ai.agentActive) {
    return { kind: 'off', message: `AI agent “${name}” is switched off, so nobody is answering this chat.`, tone: 'warn', canStop: false, canResume: false }
  }
  if (ai.status === 'active') return { kind: 'live', message: `AI agent “${name}” is replying to this chat.`, tone: 'live', canStop: true, canResume: false }
  if (ai.status === 'handed_over') {
    return { kind: 'handed_over', message: `AI agent “${name}” handed this chat over${ai.reason ? `: ${ai.reason}` : '.'}`, tone: 'warn', canStop: false, canResume: true }
  }
  return { kind: 'stopped', message: `AI agent “${name}” is stopped${ai.reason ? `. ${ai.reason}` : '.'}`, tone: 'neutral', canStop: false, canResume: true }
}

/** The small badge on a chat in the list, or null when no agent was ever given the chat. */
export function aiBadge(ai: ConversationAi | null | undefined): { label: string; tone: 'accent' | 'warning' | 'neutral' } | null {
  if (!ai) return null
  if (ai.status === 'active') return ai.agentActive ? { label: 'AI', tone: 'accent' } : { label: 'AI off', tone: 'warning' }
  if (ai.status === 'handed_over') return { label: 'AI handed over', tone: 'warning' }
  return { label: 'AI stopped', tone: 'neutral' }
}
