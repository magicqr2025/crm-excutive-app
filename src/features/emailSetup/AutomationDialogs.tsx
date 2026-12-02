import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Send } from 'lucide-react'
import {
  deleteEmailAutomation,
  EMAIL_AUTOMATIONS_KEY,
  fetchEmailAutomations,
  setEmailAutomationActive,
  testEmailAutomation,
  type EmailAutomation,
  type EmailEvent,
} from '@/api/emailSetupApi'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { describeRecipients, isEmail, reachesCustomer } from './automationUi'

/** The automation as it is right now, read again when a box opens, so nothing acts on an old list. */
function useFreshAutomation(id: string) {
  const query = useQuery({
    queryKey: ['email-automation-fresh', id],
    queryFn: fetchEmailAutomations,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
    retry: false,
  })
  const ready = query.isFetchedAfterMount && !query.isError && query.data !== undefined
  return { query, ready, automation: ready ? (query.data!.find((a) => a.id === id) ?? null) : null }
}

function Checking({ query }: { query: { isError: boolean; error: unknown } }) {
  return query.isError ? (
    <p role="alert" className="text-[var(--error)]">
      Couldn't check it, so nothing was changed: {errorText(query.error)}
    </p>
  ) : (
    <PageLoader />
  )
}

/** Switching on starts real emails with no Send button, so it says who gets them and needs a tick. */
export function TurnOnDialog({ target, event, staffNameOf, onClose }: { target: EmailAutomation; event: EmailEvent | undefined; staffNameOf: (id: string) => string; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const fresh = useFreshAutomation(target.id)
  const [understood, setUnderstood] = useState(false)
  const [busy, setBusy] = useState(false)
  const current = fresh.automation
  const blocked = fresh.ready && !current ? 'This automation no longer exists.' : fresh.ready && current?.is_active ? 'This automation is already on.' : null

  async function run() {
    if (!current || blocked) return
    if (!understood) return toast.show({ title: 'Tick the box to confirm', tone: 'error' })
    setBusy(true)
    try {
      await setEmailAutomationActive(current.id, true)
      await queryClient.invalidateQueries({ queryKey: EMAIL_AUTOMATIONS_KEY })
      toast.show({ title: 'Switched on', tone: 'success' })
      onClose()
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      void queryClient.invalidateQueries({ queryKey: EMAIL_AUTOMATIONS_KEY })
      setBusy(false)
    }
  }

  return (
    <ConfirmDialog title={`Switch on “${event?.label ?? 'this automation'}”?`} confirmLabel="Switch on" busy={busy} onConfirm={() => void run()} onClose={onClose}>
      {!fresh.ready ? (
        <Checking query={fresh.query} />
      ) : blocked ? (
        <p role="alert" className="text-[var(--error)]">
          {blocked}
        </p>
      ) : (
        <div className="space-y-3">
          <dl className="grid grid-cols-[64px_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px]">
            <dt className="text-[var(--text-muted)]">When</dt>
            <dd className="text-[var(--text-h)]">{event?.label ?? current!.event_key}</dd>
            <dt className="text-[var(--text-muted)]">Sends</dt>
            <dd className="break-words text-[var(--text-h)]">{current!.template_name || current!.template_key}</dd>
            <dt className="text-[var(--text-muted)]">To</dt>
            <dd className="break-words text-[var(--text-h)]">{describeRecipients(event, current!.recipients, staffNameOf)}</dd>
          </dl>
          <p>
            From now on this email goes out <span className="font-semibold">by itself every time it happens</span>, with no Send button.
          </p>
          {reachesCustomer(current!.recipients) && <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 font-medium text-[var(--text-h)]">Real customers will get this email.</p>}
          <p className="text-[12.5px] text-[var(--text-muted)]">Send yourself a test first to check how it looks. You can switch it off again at any time, but emails already sent can't be taken back.</p>
          <label className="flex items-start gap-2.5 text-[13px] text-[var(--text-h)]">
            <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]" />
            <span>I understand this emails people automatically.</span>
          </label>
        </div>
      )}
    </ConfirmDialog>
  )
}

/** Removes the automation for good. */
export function RemoveAutomationDialog({ target, event, onClose }: { target: EmailAutomation; event: EmailEvent | undefined; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)

  async function run() {
    setBusy(true)
    try {
      await deleteEmailAutomation(target.id)
      await queryClient.invalidateQueries({ queryKey: EMAIL_AUTOMATIONS_KEY })
      toast.show({ title: 'Automation removed', tone: 'success' })
      onClose()
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      void queryClient.invalidateQueries({ queryKey: EMAIL_AUTOMATIONS_KEY })
      setBusy(false)
    }
  }

  return (
    <ConfirmDialog title={`Remove this “${event?.label ?? 'automation'}” email?`} confirmLabel="Remove" busy={busy} onConfirm={() => void run()} onClose={onClose}>
      <p>
        {target.is_active ? 'It is switched on, so the email stops going out. ' : ''}It is taken off for good, with its recipients and field choices. The template stays in ZeptoMail.
      </p>
    </ConfirmDialog>
  )
}

/** Sends one real email with the event's example values. Stays open if it fails, so the address can be corrected. */
export function TestAutomationDialog({ target, templateName, email, onEmail, onClose }: { target: string; templateName: string; email: string; onEmail: (value: string) => void; onClose: () => void }) {
  const toast = useToast()
  const [sending, setSending] = useState(false)
  const to = email.trim()
  const valid = isEmail(to)

  async function send() {
    if (!valid || sending) return
    setSending(true)
    try {
      await testEmailAutomation(target, to)
      toast.show({ title: `Test email sent to ${to}`, tone: 'success' })
      onClose()
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      setSending(false)
    }
  }

  return (
    <Dialog open onClose={() => !sending && onClose()} variant="sheet" className="sm:max-w-sm">
      <Dialog.Header>
        <Dialog.Title>Send a test email</Dialog.Title>
        <Dialog.CloseButton onClose={() => !sending && onClose()} />
      </Dialog.Header>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <Dialog.Body className="space-y-3">
          <p className="text-[13px] text-[var(--text-muted)]">Sends one real email with example values, to this address only. Nobody else gets it.</p>
          <Field label="Send the test to" hint={`Template: ${templateName}`}>
            <Input type="email" inputMode="email" autoCapitalize="off" value={email} onChange={(e) => onEmail(e.target.value)} placeholder="you@example.com" className="h-11" />
          </Field>
        </Dialog.Body>
        <Dialog.Footer>
          <Button type="button" variant="secondary" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button type="submit" disabled={!valid || sending}>
            <Send size={14} /> {sending ? 'Sending…' : 'Send test'}
          </Button>
        </Dialog.Footer>
      </form>
    </Dialog>
  )
}
