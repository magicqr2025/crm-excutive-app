import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Capacitor } from '@capacitor/core'
import { CheckCircle2, ShieldCheck } from 'lucide-react'
import { botLabel, fetchBots, type Bot } from '@/api/botsApi'
import { createConnectLink } from '@/api/whatsappConnectionApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'
import { errorText } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'
import { CheckConnectionDialog } from './CheckConnectionDialog'
import { DisconnectFlow } from './DisconnectFlow'

/** What the sign-in page sends back to the window that opened it. */
const RELAY_DONE = 'WA_RELAY_DONE'
const POLL_MS = 2500
/** The one-time link lasts 10 minutes. */
const GIVE_UP_MS = 6 * 60_000

/** Admin: the connected WhatsApp number. Connect it, check it with Meta, or take it away. */
export function ConnectionCard({ onConnected }: { onConnected?: (bot: Bot) => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  // Same key as the Broadcasts and Sequences pages, so they update at once.
  const botsKey = ['bots', businessId]
  const bots = useQuery({ queryKey: botsKey, queryFn: fetchBots })
  const [waiting, setWaiting] = useState(false)
  const [starting, setStarting] = useState(false)
  const [checking, setChecking] = useState(false)
  const popup = useRef<Window | null>(null)
  const relayOrigin = useRef<string | null>(null)
  // Meta's sign-in doesn't work inside an app's built-in browser.
  const native = Capacitor.isNativePlatform()
  const bot = bots.data?.find((b) => b.meta) ?? null

  // While the sign-in window is open, the server is asked every few seconds whether a number is connected now. This
  // does not depend on that window being able to tell this page.
  useEffect(() => {
    if (!waiting) return
    const startedAt = Date.now()
    let stopped = false
    const check = async () => {
      try {
        const list = await fetchBots()
        if (stopped) return
        queryClient.setQueryData(botsKey, list)
        const connected = list.find((b) => b.meta)
        if (connected) {
          stopped = true
          setWaiting(false)
          popup.current?.close()
          toast.show({ title: `WhatsApp connected: ${botLabel(connected)}`, tone: 'success' })
          onConnected?.(connected)
        }
      } catch {
        // A missed check is not a failure: the next one tries again.
      }
      if (!stopped && Date.now() - startedAt > GIVE_UP_MS) {
        stopped = true
        setWaiting(false)
        toast.show({ title: "The connection didn't finish. Press Connect to try again.", tone: 'error' })
      }
    }
    const onMessage = (e: MessageEvent) => {
      if (e.origin === relayOrigin.current && (e.data as { type?: unknown } | null)?.type === RELAY_DONE) void check()
    }
    window.addEventListener('message', onMessage)
    const timer = window.setInterval(() => void check(), POLL_MS)
    return () => {
      stopped = true
      window.clearInterval(timer)
      window.removeEventListener('message', onMessage)
    }
    // botsKey is rebuilt on every render from the same business; the check only needs the first one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting])

  async function connect() {
    // Opened first, inside the tap itself, or the browser blocks it as a pop-up.
    const win = window.open('', 'wa-relay', 'popup=yes,width=720,height=820')
    if (!win) return toast.show({ title: 'Allow pop-ups for this site, then try again.', tone: 'error' })
    popup.current = win
    setStarting(true)
    try {
      const link = await createConnectLink()
      relayOrigin.current = link.origin
      win.location.href = `${link.url}&o=${encodeURIComponent(window.location.origin)}`
      setWaiting(true)
    } catch (err) {
      win.close()
      toast.show({ title: errorText(err), tone: 'error' })
    } finally {
      setStarting(false)
    }
  }

  return (
    <section className="rounded-3xl bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)]">
      <div className="flex flex-col items-center text-center">
        <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[#25D366]/15">
          <WhatsAppIcon size={32} />
          {bot && (
            <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--surface)]">
              <CheckCircle2 size={20} className="text-[var(--success)]" aria-hidden />
            </span>
          )}
        </span>
        <h2 className="mt-2 break-words text-[17px] font-semibold text-[var(--text-h)]">{bot ? bot.meta?.verifiedName || bot.name : 'WhatsApp number'}</h2>
        {bot && <p className="text-[14px] tabular-nums text-[var(--text)]">{bot.meta?.displayPhoneNumber || bot.number}</p>}
        <div className="mt-2 flex flex-wrap justify-center gap-1.5">
          {bots.isLoading ? <Badge tone="neutral">Checking…</Badge> : bot ? <Badge tone="success">Connected</Badge> : <Badge tone="neutral">Not connected</Badge>}
          {bot && <Badge tone={bot.meta?.subscribedToWebhooks ? 'success' : 'neutral'}>{bot.meta?.subscribedToWebhooks ? 'Receiving messages' : 'Not receiving messages yet'}</Badge>}
        </div>
        <p className="mt-2 text-[12px] text-[var(--text-muted)]">The official WhatsApp Business number your team and your campaigns message customers from. One number per business.</p>
      </div>

      {bots.isLoading ? (
        <PageLoader />
      ) : bots.isError && !bots.data ? (
        <div className="mt-3 space-y-2">
          <p role="alert" className="text-[12.5px] text-[var(--error)]">
            {errorText(bots.error)}
          </p>
          <Button size="sm" variant="secondary" onClick={() => void bots.refetch()}>
            Try again
          </Button>
        </div>
      ) : bot ? (
        <div className="mt-3 grid grid-cols-2 gap-2 [&>button]:h-11 [&>button]:justify-center [&>button]:rounded-full">
          <Button size="sm" variant="secondary" onClick={() => setChecking(true)}>
            <ShieldCheck size={15} /> Check with Meta
          </Button>
          <DisconnectFlow bot={bot} />
        </div>
      ) : (
        <>
          {native && <p className="mt-3 rounded-lg bg-[var(--surface-hover)] px-3 py-2 text-[12.5px] text-[var(--text-muted)]">Meta doesn't allow signing in inside this app. Open this page in a web browser to connect.</p>}
          {waiting && (
            <p role="status" className="mt-3 rounded-lg bg-[var(--accent-bg)] px-3 py-2 text-[12.5px] text-[var(--text-h)]">
              Waiting for Meta. Finish in the other window, and this page updates by itself.
            </p>
          )}
          <p className="mt-3 rounded-2xl bg-[var(--surface-hover)] px-3 py-2.5 text-center text-[12.5px] text-[var(--text)]">You sign in with Facebook and choose or verify the number. Use the number you want customers to message.</p>
          <div className="mt-3 [&>button]:h-12 [&>button]:w-full [&>button]:justify-center [&>button]:rounded-full">
            {waiting ? (
              <Button variant="secondary" size="sm" onClick={() => setWaiting(false)}>
                Stop waiting
              </Button>
            ) : (
              <Button size="sm" onClick={() => void connect()} disabled={native || starting}>
                <WhatsAppIcon size={14} /> {starting ? 'Opening…' : 'Connect WhatsApp'}
              </Button>
            )}
          </div>
        </>
      )}

      {checking && bot && <CheckConnectionDialog bot={bot} onClose={() => setChecking(false)} />}
    </section>
  )
}
