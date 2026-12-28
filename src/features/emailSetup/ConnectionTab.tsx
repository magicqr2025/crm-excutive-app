import { useState, type InputHTMLAttributes } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { disconnectEmail, EMAIL_CONNECTION_KEY, fetchEmailAutomations, saveEmailConnection, ZEPTOMAIL_REGIONS, type EmailConnection, type ZeptomailRegion } from '@/api/emailSetupApi'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { PasswordInput, Section } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { changeSummary, connectionPayload, connectionProblem, formFromConnection, type ConnectionForm } from './emailSetupUi'

/** A secret that is never shown back. Only what is typed or pasted counts: a value the browser filled in by itself is not sent. */
function useSecret() {
  const [value, setValue] = useState('')
  const [typed, setTyped] = useState(false)
  const [show, setShow] = useState(false)
  const mark = () => setTyped(true)
  return {
    /** What to send; '' when nothing was typed. */
    sent: typed ? value.trim() : '',
    reset: () => {
      setValue('')
      setTyped(false)
    },
    input: { value, onChange: (e: { target: { value: string } }) => setValue(e.target.value), onKeyDown: mark, onPaste: mark, onDrop: mark, onBeforeInput: mark, show, onShowChange: setShow } satisfies InputHTMLAttributes<HTMLInputElement> & { show: boolean; onShowChange: (v: boolean) => void },
  }
}

/** Admin: the sending account. */
export function ConnectionTab({ connection }: { connection: EmailConnection }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const configured = connection.configured
  const [form, setForm] = useState<ConnectionForm>(() => formFromConnection(connection))
  const set = (patch: Partial<ConnectionForm>) => setForm((f) => ({ ...f, ...patch }))
  const sendToken = useSecret()
  const clientSecret = useSecret()
  const authCode = useSecret()
  const [showProblems, setShowProblems] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [busy, setBusy] = useState(false)

  const typed = { sendToken: sendToken.sent, clientSecret: clientSecret.sent, authCode: authCode.sent }
  const problem = connectionProblem(form, typed, connection)
  const lines = configured ? changeSummary(form, typed, connection) : []
  const picker = Boolean(connection.oauth_client_id)

  function review() {
    setShowProblems(true)
    if (problem) return
    if (!configured) return void save()
    if (lines.length === 0) return toast.show({ title: 'Nothing has changed.' })
    setConfirming(true)
  }

  async function save() {
    setBusy(true)
    try {
      await saveEmailConnection(connectionPayload(form, typed))
      sendToken.reset()
      clientSecret.reset()
      authCode.reset()
      setConfirming(false)
      setShowProblems(false)
      await Promise.all(['zeptomail-status', 'email-templates', 'email-mappings'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
      toast.show({ title: 'Email connection saved', tone: 'success' })
    } catch (err) {
      // Saving the same details again is harmless, so trying again is safe.
      toast.show({ title: errorText(err), tone: 'error' })
      setConfirming(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3 [&_input]:!rounded-2xl">
      <Section title="Sending account" hint="Emails to leads go out from this address, through your own ZeptoMail account.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="From email *" hint="Must be on a domain verified in ZeptoMail." error={showProblems && problem?.includes('From email') ? problem : undefined}>
            <Input type="email" inputMode="email" autoCapitalize="off" value={form.fromEmail} onChange={(e) => set({ fromEmail: e.target.value })} placeholder="no-reply@yourdomain.com" className="h-11" />
          </Field>
          <Field label="From name *" error={showProblems && problem?.includes('From name') ? problem : undefined}>
            <Input value={form.fromName} onChange={(e) => set({ fromName: e.target.value })} placeholder="Your company" className="h-11" />
          </Field>
        </div>
        <ChoiceField label="Region" value={form.region} options={ZEPTOMAIL_REGIONS.map((r) => ({ value: r, label: `zeptomail.${r}` }))} onChange={(v) => set({ region: v as ZeptomailRegion })} />
        <Field
          label={configured ? 'Send Mail token' : 'Send Mail token *'}
          hint={configured ? 'Saved. Leave empty to keep it, or type a new one to replace it.' : 'In ZeptoMail: Mail Agent → Setup Info → API → API key.'}
          error={showProblems && problem?.includes('Send Mail token') ? problem : undefined}
        >
          <PasswordInput {...sendToken.input} placeholder={configured ? '••••••••' : 'Zoho-enczapikey …'} />
        </Field>
      </Section>

      <Section title="Template list (optional)" hint="Lets you pick templates from ZeptoMail instead of typing their keys. Leave the Client ID empty to switch it off.">
        <Field label="Mail agent alias">
          <Input value={form.alias} onChange={(e) => set({ alias: e.target.value })} autoComplete="off" className="h-11" />
        </Field>
        <Field label="Client ID">
          <Input value={form.clientId} onChange={(e) => set({ clientId: e.target.value })} autoComplete="off" name="zepto-oauth-client-id" className="h-11" />
        </Field>
        <Field label="Client secret" hint={picker ? 'Saved. Leave empty to keep it.' : undefined}>
          <PasswordInput {...clientSecret.input} placeholder={picker ? '••••••••' : undefined} />
        </Field>
        <Field
          label="Auth code"
          hint={picker ? 'Saved. Leave empty to keep it. Needed again only if you change the Client ID.' : 'The Zoho refresh token for this client (scope ZeptoMail.Templates.READ).'}
          error={showProblems && problem && !problem.includes('From') && !problem.includes('Send Mail') ? problem : undefined}
        >
          <PasswordInput {...authCode.input} placeholder={picker ? '••••••••' : undefined} />
        </Field>
        {picker && !form.clientId.trim() && (
          <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text-h)]">The Client ID is empty, so saving switches the template list off and removes its saved secrets.</p>
        )}
      </Section>

      <div className="space-y-2">
        {showProblems && problem && <p className="text-center text-[12.5px] text-[var(--error)]">{problem}</p>}
        <div className="flex gap-2">
          {configured && (
            <Button variant="outline" className="h-12 flex-1 justify-center rounded-full" onClick={() => setDisconnecting(true)} disabled={busy}>
              Disconnect
            </Button>
          )}
          <Button className="h-12 flex-[2] justify-center rounded-full" onClick={review} disabled={busy}>
            {busy ? 'Saving…' : configured ? 'Review and save' : 'Connect'}
          </Button>
        </div>
      </div>

      {confirming && (
        <ConfirmDialog title="Save these email details?" confirmLabel="Save" busy={busy} onConfirm={() => void save()} onClose={() => setConfirming(false)}>
          <div className="space-y-2">
            <ul className="list-disc space-y-1 pl-5">
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="text-[12.5px] text-[var(--text-muted)]">Everything that sends email uses these from now on: contacts, meeting reminders, automatic emails and bulk campaigns.</p>
          </div>
        </ConfirmDialog>
      )}
      {disconnecting && <DisconnectDialog connection={connection} onClose={() => setDisconnecting(false)} />}
    </div>
  )
}

/** Removes the saved account. Reads what depends on it again, and needs the From email typed. */
function DisconnectDialog({ connection, onClose }: { connection: EmailConnection; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const automations = useQuery({
    queryKey: ['email-automations-count'],
    queryFn: fetchEmailAutomations,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
    retry: false,
  })
  const ready = automations.isFetchedAfterMount && !automations.isError && automations.data !== undefined
  const active = ready ? automations.data!.filter((a) => a.is_active).length : 0
  const name = connection.from_email ?? ''

  async function run() {
    if (!ready) return
    if (typed.trim().toLowerCase() !== name.toLowerCase()) return toast.show({ title: `Type ${name} to confirm`, tone: 'error' })
    setBusy(true)
    try {
      await disconnectEmail()
      await queryClient.invalidateQueries({ queryKey: EMAIL_CONNECTION_KEY })
      void queryClient.invalidateQueries({ queryKey: ['email-templates'] })
      toast.show({ title: 'Email disconnected', tone: 'success' })
      onClose()
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      void queryClient.invalidateQueries({ queryKey: EMAIL_CONNECTION_KEY })
      setBusy(false)
    }
  }

  return (
    <ConfirmDialog title="Disconnect email?" confirmLabel="Disconnect" busy={busy} onConfirm={() => void run()} onClose={onClose}>
      {!ready ? (
        automations.isError ? (
          <p role="alert" className="text-[var(--error)]">
            Couldn't check what depends on it, so nothing was changed: {errorText(automations.error)}
          </p>
        ) : (
          <PageLoader />
        )
      ) : (
        <div className="space-y-3">
          <p>
            <span className="font-semibold">All email sending stops</span> for everyone: contacts, meeting reminders, bulk campaigns and automatic emails.
          </p>
          {active > 0 && (
            <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 font-medium text-[var(--text-h)]">
              {active} automatic email{active === 1 ? ' is' : 's are'} switched on and will stop going out.
            </p>
          )}
          <p>The saved token and secrets are deleted and can't be read back, so to connect again you need them from ZeptoMail. Your templates stay.</p>
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-[var(--text-h)]">Type the From email to confirm: {name}</span>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" className="h-11" />
          </label>
        </div>
      )}
    </ConfirmDialog>
  )
}
