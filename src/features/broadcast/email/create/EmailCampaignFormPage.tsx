import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useEmailTemplates, useZeptomailStatus } from '@/api/queries'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Field, Textarea } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { chipClass } from '@/features/reports/reportStyles'
import { SaveBar, Section } from '@/features/team/teamParts'
import { errorText, SELECT_CLASSES } from '@/features/team/teamUtils'
import { ContactPicker } from './ContactPicker'
import { BATCH_SIZE, batchesOf, recipientsOf, type PickedLead, type RecipientMode } from './emailDraft'
import { SendEmailsDialog, type PendingEmail } from './SendEmailsDialog'
import { UnconfirmedSendWarning } from './UnconfirmedSendWarning'

const BACK = '/admin/broadcasts?channel=email'

/** Admin: send one email template to many contacts, or to typed addresses. */
export function EmailCampaignFormPage() {
  const navigate = useNavigate()
  const { show } = useToast()
  const status = useZeptomailStatus()
  const templates = useEmailTemplates()
  const active = (templates.data ?? []).filter((t) => t.is_active !== false)

  const [templateId, setTemplateId] = useState('')
  const [chosenMode, setMode] = useState<RecipientMode>('contacts')
  const [selected, setSelected] = useState<Map<string, PickedLead>>(() => new Map())
  const [typed, setTyped] = useState('')
  const [pending, setPending] = useState<PendingEmail | null>(null)
  const [leaving, setLeaving] = useState(false)

  const canType = status.data?.can_send_custom_emails ?? false
  const mode: RecipientMode = canType ? chosenMode : 'contacts'
  const recipients = recipientsOf(mode, selected.values(), typed)
  const total = recipients.items.length
  const batchCount = batchesOf(recipients.items).length
  const template = active.find((t) => t.id === templateId)
  const dirty = Boolean(templateId) || selected.size > 0 || typed.trim() !== ''

  const failed = [status, templates].find((q) => q.isError && !q.data)
  const ready = status.data && templates.data
  const unavailable = failed
    ? errorText(failed.error)
    : ready && !status.data!.configured
      ? "Email sending isn't set up yet. Connect ZeptoMail in the admin web app: Control Panel → Integrations."
      : ready && active.length === 0
        ? 'No email template is switched on. Add or switch one on in the admin web app: Control Panel → Integrations → ZeptoMail → Templates.'
        : null

  const header = (
    <PageHeader
      title="New email campaign"
      subtitle="Email many people at once."
      action={
        <Button size="sm" variant="secondary" onClick={() => (dirty ? setLeaving(true) : navigate(BACK))}>
          <ArrowLeft size={14} /> Back
        </Button>
      }
    />
  )

  if (!ready || unavailable) {
    return (
      <div className="flex h-full flex-col">
        {header}
        {unavailable ? (
          <p role={failed ? 'alert' : undefined} className={`px-4 py-10 text-center text-[13px] ${failed ? 'text-[var(--error)]' : 'text-[var(--text-muted)]'}`}>
            {unavailable}
          </p>
        ) : (
          <PageLoader />
        )}
      </div>
    )
  }

  function review() {
    if (!template) return show({ title: 'Pick an email template', tone: 'error' })
    if (total === 0) return show({ title: mode === 'contacts' ? 'Tick at least one contact with an email' : 'Enter at least one email address', tone: 'error' })
    setPending({ templateId: template.id, recipients })
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {header}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-3 px-4 py-4 md:px-6">
          {/* Not while the popup is open: it says what happened itself. */}
          {!pending && <UnconfirmedSendWarning />}
          <Section title="Template" hint="The email is written in ZeptoMail. Only templates that are switched on are listed.">
            <Field label="Email template *">
              <select value={template?.id ?? ''} onChange={(e) => setTemplateId(e.target.value)} className={`${SELECT_CLASSES} h-11 w-full`}>
                <option value="">Pick a template</option>
                {active.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
          </Section>

          <Section title="Who gets it" hint="Choose contacts or type addresses. Only the one you have open is sent.">
            <div className="flex gap-1.5" role="group" aria-label="Recipients">
              <button type="button" aria-pressed={mode === 'contacts'} onClick={() => setMode('contacts')} className={chipClass(mode === 'contacts')}>
                Contacts
              </button>
              <button type="button" aria-pressed={mode === 'emails'} disabled={!canType} onClick={() => setMode('emails')} className={`${chipClass(mode === 'emails')} disabled:opacity-50`}>
                Typed addresses
              </button>
            </div>
            {!canType && <p className="text-[12px] text-[var(--text-muted)]">Typing addresses needs the “Custom Email Addresses” permission.</p>}
            {/* Kept mounted so switching tabs doesn't lose the search and filters. */}
            <div className={mode === 'contacts' ? '' : 'hidden'}>
              <ContactPicker selected={selected} onChange={setSelected} />
            </div>
            {mode === 'emails' && (
              <Field label="Email addresses *" hint="Separate them with commas, spaces or new lines. Name and phone stay empty in the email for these.">
                <Textarea rows={6} value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="email" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="a@example.com, b@example.com" />
              </Field>
            )}
            {(recipients.invalid.length > 0 || recipients.repeated > 0) && (
              <div className="space-y-1 rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
                {recipients.invalid.length > 0 && (
                  <p className="break-words">
                    {recipients.invalid.length.toLocaleString()} not a usable address, left out: {recipients.invalid.slice(0, 5).join(', ')}
                    {recipients.invalid.length > 5 ? '…' : ''}
                  </p>
                )}
                {recipients.repeated > 0 && <p>{recipients.repeated.toLocaleString()} repeated an address already on the list: each address gets one email.</p>}
              </div>
            )}
          </Section>

          <Section title="When" hint="Emails go out right away. Scheduling for later isn't available yet.">
            <p className="text-[13px] text-[var(--text)]">
              {total === 0
                ? 'Nobody chosen yet.'
                : batchCount > 1
                  ? `${total.toLocaleString()} emails, handed to the server in ${batchCount} batches of up to ${BATCH_SIZE}. Each batch gets its own report.`
                  : `${total.toLocaleString()} email${total === 1 ? '' : 's'}.`}
            </p>
          </Section>
        </div>
      </div>

      <SaveBar note={`${total.toLocaleString()} email${total === 1 ? '' : 's'}. You confirm before anything is sent.`}>
        <Button onClick={review}>Review and send</Button>
      </SaveBar>

      {pending && (
        <SendEmailsDialog
          pending={pending}
          onClose={() => setPending(null)}
          onSent={(ids) => navigate(ids.length === 1 ? `/admin/broadcasts/email/${ids[0]}` : BACK, { replace: true })}
          // The form is left behind, so the same people can't be sent to again by pressing Send.
          onStopped={() => navigate(BACK, { replace: true })}
        />
      )}
      {leaving && (
        <ConfirmDialog title="Discard this email?" confirmLabel="Discard" busy={false} onConfirm={() => navigate(BACK)} onClose={() => setLeaving(false)}>
          <p>The template and the people you chose will be lost. Nothing has been sent.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
