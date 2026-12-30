import { create } from 'zustand'
import type { ExportQuery } from '@/features/contacts/admin/contactExport'
import { exportContactsCsv, type ExportNames } from '@/features/contacts/admin/contactExport'
import { useAuthStore } from '@/store/useAuthStore'

// The contacts export runs here, not in the pop-up, so it carries on while the person works elsewhere.

interface ContactExportState {
  status: 'idle' | 'running' | 'done' | 'failed'
  done: number
  total: number
  error: string
  start: (params: ExportQuery, names: ExportNames, total: number) => void
  /** Cancels a running export, or closes the finished / failed box. */
  dismiss: () => void
}

// A newer run (or Cancel) makes an older one stop at its next check.
let run = 0

const whoAmI = () => {
  const { user, activeBusinessId } = useAuthStore.getState()
  return `${user?.id}:${activeBusinessId}`
}

const warnBeforeLeaving = (e: BeforeUnloadEvent) => e.preventDefault()

export const useContactExportStore = create<ContactExportState>((set, get) => ({
  status: 'idle',
  done: 0,
  total: 0,
  error: '',

  start: (params, names, total) => {
    if (get().status === 'running') return
    const id = ++run
    const owner = whoAmI()
    // Logging out or switching business ends it: the rest would be someone else's contacts.
    const stopped = () => id !== run || whoAmI() !== owner
    set({ status: 'running', done: 0, total, error: '' })
    window.addEventListener('beforeunload', warnBeforeLeaving)

    exportContactsCsv(params, names, (done, all) => !stopped() && set({ done, total: all }), stopped)
      .then((count) => {
        if (id !== run) return
        set(count === null ? { status: 'idle' } : { status: 'done', done: count, total: count })
      })
      .catch((error: unknown) => {
        if (id !== run) return
        set(stopped() ? { status: 'idle' } : { status: 'failed', error: error instanceof Error ? error.message : 'Failed to export contacts' })
      })
      .finally(() => {
        if (id === run) window.removeEventListener('beforeunload', warnBeforeLeaving)
      })
  },

  dismiss: () => {
    run++
    window.removeEventListener('beforeunload', warnBeforeLeaving)
    set({ status: 'idle' })
  },
}))

// Leaving the account or the business stops the export at once, not only when its next batch arrives.
let session = whoAmI()
useAuthStore.subscribe(() => {
  const now = whoAmI()
  if (now === session) return
  session = now
  if (useContactExportStore.getState().status !== 'idle') useContactExportStore.getState().dismiss()
})
