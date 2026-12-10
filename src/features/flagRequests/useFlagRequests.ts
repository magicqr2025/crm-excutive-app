import { useMutation, useQueryClient } from '@tanstack/react-query'
import { fetchFlagRequestsPage, replyToFlagRequest, sendFlagRequest, type FlagRequestFilters } from '@/api/flagRequestsApi'
import { usePagedList } from '@/lib/usePagedList'
import { useAuthStore } from '@/store/useAuthStore'

export function useFlagRequestsList(filters: FlagRequestFilters, enabled = true) {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  return usePagedList({
    queryKey: ['flag-requests', businessId, filters],
    fetchPage: (page) => fetchFlagRequestsPage({ ...filters, page }),
    enabled: enabled && Boolean(businessId),
    refetchInterval: 60_000,
  })
}

// Sending or answering changes the lists, the lead's flag, its timeline and the bell.
function useRefreshAfterFlag() {
  const queryClient = useQueryClient()
  return () => {
    for (const key of ['flag-requests', 'my-leads', 'campaign-leads', 'lead', 'lead-activity', 'notifications']) {
      queryClient.invalidateQueries({ queryKey: [key] })
    }
  }
}

export function useSendFlagRequest() {
  const refresh = useRefreshAfterFlag()
  return useMutation({ mutationFn: sendFlagRequest, onSuccess: refresh })
}

export function useReplyFlagRequest() {
  const refresh = useRefreshAfterFlag()
  return useMutation({ mutationFn: replyToFlagRequest, onSuccess: refresh })
}
