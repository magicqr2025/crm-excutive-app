import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, Plus, Trash2, X } from 'lucide-react'
import {
  createEmailMapping,
  deleteEmailMapping,
  EMAIL_MAPPINGS_KEY,
  fetchEmailMappings,
  fetchProviderTemplate,
  fetchProviderTemplates,
  setEmailMappingActive,
  type EmailConnection,
  type EmailMapping,
} from '@/api/emailSetupApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { Section, ToggleRow } from '@/features/team/teamParts'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { SELECT_CLASSES, errorText } from '@/features/team/teamUtils'
import { guessSource, mappingValues, MERGE_VARIABLES } from './emailSetupUi'

/** Where else a template is used: switching it off or removing it stops these, without any warning to the people involved. */
const USED_BY = 'Meeting reminders, workflow steps and bulk emails that use it stop sending.'

function useRefreshTemplates() {
  const queryClient = useQueryClient()
  return () => Promise.all(['email-mappings', 'email-templates'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
}

/** Admin: the templates the team may send. */
export function TemplatesTab({ connection }: { connection: EmailConnection }) {
  const toast = useToast()
  const refresh = useRefreshTemplates()
  const mappings = useQuery({ queryKey: EMAIL_MAPPINGS_KEY, queryFn: fetchEmailMappings })
  const [switchingOff, setSwitchingOff] = useState<EmailMapping | null>(null)
  const [removing, setRemoving] = useState<EmailMapping | null>(null)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)

  async function setActive(m: EmailMapping, active: boolean) {
    setBusy(true)
    try {
      await setEmailMappingActive(m.id, active)
      await refresh()
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
    } finally {
      setBusy(false)
      setSwitchingOff(null)
    }
  }

  async function remove(m: EmailMapping) {
    setBusy(true)
    try {
      await deleteEmailMapping(m.id)
      await refresh()
      toast.show({ title: `${m.label} removed`, tone: 'success' })
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      void refresh()
    } finally {
      setBusy(false)
      setRemoving(null)
    }
  }

  const list = mappings.data ?? []
  return (
    <div className="space-y-3">
      <p className="px-1 text-center text-[12px] text-[var(--text-muted)]">Only the templates listed here can be sent by your team. Staff can email only their own leads.</p>
      <Button variant={adding ? 'secondary' : 'primary'} className="h-11 w-full justify-center gap-1.5 rounded-full" aria-expanded={adding} onClick={() => setAdding((v) => !v)}>
        {adding ? <X size={15} /> : <Plus size={15} />} {adding ? 'Close' : 'Add a template'}
      </Button>
      {/* Kept mounted, so closing it does not lose what was typed. */}
      <div className={adding ? '[&_input]:!rounded-2xl' : 'hidden'}>
        <AddTemplate connection={connection} existingKeys={list.map((m) => m.template_key)} />
      </div>
      <Section title="Your templates" hint="Switch one off to stop it being sent, without removing it.">
        {mappings.isLoading ? (
          <PageLoader />
        ) : mappings.isError && !mappings.data ? (
          <div className="space-y-3 py-4 text-center">
            <p role="alert" className="text-[13px] text-[var(--error)]">
              {errorText(mappings.error)}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void mappings.refetch()}>
              Try again
            </Button>
          </div>
        ) : list.length === 0 ? (
          <p className="text-[13px] text-[var(--text-muted)]">No templates added yet.</p>
        ) : (
          <ul className="space-y-2">
            {list.map((m) => (
              <li key={m.id} className="rounded-2xl bg-[var(--surface-hover)]">
                <div className="flex items-center gap-2.5 px-3 pt-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--accent-strong)]">
                    <FileText size={16} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-[14px] font-semibold text-[var(--text-h)]">{m.label}</p>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">{m.template_key}</p>
                  </div>
                  {!m.is_active && <Badge tone="neutral">Off</Badge>}
                  <button type="button" aria-label={`Remove ${m.label}`} disabled={busy} onClick={() => setRemoving(m)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--error-bg)] text-[var(--error)] disabled:opacity-50">
                    <Trash2 size={15} />
                  </button>
                </div>
                <ToggleRow title="Can be sent" text={m.is_active ? 'On' : 'Off. Nobody can send it.'} checked={m.is_active} disabled={busy} onChange={(on) => (on ? void setActive(m, true) : setSwitchingOff(m))} />
              </li>
            ))}
          </ul>
        )}
      </Section>

      {switchingOff && (
        <ConfirmDialog title={`Switch off “${switchingOff.label}”?`} confirmLabel="Switch off" busy={busy} onConfirm={() => void setActive(switchingOff, false)} onClose={() => setSwitchingOff(null)}>
          <p>{USED_BY} You can switch it on again at any time.</p>
        </ConfirmDialog>
      )}
      {removing && (
        <ConfirmDialog title={`Remove “${removing.label}”?`} confirmLabel="Remove" busy={busy} onConfirm={() => void remove(removing)} onClose={() => setRemoving(null)}>
          <p>
            It is taken off the list for good. {USED_BY} The template stays in ZeptoMail, so you can add it again.
          </p>
        </ConfirmDialog>
      )}
    </div>
  )
}

function AddTemplate({ connection, existingKeys }: { connection: EmailConnection; existingKeys: string[] }) {
  const toast = useToast()
  const refresh = useRefreshTemplates()
  const picker = connection.template_picker_enabled === true
  const [templateKey, setTemplateKey] = useState('')
  const [label, setLabel] = useState('')
  const [sources, setSources] = useState<Record<string, string>>({})
  const [fieldNames, setFieldNames] = useState<Record<string, string>>({})
  const [showProblems, setShowProblems] = useState(false)
  const [busy, setBusy] = useState(false)

  const list = useQuery({ queryKey: ['email-provider-templates'], queryFn: () => fetchProviderTemplates(), enabled: picker, refetchOnWindowFocus: false })
  const available = (list.data?.items ?? []).filter((t) => !existingKeys.includes(t.template_key))
  // If the list can't be loaded the key can be typed by hand instead.
  const usePicker = picker && !list.isError
  const detail = useQuery({ queryKey: ['email-provider-template', templateKey], queryFn: () => fetchProviderTemplate(templateKey), enabled: usePicker && Boolean(templateKey), refetchOnWindowFocus: false, retry: false })
  const fields = detail.data?.merge_fields ?? []
  const dynamic = usePicker && Boolean(templateKey) && fields.length > 0
  const manual = !usePicker || (Boolean(templateKey) && detail.isError)
  const samples = Object.values(detail.data?.sample_merge_info ?? {})

  const sourceFor = (field: string) => sources[field] ?? guessSource(field)

  const problem = !templateKey.trim() ? 'Choose a template.' : !label.trim() ? 'Give it a name your team will see.' : existingKeys.includes(templateKey.trim()) ? 'That template is already added.' : null

  async function add() {
    setShowProblems(true)
    if (problem) return
    const values = dynamic
      ? mappingValues(fields, sourceFor)
      : Object.fromEntries(Object.entries(fieldNames).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()]))
    setBusy(true)
    try {
      await createEmailMapping({ label: label.trim(), template_key: templateKey.trim(), values, is_active: true })
      await refresh()
      toast.show({ title: 'Template added', tone: 'success' })
      setTemplateKey('')
      setLabel('')
      setSources({})
      setFieldNames({})
      setShowProblems(false)
    } catch (err) {
      // A template can only be added once, so trying again is safe.
      toast.show({ title: errorText(err), tone: 'error' })
      void refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title="Add a template" hint={usePicker ? 'Pick one from your ZeptoMail account.' : 'Type the template key from ZeptoMail.'}>
      {picker && list.isError && <p className="text-[12.5px] text-[var(--warning)]">The template list couldn't be loaded ({errorText(list.error)}). Type the key by hand instead.</p>}
      {usePicker ? (
        <div>
          <ChoiceField
            label="ZeptoMail template *"
            value={templateKey}
            disabled={list.isLoading}
            options={[
              { value: '', label: list.isLoading ? 'Loading templates…' : available.length === 0 ? 'No more templates to add' : 'Pick a template' },
              ...available.map((t) => ({ value: t.template_key, label: t.name })),
            ]}
            onChange={(value) => {
              setTemplateKey(value)
              setSources({})
              setFieldNames({})
              const picked = available.find((t) => t.template_key === value)
              if (picked && !label.trim()) setLabel(picked.name)
            }}
          />
          {showProblems && !templateKey && <p className="mt-1 text-[12px] text-[var(--error)]">Choose a template.</p>}
          {list.data?.has_more && <p className="mt-1 text-[12px] text-[var(--text-muted)]">Only the first 100 templates are listed. For another one, type its key instead by clearing the Client ID.</p>}
        </div>
      ) : (
        <Field label="Template key *" error={showProblems && !templateKey.trim() ? 'Enter the template key.' : undefined}>
          <Input value={templateKey} onChange={(e) => setTemplateKey(e.target.value)} autoCapitalize="off" autoComplete="off" maxLength={300} className="h-11" />
        </Field>
      )}
      {usePicker && templateKey && (
        <p className="text-[12.5px] text-[var(--text-muted)]">
          {detail.isFetching ? 'Loading the template’s fields…' : detail.isError ? 'Couldn’t load this template’s fields. You can still add it and name them by hand.' : fields.length > 0 ? `It uses: ${fields.join(', ')}` : 'It has no fields to fill.'}
        </p>
      )}
      <Field label="Name your team sees *" error={showProblems && !label.trim() ? 'Give it a name your team will see.' : undefined}>
        <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} placeholder="e.g. Welcome email" className="h-11" />
      </Field>

      {dynamic ? (
        <div className="space-y-2">
          <p className="text-[13px] font-medium text-[var(--text-h)]">What fills each field</p>
          <p className="text-[12px] text-[var(--text-muted)]">Pick a value from the contact or the team, or a sample value to send the same text every time. Likely matches are chosen already.</p>
          {fields.map((field) => {
            const current = sourceFor(field)
            const used = new Set(fields.filter((f) => f !== field).map(sourceFor))
            const sample = detail.data?.sample_merge_info?.[field]
            return (
              <label key={field} className="block rounded-xl bg-[var(--surface-hover)] px-3 py-2.5">
                <span className="block break-all font-mono text-[12.5px] text-[var(--text-h)]">{field}</span>
                {sample && <span className="block break-words text-[11.5px] text-[var(--text-muted)]">Sample: {sample}</span>}
                <select value={current} onChange={(e) => setSources((prev) => ({ ...prev, [field]: e.target.value }))} className={`${SELECT_CLASSES} mt-1.5`}>
                  <option value="">Don’t use</option>
                  <optgroup label="From the contact or team">
                    {MERGE_VARIABLES.map((v) => (
                      <option key={v.value} value={v.value} disabled={used.has(v.value)}>
                        {v.label}
                      </option>
                    ))}
                  </optgroup>
                  {samples.length > 0 && (
                    <optgroup label="Fixed text (the template’s samples)">
                      {samples.map((s) => (
                        <option key={s} value={`=${s}`} disabled={used.has(`=${s}`)}>
                          {s}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </label>
            )
          })}
        </div>
      ) : manual ? (
        <div className="space-y-2">
          <p className="text-[13px] font-medium text-[var(--text-h)]">Field names</p>
          <p className="text-[12px] text-[var(--text-muted)]">If your template calls a field something else, type its name. Empty means it uses the same name as ours.</p>
          {MERGE_VARIABLES.map((v) => (
            <label key={v.value} className="block rounded-xl bg-[var(--surface-hover)] px-3 py-2.5">
              <span className="block text-[12.5px] text-[var(--text-h)]">
                {v.label} <span className="font-mono text-[11.5px] text-[var(--text-muted)]">({v.value})</span>
              </span>
              <Input value={fieldNames[v.value] ?? ''} onChange={(e) => setFieldNames((prev) => ({ ...prev, [v.value]: e.target.value }))} placeholder={v.value} autoCapitalize="off" className="mt-1.5 h-10" />
            </label>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {showProblems && problem && <p className="mr-auto text-[12.5px] text-[var(--error)]">{problem}</p>}
        <Button className="h-11 w-full justify-center rounded-full" onClick={() => void add()} disabled={busy}>
          <Plus size={14} /> {busy ? 'Adding…' : 'Add template'}
        </Button>
      </div>
    </Section>
  )
}
