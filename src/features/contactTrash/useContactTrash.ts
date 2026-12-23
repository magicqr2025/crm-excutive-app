import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from '@/api/contactTrashApi'

// Moving a contact in or out of Trash changes what nearly every screen shows (lists, counts, inbox), so every
// cached query is refreshed rather than a hand-picked few.

export const useTrashList = (params: { search?: string; page: number; perPage: number }) =>
  useQuery({ queryKey: ['contact-trash', 'list', params], queryFn: () => api.fetchTrash(params), placeholderData: keepPreviousData })

export const useDeletionLog = (params: { page: number; perPage: number }) =>
  useQuery({ queryKey: ['contact-trash', 'log', params], queryFn: () => api.fetchDeletionLog(params), placeholderData: keepPreviousData })

export function useTrashContacts() {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: api.trashContacts, onSuccess: () => queryClient.invalidateQueries() })
}

export function useRestoreContacts() {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: api.restoreContacts, onSuccess: () => queryClient.invalidateQueries() })
}

export function usePurgeContacts() {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: api.purgeContacts, onSuccess: () => queryClient.invalidateQueries() })
}
