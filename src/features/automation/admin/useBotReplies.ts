import { useQuery } from '@tanstack/react-query'
import { fetchBotReplies } from '@/api/botsApi'
import { useAuthStore } from '@/store/useAuthStore'

export function useBotReplies(botId: string) {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  return useQuery({ queryKey: ['bot-replies', businessId, botId], queryFn: () => fetchBotReplies(botId) })
}
