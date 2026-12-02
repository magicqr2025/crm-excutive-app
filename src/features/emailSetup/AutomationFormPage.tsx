import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2, X } from 'lucide-react'
import {
  EMAIL_AUTOMATIONS_KEY,
  EMAIL_CONNECTION_KEY,
  EMAIL_EVENTS_KEY,
  fetchEmailAutomations,
  fetchEmailConnection,
  fetchEmailEvents,
  fetchProviderTemplate,
  fetchProviderTemplates,
  saveEmailAutomation,
  type EmailAutomation,
  type EmailEvent,
} from '@/api/emailSetupApi'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { SaveBar, Section, TeamHeader } from '@/features/team/teamParts'
import { useTeam } from '@/features/team/teamQueries'
import { SELECT_CLASSES, errorText, staffName } from '@/features/team/teamUtils'
import { ApiError } from '@/lib/apiClient'
import { automationChanges, automationProblem, buildFieldMap, buildRecipients, FIXED, guessSource, isEmail, rowsFromMap, type Row } from './automationUi'
import { SampleTemplate } from './SampleTemplate'

const BACK = '/admin/email?tab=automations'

/** Admin: set up, or change, the email sent when an event happens. */
export function AutomationFormPage() {
  const { automationId } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const events = useQuery({ queryKey: EMAIL_EVENTS_KEY, queryFn: fetchEmailEvents, staleTime: 10 * 60_000 })
  const connection = useQuery({ queryKey: EMAIL_CONNECTION_KEY, queryFn: fetchEmailConnection })
  // An edit starts from a fresh read and is not refreshed while being filled in.
  const automations = useQuery({
    queryKey: ['email-automation-edit', automationId],
    queryFn: fetchEmailAutomations,
    enabled: Boolean(automationId),
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
  })
  const saved = automationId ? automations.data?.find((a) => a.id === automationId) : undefined
  const event = events.data?.find((e) => e.key === (saved?.event_key ?? params.get('event')))
  const failed = [events, connection, ...(automationId ? [automations] : [])].find((q) => q.isError && !q.data)
  const ready = events.data && connection.data && (!automationId || (automations.isFetchedAfterMount && saved))

  if (ready && event && connection.data!.configured) return <Form key={automationId ?? event.key} event={event} saved={saved ?? null} pickerEnabled={connection.data!.template_picker_enabled === true} />
  return (
    <div className="flex h-full flex-col">
      <TeamHeader title={automationId ? 'Edit automatic email' : 'Set up an automatic email'} backTo={BACK} />
      {failed ? (
        <p role="alert" className="px-4 py-10 text-center text-[13px] text-[var(--error)]">
          {errorText(failed.error)}
        </p>
      ) : !ready ? (
        <PageLoader />
      ) : !connection.data!.configured ? (
        <p className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">Connect ZeptoMail first, on the Connection tab.</p>
      ) : (
        <p className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">{automationId ? 'This automation no longer exists.' : 'That event is not known.'}</p>
      )}
      <div className="px-4 pb-6 text-center">
        <Button variant="secondary" onClick={() => navigate(BACK)}>
          Back to automations
        </Button>
      </div>
    </div>
  )
}

function Form({ event, saved, pickerEnabled }: { event: EmailEvent; saved: EmailAutomation | null; pickerEnabled: boolean }) {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const team = useTeam()
  const activeStaff = (team.data ?? []).filter((m) => m.status === '1')
  const nameOf = (id: string) => {
    const member = team.data?.find((m) => m.user_id === id)
    return member ? staffName(member) : `Staff ${id}`
  }
  const existing = queryClientCount(queryClient, event.key)

  const initial = saved?.recipients ?? [{ type: 'customer' as const }]
  const [start] = useState(() => ({
    roles: initial.flatMap((r) => (r.type === 'staff' || r.type === 'email' || !event.recipients.some((x) => x.key === r.type) ? [] : [r.type])),
    staffIds: initial.flatMap((r) => (r.type === 'staff' ? [r.staff_id] : [])),
    emails: initial.flatMap((r) => (r.type === 'email' ? [r.email] : [])),
    templateKey: saved?.template_key ?? '',
    templateName: saved?.template_name ?? '',
  }))
  const [roles, setRoles] = useState<string[]>(start.roles)
  const [staffIds, setStaffIds] = useState<string[]>(start.staffIds)
  const [emails, setEmails] = useState<string[]>(start.emails)
  const [emailDraft, setEmailDraft] = useState('')
  const [templateKey, setTemplateKey] = useState(start.templateKey)
  const [templateName, setTemplateName] = useState(start.templateName)
  // Rows the user has changed; anything absent falls back to the automatic guess.
  const [edits, setEdits] = useState<Record<string, Row>>(() => Object.fromEntries(rowsFromMap(saved?.field_map ?? {}).map((r) => [r.field, r])))
  const [manualRows, setManualRows] = useState<Row[]>(() => (saved && !pickerEnabled ? rowsFromMap(saved.field_map) : []))
  const [showProblems, setShowProblems] = useState(false)
  const [confirming, setConfirming] = useState<string[] | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [busy, setBusy] = useState(false)

  const list = useQuery({ queryKey: ['email-provider-templates'], queryFn: () => fetchProviderTemplates(), enabled: pickerEnabled, refetchOnWindowFocus: false })
  const usePicker = pickerEnabled && !list.isError
  const detail = useQuery({ queryKey: ['email-provider-template', templateKey], queryFn: () => fetchProviderTemplate(templateKey), enabled: usePicker && Boolean(templateKey), refetchOnWindowFocus: false, retry: false })
  const mergeFields = detail.data?.merge_fields ?? []
  const useRows = usePicker && Boolean(templateKey) && !detail.isError
  const showManual = !usePicker || Boolean(templateKey && detail.isError)

  const rowFor = (field: string): Row => edits[field] ?? { field, source: guessSource(field, event.variables), fixed: '' }
  const setRow = (field: string, patch: Partial<Row>) => setEdits((prev) => ({ ...prev, [field]: { ...rowFor(field), ...patch } }))

  const pending = emailDraft.trim().toLowerCase()
  const allEmails = pending && isEmail(pending) && !emails.includes(pending) ? [...emails, pending] : emails
  const recipients = buildRecipients(roles, staffIds, allEmails)
  const fieldMap = buildFieldMap(useRows ? mergeFields.map(rowFor) : manualRows)
  const problem = automationProblem({ templateKey, recipients, fieldMap, pendingEmail: pending && !isEmail(pending) ? pending : '', emails: allEmails })
  const dirty =
    JSON.stringify([roles, staffIds, emails, templateKey]) !== JSON.stringify([start.roles, start.staffIds, start.emails, start.templateKey]) ||
    emailDraft.trim() !== '' ||
    (saved ? JSON.stringify(fieldMap) !== JSON.stringify(saved.field_map) : Object.keys(edits).length > 0 || manualRows.length > 0)

  function addEmail() {
    if (!pending) return
    if (!isEmail(pending)) return setShowProblems(true)
    if (!emails.includes(pending)) setEmails((prev) => [...prev, pending])
    setEmailDraft('')
  }

  function review() {
    setShowProblems(true)
    if (problem || fieldMap === null) return
    // A live automation changes for the very next email, so it asks first.
    if (saved?.is_active) {
      const lines = automationChanges(saved, { templateKey, recipients, fieldMap }, event, nameOf)
      if (lines.length === 0) return navigate(BACK)
      return setConfirming(lines)
    }
    void save()
  }

  async function save() {
    if (fieldMap === null) return
    setBusy(true)
    const before = new Set((queryClient.getQueryData<EmailAutomation[]>(EMAIL_AUTOMATIONS_KEY) ?? []).map((a) => a.id))
    const input = {
      event_key: event.key,
      ...(saved ? { id: saved.id } : {}),
      recipients,
      template_key: templateKey.trim(),
      ...(templateName ? { template_name: templateName } : {}),
      field_map: fieldMap,
      // A new one starts switched off; an edit keeps the state it had when this page was opened.
      is_active: saved?.is_active ?? false,
    }
    try {
      await saveEmailAutomation(input)
    } catch (err) {
      const refused = err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 408
      // Saving a new one can't be safely repeated: look first, or there could be two.
      if (!saved && !refused) {
        const now = await fetchEmailAutomations().catch(() => null)
        if (now?.some((a) => !before.has(a.id) && a.event_key === event.key && a.template_key === input.template_key)) {
          void queryClient.invalidateQueries({ queryKey: EMAIL_AUTOMATIONS_KEY })
          toast.show({ title: 'It was saved, switched off.', tone: 'success' })
          return navigate(BACK, { replace: true })
        }
      }
      toast.show({ title: errorText(err), tone: 'error' })
      setConfirming(null)
      setBusy(false)
      return
    }
    void queryClient.invalidateQueries({ queryKey: EMAIL_AUTOMATIONS_KEY })
    toast.show({ title: saved ? 'Saved' : 'Saved, switched off. Send a test, then switch it on.', tone: 'success' })
    navigate(BACK, { replace: true })
  }

  const sourceSelect = (row: Row, onChange: (patch: Partial<Row>) => void) => (
    <div className="space-y-1.5">
      <select value={row.source} onChange={(e) => onChange({ source: e.target.value })} className={SELECT_CLASSES}>
        <option value="">Don’t use</option>
        <optgroup label="Values from this event">
          {event.variables.map((v) => (
            <option key={v.key} value={v.key}>
              {v.label}
            </option>
          ))}
        </optgroup>
        <option value={FIXED}>Fixed text…</option>
      </select>
      {row.source === FIXED && <Input value={row.fixed} onChange={(e) => onChange({ fixed: e.target.value })} placeholder="Text to send" maxLength={500} className="h-11" />}
    </div>
  )

  return (
    <div className="flex h-full min-h-0 flex-col">
      <TeamHeader title={event.label} subtitle={saved ? 'Change this automatic email.' : 'Set up an automatic email.'} backTo={BACK} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          <p className="px-1 text-[12.5px] text-[var(--text-muted)]">{event.description}</p>
          {!saved && existing > 0 && <p className="rounded-2xl bg-[var(--warning-bg)] px-4 py-3 text-[12.5px] text-[var(--text-h)]">This event already has {existing === 1 ? 'an email' : `${existing} emails`} set up. If you add another and switch it on, both are sent.</p>}
          {saved?.is_active && <p className="rounded-2xl bg-[var(--warning-bg)] px-4 py-3 text-[12.5px] text-[var(--text-h)]">This email is switched on, so a change you save applies to the very next one.</p>}

          <Section title="Send to" hint="Choose anyone from the list, and add staff or addresses.">
            <div className="space-y-1">
              {event.recipients.map((r) => (
                <label key={r.key} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 text-[13.5px] text-[var(--text-h)]">
                  <input
                    type="checkbox"
                    checked={roles.includes(r.key)}
                    onChange={(e) => setRoles((prev) => (e.target.checked ? [...prev, r.key] : prev.filter((k) => k !== r.key)))}
                    className="h-5 w-5 shrink-0 accent-[var(--accent)]"
                  />
                  <span className="min-w-0">{r.label}</span>
                </label>
              ))}
            </div>
            <Field label="Specific staff">
              <div className="space-y-2">
                {staffIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {staffIds.map((id) => (
                      <Chip key={id} text={nameOf(id)} onRemove={() => setStaffIds((prev) => prev.filter((x) => x !== id))} />
                    ))}
                  </div>
                )}
                <select
                  value=""
                  onChange={(e) => e.target.value && setStaffIds((prev) => [...prev, e.target.value])}
                  className={SELECT_CLASSES}
                >
                  <option value="">Add a staff member…</option>
                  {activeStaff
                    .filter((m) => !staffIds.includes(m.user_id))
                    .map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {staffName(m)}
                      </option>
                    ))}
                </select>
              </div>
            </Field>
            <Field label="Other email addresses" error={showProblems && pending && !isEmail(pending) ? 'That email address is not valid.' : undefined}>
              <div className="space-y-2">
                {emails.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {emails.map((e) => (
                      <Chip key={e} text={e} onRemove={() => setEmails((prev) => prev.filter((x) => x !== e))} />
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <Input
                    type="email"
                    inputMode="email"
                    autoCapitalize="off"
                    value={emailDraft}
                    onChange={(e) => setEmailDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter') return
                      e.preventDefault()
                      addEmail()
                    }}
                    placeholder="name@company.com"
                    className="h-11"
                  />
                  <Button type="button" variant="secondary" className="h-11 shrink-0" onClick={addEmail}>
                    Add
                  </Button>
                </div>
              </div>
            </Field>
          </Section>

          <Section title="Template" hint={usePicker ? 'Pick one from your ZeptoMail account.' : 'Type the template key from ZeptoMail.'}>
            {pickerEnabled && list.isError && <p className="text-[12.5px] text-[var(--warning)]">The template list couldn't be loaded ({errorText(list.error)}). Type the key by hand instead.</p>}
            {usePicker ? (
              <Field label="ZeptoMail template *" error={showProblems && !templateKey ? 'Choose a template.' : undefined}>
                <select
                  value={templateKey}
                  disabled={list.isLoading}
                  onChange={(e) => {
                    setTemplateKey(e.target.value)
                    setTemplateName(list.data?.items.find((t) => t.template_key === e.target.value)?.name ?? '')
                    setEdits({})
                  }}
                  className={SELECT_CLASSES}
                >
                  <option value="">{list.isLoading ? 'Loading templates…' : 'Pick a template'}</option>
                  {(list.data?.items ?? []).map((t) => (
                    <option key={t.template_key} value={t.template_key}>
                      {t.name}
                    </option>
                  ))}
                  {saved && !list.data?.items.some((t) => t.template_key === saved.template_key) && <option value={saved.template_key}>{saved.template_name || saved.template_key}</option>}
                </select>
              </Field>
            ) : (
              <Field label="Template key *" error={showProblems && !templateKey.trim() ? 'Enter the template key.' : undefined}>
                <Input value={templateKey} onChange={(e) => setTemplateKey(e.target.value)} autoCapitalize="off" autoComplete="off" maxLength={300} className="h-11" />
              </Field>
            )}
          </Section>

          {(useRows || showManual) && (
            <Section title="Fill the template" hint="Choose which value goes into each field of the template.">
              {useRows ? (
                detail.isFetching ? (
                  <p className="text-[12.5px] text-[var(--text-muted)]">Loading the template’s fields…</p>
                ) : mergeFields.length === 0 ? (
                  <p className="text-[12.5px] text-[var(--text-muted)]">This template has no fields to fill.</p>
                ) : (
                  <div className="space-y-2.5">
                    {mergeFields.map((field) => (
                      <div key={field} className="rounded-xl bg-[var(--surface-hover)] px-3 py-2.5">
                        <p className="mb-1.5 break-all font-mono text-[12.5px] text-[var(--text-h)]">{field}</p>
                        {sourceSelect(rowFor(field), (patch) => setRow(field, patch))}
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <div className="space-y-2.5">
                  <p className="text-[12px] text-[var(--text-muted)]">Type each field name your template uses, and choose its value.</p>
                  {manualRows.map((row, i) => (
                    <div key={i} className="rounded-xl bg-[var(--surface-hover)] px-3 py-2.5">
                      <div className="mb-1.5 flex gap-2">
                        <Input value={row.field} onChange={(e) => setManualRows((rows) => rows.map((r, j) => (j === i ? { ...r, field: e.target.value } : r)))} placeholder="field name" autoCapitalize="off" maxLength={100} className="h-10 font-mono text-[12.5px]" />
                        <Button type="button" variant="secondary" aria-label="Remove field" className="shrink-0" onClick={() => setManualRows((rows) => rows.filter((_, j) => j !== i))}>
                          <Trash2 size={14} />
                        </Button>
                      </div>
                      {sourceSelect(row, (patch) => setManualRows((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r))))}
                    </div>
                  ))}
                  <Button type="button" variant="secondary" size="sm" onClick={() => setManualRows((rows) => [...rows, { field: '', source: '', fixed: '' }])}>
                    <Plus size={13} /> Add field
                  </Button>
                </div>
              )}
            </Section>
          )}

          {event.sample_template && (
            <Section title="Need a template?" hint="A ready-made one for this event.">
              <SampleTemplate event={event} />
            </Section>
          )}
        </div>
      </div>

      <SaveBar note={showProblems && problem ? <span className="text-[var(--error)]">{problem}</span> : saved ? (saved.is_active ? 'Switched on.' : 'Switched off.') : 'It is saved switched off.'}>
        <Button variant="secondary" onClick={() => (dirty ? setLeaving(true) : navigate(BACK))} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={review} disabled={busy || (Boolean(saved) && !dirty)}>
          {busy ? 'Saving…' : saved?.is_active ? 'Review and save' : 'Save'}
        </Button>
      </SaveBar>

      {confirming && (
        <ConfirmDialog title="Save changes to a live email?" confirmLabel="Save" busy={busy} onConfirm={() => void save()} onClose={() => setConfirming(null)}>
          <div className="space-y-2">
            <p>This email is switched on, so from now on:</p>
            <ul className="list-disc space-y-1 pl-5">
              {confirming.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </ConfirmDialog>
      )}
      {leaving && (
        <ConfirmDialog title="Discard your changes?" confirmLabel="Discard" busy={false} onConfirm={() => navigate(BACK)} onClose={() => setLeaving(false)}>
          <p>What you changed will be lost.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}

function Chip({ text, onRemove }: { text: string; onRemove: () => void }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-[var(--surface-hover)] py-1 pl-3 pr-1.5 text-[12.5px] text-[var(--text-h)]">
      <span className="min-w-0 break-all">{text}</span>
      <button type="button" aria-label={`Remove ${text}`} onClick={onRemove} className="rounded-full p-1 hover:bg-[var(--border)]">
        <X size={12} />
      </button>
    </span>
  )
}

/** How many emails are already set up for this event, from the list already loaded. */
function queryClientCount(queryClient: ReturnType<typeof useQueryClient>, eventKey: string): number {
  return (queryClient.getQueryData<EmailAutomation[]>(EMAIL_AUTOMATIONS_KEY) ?? []).filter((a) => a.event_key === eventKey).length
}
