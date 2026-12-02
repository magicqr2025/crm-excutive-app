import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Capacitor } from '@capacitor/core'
import { Calendar, CheckCircle2 } from 'lucide-react'
import { fetchCalendarStatus, type CalendarStatus } from '@/api/availabilityApi'
import { disconnectGoogleCalendar, fetchCalendarAuthUrl, fetchGoogleConfigured } from '@/api/googleApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'

/** What the page at the end of Google's sign-in sends back to the window that opened it. */
const RELAY_DONE = 'GOOGLE_RELAY_DONE'
const POLL_MS = 2500
const GIVE_UP_MS = 3 * 60_000

const healthy = (s: CalendarStatus | undefined) => Boolean(s?.connected && !s.needs_reconnect)

/** Admin: connect or disconnect the Google Calendar that bookings are added to. */
export function GoogleCalendarCard() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  // Same key as the Scheduling pages, so they update at once.
  const statusKey = ['google-calendar-status', businessId]
  const status = useQuery({ queryKey: statusKey, queryFn: fetchCalendarStatus })
  const configured = useQuery({ queryKey: ['google-configured', businessId], queryFn: fetchGoogleConfigured, retry: false })
  const [waiting, setWaiting] = useState(false)
  const [starting, setStarting] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [busy, setBusy] = useState(false)
  const popup = useRef<Window | null>(null)
  // Google refuses to sign in inside an app's built-in browser, so the Android app can't do this step.
  const native = Capacitor.isNativePlatform()

  // While Google's window is open, the server is asked every few seconds whether the connection is made. This does
  // not depend on the window being able to tell this page, which Google's pages can prevent.
  useEffect(() => {
    if (!waiting) return
    const startedAt = Date.now()
    let stopped = false
    const check = async () => {
      try {
        const now = await fetchCalendarStatus()
        if (stopped) return
        queryClient.setQueryData(statusKey, now)
        if (healthy(now)) {
          stopped = true
          setWaiting(false)
          popup.current?.close()
          toast.show({ title: `Google Calendar connected${now.google_email ? ` as ${now.google_email}` : ''}`, tone: 'success' })
        }
      } catch {
        // A missed check is not a failure: the next one tries again.
      }
      if (!stopped && Date.now() - startedAt > GIVE_UP_MS) {
        stopped = true
        setWaiting(false)
        toast.show({ title: "Google didn't finish connecting. Press Connect to try again.", tone: 'error' })
      }
    }
    const onMessage = (e: MessageEvent) => {
      if ((e.data as { type?: unknown } | null)?.type === RELAY_DONE) void check()
    }
    window.addEventListener('message', onMessage)
    const timer = window.setInterval(() => void check(), POLL_MS)
    return () => {
      stopped = true
      window.clearInterval(timer)
      window.removeEventListener('message', onMessage)
    }
    // statusKey is rebuilt on every render from the same business; the check only needs the first one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting])

  async function connect() {
    // Opened first, inside the tap itself, or the browser blocks it as a pop-up.
    const win = window.open('', 'google-relay', 'popup=yes,width=600,height=750')
    if (!win) return toast.show({ title: 'Allow pop-ups for this site, then try again.', tone: 'error' })
    popup.current = win
    setStarting(true)
    try {
      win.location.href = await fetchCalendarAuthUrl(window.location.origin)
      setWaiting(true)
    } catch (err) {
      win.close()
      toast.show({ title: errorText(err), tone: 'error' })
    } finally {
      setStarting(false)
    }
  }

  async function disconnect() {
    setBusy(true)
    try {
      await disconnectGoogleCalendar()
      await queryClient.invalidateQueries({ queryKey: ['google-calendar-status'] })
      toast.show({ title: 'Google Calendar disconnected', tone: 'success' })
      setDisconnecting(false)
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      void queryClient.invalidateQueries({ queryKey: ['google-calendar-status'] })
    } finally {
      setBusy(false)
    }
  }

  const s = status.data
  const setUp = configured.data !== false
  return (
    <section className="rounded-2xl bg-[var(--surface)] p-4 ring-1 ring-[var(--border)]">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-bg)] text-[var(--accent-strong)]">
          <Calendar size={20} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold text-[var(--text-h)]">Google Calendar</h2>
            {status.isLoading ? (
              <Badge tone="neutral">Checking…</Badge>
            ) : s?.connected && s.needs_reconnect ? (
              <Badge tone="warning">Needs reconnecting</Badge>
            ) : s?.connected ? (
              <Badge tone="success">
                <CheckCircle2 size={11} aria-hidden /> Connected
              </Badge>
            ) : (
              <Badge tone="neutral">Not connected</Badge>
            )}
          </div>
          <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">Adds each booking to a calendar with a Google Meet link. Without it, bookings send an email invite with a calendar file instead.</p>
          {s?.connected && s.google_email && <p className="mt-1 break-all text-[12.5px] text-[var(--text-h)]">Signed in as {s.google_email}</p>}
        </div>
      </div>

      {status.isError && !s && (
        <p role="alert" className="mt-3 text-[12.5px] text-[var(--error)]">
          {errorText(status.error)}
        </p>
      )}
      {!setUp && <p className="mt-3 rounded-lg bg-[var(--surface-hover)] px-3 py-2 text-[12.5px] text-[var(--text-muted)]">Google isn't set up on the server yet, so it can't be connected. Ask the platform owner.</p>}
      {native && <p className="mt-3 rounded-lg bg-[var(--surface-hover)] px-3 py-2 text-[12.5px] text-[var(--text-muted)]">Google doesn't allow signing in inside this app. Open this page in a web browser to connect or reconnect.</p>}
      {waiting && (
        <p role="status" className="mt-3 rounded-lg bg-[var(--accent-bg)] px-3 py-2 text-[12.5px] text-[var(--text-h)]">
          Waiting for Google. Finish signing in in the other window, and this page updates by itself.
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {waiting ? (
          <Button variant="secondary" size="sm" onClick={() => setWaiting(false)}>
            Stop waiting
          </Button>
        ) : (
          (!s?.connected || s.needs_reconnect) && (
            <Button size="sm" onClick={() => void connect()} disabled={!setUp || native || starting || status.isLoading}>
              {starting ? 'Opening…' : s?.connected ? 'Reconnect' : 'Connect'}
            </Button>
          )
        )}
        {s?.connected && !waiting && (
          <Button variant="outline" size="sm" onClick={() => setDisconnecting(true)}>
            Disconnect
          </Button>
        )}
      </div>

      {disconnecting && (
        <ConfirmDialog title="Disconnect Google Calendar?" confirmLabel="Disconnect" busy={busy} onConfirm={() => void disconnect()} onClose={() => setDisconnecting(false)}>
          <div className="space-y-2">
            <p>
              <span className="font-semibold">New bookings stop getting a calendar entry and a Google Meet link.</span> Booking links set to Google Meet will have no meeting link until you connect again.
            </p>
            <p className="text-[12.5px] text-[var(--text-muted)]">Meetings already booked keep what they have. You can connect again at any time.</p>
          </div>
        </ConfirmDialog>
      )}
    </section>
  )
}
