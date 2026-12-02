import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { deleteVoiceConnection, fetchRunningCampaignCount, VOICE_STATUS_KEY } from '@/api/voiceSettingsApi'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { CONFIRM_WORD, typedOk } from './voiceUi'

/**
 * Removes the Sarvam key. A campaign already running at Sarvam is NOT cancelled by this, so people can keep getting
 * calls. That is why it counts the campaigns fresh, and asks for a word to be typed when any are still going.
 */
export function DisconnectVoiceDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const running = useQuery({ queryKey: ['voice-running-campaigns'], queryFn: fetchRunningCampaignCount, refetchOnMount: 'always', refetchOnWindowFocus: false, gcTime: 0, retry: false })
  const ready = running.isFetchedAfterMount && !running.isError && running.data !== undefined
  const count = ready ? running.data! : 0

  async function run() {
    if (!ready) return
    if (count > 0 && !typedOk(typed)) return toast.show({ title: `Type ${CONFIRM_WORD} to confirm`, tone: 'error' })
    setBusy(true)
    try {
      await deleteVoiceConnection()
      await queryClient.invalidateQueries({ queryKey: VOICE_STATUS_KEY })
      toast.show({ title: 'Sarvam disconnected', tone: 'success' })
      onClose()
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      void queryClient.invalidateQueries({ queryKey: VOICE_STATUS_KEY })
      setBusy(false)
    }
  }

  return (
    <ConfirmDialog title="Disconnect Sarvam?" confirmLabel="Disconnect" busy={busy} onConfirm={() => void run()} onClose={onClose}>
      {!ready ? (
        running.isError ? (
          <p role="alert" className="text-[var(--error)]">
            Couldn't check for running campaigns, so nothing was changed: {errorText(running.error)}
          </p>
        ) : (
          <PageLoader />
        )
      ) : (
        <div className="space-y-3">
          <p>
            <span className="font-semibold">Calls stop being placed from this CRM.</span> The API key is removed and can't be read back, so to connect again you need it from Sarvam. Call history, purposes and campaigns stay.
          </p>
          {count > 0 ? (
            <>
              <p role="alert" className="rounded-lg bg-[var(--error-bg)] px-3 py-2 font-medium text-[var(--text-h)]">
                {count} campaign{count === 1 ? ' is' : 's are'} still active, scheduled or paused. Disconnecting does <span className="font-bold">not cancel {count === 1 ? 'it' : 'them'} at Sarvam</span>, so people can still get calls. Cancel {count === 1 ? 'it' : 'them'} first, in the admin web app.
              </p>
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-medium text-[var(--text-h)]">Type {CONFIRM_WORD} to confirm</span>
                <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" className="h-11" />
              </label>
            </>
          ) : (
            <p className="text-[12.5px] text-[var(--text-muted)]">No campaigns are running.</p>
          )}
        </div>
      )}
    </ConfirmDialog>
  )
}
