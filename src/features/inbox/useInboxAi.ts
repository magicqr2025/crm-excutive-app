import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as inboxApi from '@/api/inboxApi'
import { useAuthStore } from '@/store/useAuthStore'

/** The AI agents a chat can be given to. */
export function useAiAgentChoices(enabled: boolean) {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  return useQuery({ queryKey: ['ai-agent-choices', businessId], queryFn: inboxApi.fetchAiAgentChoices, enabled, staleTime: 30_000 })
}

function useRefreshChat() {
  const queryClient = useQueryClient()
  return (conversationId: string) => {
    void queryClient.invalidateQueries({ queryKey: ['conversations'] })
    // Giving a chat to an agent, or resuming it, can make the agent answer straight away.
    void queryClient.invalidateQueries({ queryKey: ['messages', conversationId] })
  }
}

export function useAssignAiAgent() {
  const refresh = useRefreshChat()
  return useMutation({
    mutationFn: ({ conversationId, agentId }: { conversationId: string; agentId: string }) => inboxApi.assignAiAgent(conversationId, agentId),
    onSettled: (_d, _e, v) => refresh(v.conversationId),
  })
}

export function useChangeAiAgent() {
  const refresh = useRefreshChat()
  return useMutation({
    mutationFn: ({ conversationId, action }: { conversationId: string; action: 'stop' | 'resume' | 'remove' }) => inboxApi.changeAiAgentState(conversationId, action),
    onSettled: (_d, _e, v) => refresh(v.conversationId),
  })
}

/** Reads the chat again from the server, so a button is never acted on from a screen that is a few seconds old. */
export function useFreshChat() {
  const queryClient = useQueryClient()
  return async (conversationId: string): Promise<inboxApi.Conversation | null> => {
    const list = await queryClient.fetchQuery({ queryKey: ['conversations', ''], queryFn: () => inboxApi.fetchConversations(), staleTime: 0 })
    return list.find((c) => c.id === conversationId) ?? null
  }
}
