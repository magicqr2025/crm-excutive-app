import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from '@/api/pipelineApi'

export function usePipeline(id: string) {
  // Not refetched in the background: a refresh must not move values under someone editing them.
  return useQuery({ queryKey: ['pipeline', id], queryFn: () => api.fetchPipeline(id), enabled: !!id, refetchOnWindowFocus: false })
}

export function usePipelineAgents(id: string) {
  return useQuery({ queryKey: ['pipeline-agents', id], queryFn: () => api.fetchPipelineAgents(id), enabled: !!id })
}

export function usePipelines() {
  return useQuery({ queryKey: ['pipeline-list'], queryFn: api.fetchPipelines })
}

function useRefreshPipelines() {
  const queryClient = useQueryClient()
  // The staff list too: turning someone on in one pipeline can change their profile switch.
  return () =>
    Promise.all(
      [['my-lead-campaigns'], ['pipeline'], ['pipeline-agents'], ['pipeline-list'], ['team', 'staff']].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    )
}

export function useSavePipeline(id: string | null) {
  const refresh = useRefreshPipelines()
  return useMutation({
    mutationFn: (input: Partial<api.PipelineInput>) => (id ? api.updatePipeline(id, input) : api.createPipeline(input as api.PipelineInput)),
    onSuccess: refresh,
  })
}

export function useSetPipelineAgent(pipelineId: string) {
  const refresh = useRefreshPipelines()
  return useMutation({
    mutationFn: ({ userId, enabled, onlyThisPipeline }: { userId: string; enabled: boolean; onlyThisPipeline?: boolean }) =>
      api.setPipelineAgentEnabled(pipelineId, userId, enabled, onlyThisPipeline),
    onSuccess: refresh,
  })
}
