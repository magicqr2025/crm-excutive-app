import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Timer, Unlink } from 'lucide-react'
import { botLabel, fetchBots, type Bot } from '@/api/botsApi'
import { disconnectNumber, fetchDisconnectImpact } from '@/api/whatsappConnectionApi'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { errorText } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'
import { clock, CONFIRM_WORD, COUNTDOWN_MS, impactRows, tick, typedOk } from './connectionUi'

type Phase = 'idle' | 'review' | 'counting' | 'running'

/**
 * Taking the number away is slow on purpose. It lists what stops, needs a word typed, then runs a 2-minute countdown
 * on this screen that can be stopped. Leaving the screen, switching apps, or coming back after the time has passed
 * cancels it: it only ever runs while someone is looking at it.
 */
export function DisconnectFlow({ bot }: { bot: Bot }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const [phase, setPhase] = useState<Phase>('idle')
  const [typed, setTyped] = useState('')
  const [deadline, setDeadline] = useState<number | null>(null)
  const [remainingMs, setRemainingMs] = useState(COUNTDOWN_MS)
  const fired = useRef(false)
  const label = botLabel(bot)

  const impact = useQuery({ queryKey: ['whatsapp-disconnect-impact', bot.id], queryFn: () => fetchDisconnectImpact(bot.id), enabled: phase === 'review', gcTime: 0, retry: false, refetchOnWindowFocus: false, refetchOnMount: 'always' })
  const impactReady = impact.isFetchedAfterMount && !impact.isError && impact.data !== undefined

  function cancel(message: string) {
    setDeadline(null)
    setPhase('idle')
    toast.show({ title: message, tone: 'success' })
  }

  // The time is read from a fixed deadline, so a slowed-down tab can't stretch it, and a late wake-up can't fire it.
  useEffect(() => {
    if (phase !== 'counting' || deadline === null) return
    const timer = window.setInterval(() => {
      const t = tick(deadline, Date.now())
      if (t.kind === 'counting') setRemainingMs(t.remainingMs)
      else if (t.kind === 'fire') {
        setRemainingMs(0)
        setPhase('running')
      } else cancel('You were away, so the disconnect was cancelled. WhatsApp is still connected.')
    }, 250)
    // Switching to another app hides this screen: that cancels it too.
    const onHidden = () => document.visibilityState === 'hidden' && cancel('You left this screen, so the disconnect was cancelled. WhatsApp is still connected.')
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onHidden)
    }
    // cancel only sets state and shows a message.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, deadline])

  useEffect(() => {
    if (phase !== 'running' || fired.current) return
    fired.current = true
    void (async () => {
      try {
        await disconnectNumber(bot.id)
        toast.show({ title: 'WhatsApp number disconnected', tone: 'success' })
      } catch (err) {
        // No clear answer: look before saying anything.
        const list = await fetchBots().catch(() => null)
        if (list && !list.some((b) => b.meta)) toast.show({ title: 'WhatsApp number disconnected', tone: 'success' })
        else toast.show({ title: `Not disconnected: ${errorText(err)}`, tone: 'error' })
      } finally {
        await queryClient.invalidateQueries({ queryKey: ['bots', businessId] })
        setPhase('idle')
      }
    })()
    // fired keeps this to one call per countdown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  function open() {
    setTyped('')
    setPhase('review')
  }

  function approve() {
    if (!impactReady || !typedOk(typed)) return toast.show({ title: `Type ${CONFIRM_WORD} to confirm`, tone: 'error' })
    fired.current = false
    setRemainingMs(COUNTDOWN_MS)
    setDeadline(Date.now() + COUNTDOWN_MS)
    setPhase('counting')
  }

  const busy = phase === 'counting' || phase === 'running'
  return (
    <>
      <Button variant="outline" size="sm" onClick={open} disabled={busy}>
        <Unlink size={14} /> Disconnect
      </Button>

      {phase === 'review' && (
        <Dialog open onClose={() => setPhase('idle')} variant="sheet" className="sm:max-w-lg">
          <Dialog.Header>
            <Dialog.Title>Disconnect WhatsApp?</Dialog.Title>
            <Dialog.CloseButton onClose={() => setPhase('idle')} />
          </Dialog.Header>
          <Dialog.Body className="space-y-3 text-[13px] text-[var(--text)]">
            <p role="alert" className="flex items-start gap-2 rounded-lg bg-[var(--error-bg)] px-3 py-2.5 text-[var(--text-h)]">
              <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--error)]" />
              <span>
                You are about to disconnect <span className="font-semibold">{label}</span>. WhatsApp stops working for <span className="font-semibold">everyone</span> in this business until a number is connected again, and connecting again means signing in with Meta and verifying the number.
              </span>
            </p>
            <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[var(--error)]">What stops</p>
            {!impactReady ? (
              impact.isError ? (
                <p role="alert" className="text-[var(--error)]">
                  Couldn't load what this affects, so nothing can be disconnected: {errorText(impact.error)}
                </p>
              ) : (
                <PageLoader />
              )
            ) : (
              <>
                <ul className="space-y-1.5">
                  {impactRows(impact.data!).map((row) => (
                    <li key={row.title} className={`rounded-lg px-3 py-2 ring-1 ${row.bad ? 'bg-[var(--error-bg)] ring-[var(--error-border)]' : 'ring-[var(--border)]'}`}>
                      <p className={`text-[12.5px] font-semibold ${row.bad ? 'text-[var(--error)]' : 'text-[var(--text-h)]'}`}>{row.title}</p>
                      <p className="text-[12px]">{row.detail}</p>
                    </li>
                  ))}
                </ul>
                <p className="text-[12px] text-[var(--text-muted)]">Chat history isn't deleted. Connecting the same number again later links it back, but anything sent to it in the meantime is missed.</p>
                <label className="block">
                  <span className="mb-1 block text-[12.5px] font-medium text-[var(--text-h)]">Type {CONFIRM_WORD} to confirm</span>
                  <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" className="h-11" />
                </label>
                <p className="text-[12px] text-[var(--text-muted)]">After you approve, a 2-minute countdown starts on this screen. Stay here: leaving it cancels the disconnect.</p>
              </>
            )}
          </Dialog.Body>
          <Dialog.Footer>
            <Button variant="secondary" onClick={() => setPhase('idle')}>
              Cancel
            </Button>
            <Button variant="danger" onClick={approve} disabled={!impactReady || !typedOk(typed)}>
              Approve disconnect
            </Button>
          </Dialog.Footer>
        </Dialog>
      )}

      {busy &&
        createPortal(
          <div role="alert" className="fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[60] mx-auto flex max-w-xl flex-col gap-3 rounded-2xl bg-[var(--surface)] p-4 shadow-2xl ring-2 ring-[var(--error)]">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--error-bg)] text-[var(--error)]">
                <Timer size={18} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="break-words text-[13.5px] font-semibold text-[var(--text-h)]">{phase === 'running' ? 'Disconnecting…' : `Disconnecting ${label} in ${clock(remainingMs)}`}</p>
                <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">Stay on this screen. Leaving it, or switching apps, cancels the disconnect.</p>
              </div>
              <span className="text-[20px] font-semibold tabular-nums text-[var(--error)]">{clock(remainingMs)}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-hover)]">
              <div className="h-full rounded-full bg-[var(--error)] transition-[width] duration-300 ease-linear" style={{ width: `${Math.min(100, Math.max(0, (1 - remainingMs / COUNTDOWN_MS) * 100))}%` }} />
            </div>
            <Button variant="secondary" className="h-12 justify-center" onClick={() => cancel('Disconnect cancelled. WhatsApp is still connected.')} disabled={phase === 'running'}>
              Stop: keep it connected
            </Button>
          </div>,
          document.body,
        )}
    </>
  )
}
