import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AI_CONNECTION_KEY, deleteAiConnection, fetchAiAgentCount, type AiConnection } from '@/api/aiSettingsApi'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'

/** Removes the key. Every AI feature stops, so it says what depends on it, counted fresh. */
export function DisconnectAiDialog({ status, onClose }: { status: AiConnection; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const agents = useQuery({ queryKey: ['ai-agent-count'], queryFn: fetchAiAgentCount, refetchOnMount: 'always', refetchOnWindowFocus: false, gcTime: 0, retry: false })
  const ready = agents.isFetchedAfterMount && !agents.isError && agents.data !== undefined

  async function run() {
    if (!ready) return
    setBusy(true)
    try {
      await deleteAiConnection()
      await queryClient.invalidateQueries({ queryKey: AI_CONNECTION_KEY })
      toast.show({ title: 'AI disconnected', tone: 'success' })
      onClose()
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      void queryClient.invalidateQueries({ queryKey: AI_CONNECTION_KEY })
      setBusy(false)
    }
  }

  return (
    <ConfirmDialog title={`Disconnect ${status.provider_label ?? 'AI'}?`} confirmLabel="Disconnect" busy={busy} onConfirm={() => void run()} onClose={onClose}>
      {!ready ? (
        agents.isError ? (
          <p role="alert" className="text-[var(--error)]">
            Couldn't check what depends on it, so nothing was changed: {errorText(agents.error)}
          </p>
        ) : (
          <PageLoader />
        )
      ) : (
        <div className="space-y-3">
          <p>
            <span className="font-semibold">Every AI feature stops</span> until you connect again: voice call analysis, customer insight and AI agent replies.
          </p>
          {agents.data!.active > 0 && (
            <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 font-medium text-[var(--text-h)]">
              {agents.data!.active} AI agent{agents.data!.active === 1 ? ' is' : 's are'} switched on. Customers in chats handed to {agents.data!.active === 1 ? 'it' : 'them'} will get no more AI replies.
            </p>
          )}
          <p className="text-[12.5px] text-[var(--text-muted)]">Your API key is removed from this CRM and can't be read back, so to connect again you need it from your provider. Nothing else is deleted.</p>
        </div>
      )}
    </ConfirmDialog>
  )
}
