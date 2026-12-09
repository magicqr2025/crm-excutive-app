import { create } from 'zustand'

// Lead ids whose Claim is still running. A lead can't be opened until its claim has
// finished and the lists have reloaded, otherwise the lead page would still show it
// as unassigned.
interface ClaimingState {
  ids: string[]
  start: (id: string) => void
  finish: (id: string) => void
}

export const useClaimingStore = create<ClaimingState>((set) => ({
  ids: [],
  start: (id) => set((s) => (s.ids.includes(id) ? s : { ids: [...s.ids, id] })),
  finish: (id) => set((s) => ({ ids: s.ids.filter((x) => x !== id) })),
}))
