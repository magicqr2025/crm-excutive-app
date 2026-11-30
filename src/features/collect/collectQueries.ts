import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from '@/api/collectApi'
import { usePagedList } from '@/lib/usePagedList'
import { useAuthStore } from '@/store/useAuthStore'

// Keys carry the business id so one business never sees another's cached setup or links.
const useKey = () => ['collect', useAuthStore((s) => s.activeBusinessId)] as const

export function usePaymentSetup() {
  const key = useKey()
  return useQuery({ queryKey: [...key, 'setup'], queryFn: api.fetchPaymentSetup })
}

/** Read again when the screen using it opens, for the payment QR. */
export function usePaymentSetupFresh() {
  const key = useKey()
  return useQuery({ queryKey: [...key, 'setup'], queryFn: api.fetchPaymentSetup, refetchOnMount: 'always' })
}

/** For the setup form: read afresh when opened, and not refreshed under the admin while they type. */
export function usePaymentSetupForEdit() {
  const key = useKey()
  return useQuery({ queryKey: [...key, 'setup'], queryFn: api.fetchPaymentSetup, refetchOnMount: 'always', refetchOnWindowFocus: false })
}

export function useSavePaymentSetup() {
  const key = useKey()
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: api.savePaymentSetup, onSuccess: (saved) => queryClient.setQueryData([...key, 'setup'], saved) })
}

export function usePaymentLinksPage(status?: api.PaymentLinkStatus) {
  const key = useKey()
  return usePagedList({
    queryKey: [...key, 'links', status ?? 'all'],
    fetchPage: (page) => api.fetchPaymentLinksPage({ page, status }),
    // A customer may send their payment while the page is open.
    refetchInterval: 30_000,
  })
}

function useRefreshCollect() {
  const queryClient = useQueryClient()
  return (extra: string[] = []) => {
    for (const key of ['collect', ...extra]) void queryClient.invalidateQueries({ queryKey: [key] })
  }
}

export function useCreatePaymentLink() {
  const refresh = useRefreshCollect()
  return useMutation({ mutationFn: api.createPaymentLink, onSuccess: () => refresh() })
}

export function useTogglePaymentLink() {
  const refresh = useRefreshCollect()
  return useMutation({ mutationFn: ({ id, disabled }: { id: string; disabled: boolean }) => api.setPaymentLinkDisabled(id, disabled), onSuccess: () => refresh() })
}

export function useReviewPaymentLink() {
  const refresh = useRefreshCollect()
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; decision: 'approve' | 'reject'; contact_id?: string; note?: string }) => api.reviewPaymentLink(id, input),
    // Approving creates a real payment. Someone else may have reviewed it first, so a refusal refreshes too.
    onSettled: () => refresh(['payments', 'lead-activity', 'staff-targets', 'team-report', 'my-target', 'my-performance', 'pipeline-report-payments']),
  })
}
