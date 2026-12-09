import { useClaimLead } from '@/api/queries'
import { useToast } from '@/components/ui/useToast'
import { useClaimingStore } from '@/store/useClaimingStore'

// "Assign to me" / Claim: takes an unassigned lead without dialing. Stays pending until the
// lead lists have reloaded, and marks the lead as claiming so it can't be opened half-updated.
export function useAssignToMe() {
  const claimLead = useClaimLead({ waitForRefresh: true })
  const { show } = useToast()

  function assignToMe(leadId: string) {
    if (useClaimingStore.getState().ids.includes(leadId)) return
    useClaimingStore.getState().start(leadId)
    // mutateAsync, not mutate's callbacks: the card can unmount once the lead leaves the
    // Unassigned list, and the claim must still be marked finished then.
    claimLead
      .mutateAsync(leadId)
      .then(() => show({ title: 'Lead assigned to you', tone: 'success' }))
      .catch((err) => show({ title: err instanceof Error ? err.message : 'Could not assign this lead to you', tone: 'error' }))
      .finally(() => useClaimingStore.getState().finish(leadId))
  }

  return { assignToMe, isClaiming: claimLead.isPending }
}
