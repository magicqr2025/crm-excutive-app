import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchAllProjects } from '@/api/projectsApi'
import { useToast } from '@/components/ui/useToast'
import { errorText } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'

/** Under 'task-types', so a change here also refreshes the project lists in the task screens. */
export function useAllProjects() {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  return useQuery({ queryKey: ['task-types', 'all', businessId], queryFn: fetchAllProjects })
}

/** One change to a project or its statuses. Tasks carry the project name and status, so they refresh too. */
export function useProjectChange<TVars, TResult = unknown>(fn: (vars: TVars) => Promise<TResult>, done?: (result: TResult) => void, { leaveFirst = false } = {}) {
  const queryClient = useQueryClient()
  const { show } = useToast()
  const refresh = () => Promise.all(['task-types', 'tasks'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
  return useMutation({
    mutationFn: fn,
    onSuccess: async (result) => {
      // The list is read again first, so a new project is there before its page opens. A deleted one is left first.
      if (leaveFirst) done?.(result)
      await refresh()
      if (!leaveFirst) done?.(result)
    },
    onError: (e) => {
      show({ title: errorText(e), tone: 'error' })
      void refresh()
    },
  })
}
