import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { createPurpose, fetchPurposes, updatePurpose, VOICE_LANGUAGES, VOICE_PURPOSES_KEY, type Purpose, type VariableSource, type VoiceLanguage } from '@/api/voiceSettingsApi'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { SaveBar, Section, TeamHeader, ToggleRow } from '@/features/team/teamParts'
import { SELECT_CLASSES, errorText } from '@/features/team/teamUtils'
import { ApiError } from '@/lib/apiClient'
import { emptyForm, formFromPurpose, purposeBody, purposeChanges, purposeProblem, ruleSummary, VARIABLE_SOURCES, type PurposeForm, type VariableRow } from './voiceUi'

const BACK = '/admin/voice'

/** Admin: make a call purpose, or change one. */
export function PurposeFormPage() {
  const { purposeId } = useParams()
  const navigate = useNavigate()
  // An edit starts from a fresh read and is not refreshed while being filled in.
  const purposes = useQuery({ queryKey: ['voice-purpose-edit', purposeId], queryFn: fetchPurposes, enabled: Boolean(purposeId), refetchOnMount: 'always', refetchOnWindowFocus: false, gcTime: 0 })
  const saved = purposeId ? purposes.data?.find((p) => p.id === purposeId) : undefined
  const ready = !purposeId || (purposes.isFetchedAfterMount && saved)

  if (ready) return <Form key={purposeId ?? 'new'} saved={saved ?? null} />
  return (
    <div className="flex h-full flex-col">
      <TeamHeader title="Edit call purpose" backTo={BACK} />
      {purposes.isError ? (
        <p role="alert" className="px-4 py-10 text-center text-[13px] text-[var(--error)]">
          {errorText(purposes.error)}
        </p>
      ) : !purposes.isFetchedAfterMount ? (
        <PageLoader />
      ) : (
        <p className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">This call purpose no longer exists.</p>
      )}
      <div className="px-4 pb-6 text-center">
        <Button variant="secondary" onClick={() => navigate(BACK)}>
          Back to voice settings
        </Button>
      </div>
    </div>
  )
}

function Form({ saved }: { saved: Purpose | null }) {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [start] = useState(() => (saved ? formFromPurpose(saved) : emptyForm()))
  const [form, setForm] = useState<PurposeForm>(start)
  const [showProblems, setShowProblems] = useState(false)
  const [confirming, setConfirming] = useState<string[] | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<PurposeForm>) => setForm((f) => ({ ...f, ...patch }))
  const patchRow = (i: number, patch: Partial<VariableRow>) => setForm((f) => ({ ...f, rows: f.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) }))

  const problem = purposeProblem(form)
  const body = purposeBody(form, saved)
  const dirty = JSON.stringify({ ...form, rows: form.rows }) !== JSON.stringify(start)

  function review() {
    setShowProblems(true)
    if (problem) return
    // A purpose that is switched on changes for the very next call, so it says what changes.
    if (saved?.is_active && form.active) {
      const lines = purposeChanges(saved, body)
      if (lines.length === 0) return navigate(BACK)
      return setConfirming(lines)
    }
    void save()
  }

  async function save() {
    setBusy(true)
    const before = new Set((queryClient.getQueryData<Purpose[]>(VOICE_PURPOSES_KEY) ?? []).map((p) => p.id))
    try {
      // The whole purpose is sent, so the server can't fill in defaults that erase its after-call rules.
      if (saved) await updatePurpose(saved.id, body)
      else await createPurpose(body)
    } catch (err) {
      const refused = err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 408
      // Making a new one can't be safely repeated: look first, or there could be two.
      if (!saved && !refused) {
        const now = await fetchPurposes().catch(() => null)
        if (now?.some((p) => !before.has(p.id) && p.name === body.name && p.app_id === body.app_id)) {
          void queryClient.invalidateQueries({ queryKey: VOICE_PURPOSES_KEY })
          toast.show({ title: 'It was saved.', tone: 'success' })
          return navigate(BACK, { replace: true })
        }
      }
      toast.show({ title: errorText(err), tone: 'error' })
      setConfirming(null)
      setBusy(false)
      return
    }
    void queryClient.invalidateQueries({ queryKey: VOICE_PURPOSES_KEY })
    toast.show({ title: saved ? 'Call purpose saved' : 'Call purpose created', tone: 'success' })
    navigate(BACK, { replace: true })
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <TeamHeader title={saved ? 'Edit call purpose' : 'New call purpose'} subtitle="Which Sarvam agent places the call." backTo={BACK} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          <Section title="Purpose" hint="What it is for, shown when choosing who to call.">
            <Field label="Purpose name *" hint="For example “Payment reminder”." error={showProblems && problem?.includes('name') && !problem.includes('variable') ? problem : undefined}>
              <Input value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={120} className="h-11" />
            </Field>
            <Field label="Opening language" hint="Leave on the agent default unless this purpose always opens in one language.">
              <select value={form.language} onChange={(e) => set({ language: e.target.value as VoiceLanguage | '' })} className={SELECT_CLASSES}>
                <option value="">Agent default</option>
                {VOICE_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Description">
              <Textarea rows={2} value={form.description} onChange={(e) => set({ description: e.target.value })} maxLength={500} />
            </Field>
          </Section>

          <Section title="Sarvam agent" hint="Copy these from your Sarvam dashboard.">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Agent ID *" hint="Agent ··· menu → Copy agent ID." error={showProblems && problem?.includes('agent ID') ? problem : undefined}>
                <Input value={form.appId} onChange={(e) => set({ appId: e.target.value })} autoCapitalize="off" autoComplete="off" className="h-11" />
              </Field>
              <Field label="Version *" error={showProblems && problem?.includes('version') ? problem : undefined}>
                <Input type="number" inputMode="numeric" min={1} value={form.appVersion} onChange={(e) => set({ appVersion: e.target.value })} className="h-11" />
              </Field>
              <Field label="Telephony connection ID *" error={showProblems && problem?.includes('connection') ? problem : undefined}>
                <Input value={form.connectionId} onChange={(e) => set({ connectionId: e.target.value })} autoCapitalize="off" autoComplete="off" className="h-11" />
              </Field>
            </div>
            <Field label="Agent phone number *" hint="The number this agent calls from, in international form. Spaces are removed." error={showProblems && problem?.includes('international') ? problem : undefined}>
              <Input type="tel" inputMode="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="+91…" className="h-11" />
            </Field>
          </Section>

          <Section title="Agent variables" hint="Fill the variables your Sarvam agent expects, from each person called. Use the exact names set on the agent, or Sarvam refuses the call.">
            {form.rows.map((r, i) => (
              <div key={i} className="space-y-2 rounded-xl bg-[var(--surface-hover)] p-2.5">
                <div className="flex gap-2">
                  <Input placeholder="Variable name" value={r.key} onChange={(e) => patchRow(i, { key: e.target.value })} maxLength={100} autoCapitalize="off" className="h-10" />
                  <Button type="button" variant="secondary" aria-label="Remove variable" className="shrink-0" onClick={() => setForm((f) => ({ ...f, rows: f.rows.filter((_, j) => j !== i) }))}>
                    <Trash2 size={14} />
                  </Button>
                </div>
                <select value={r.source} onChange={(e) => patchRow(i, { source: e.target.value as VariableSource })} className={SELECT_CLASSES}>
                  {VARIABLE_SOURCES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
                {r.source === 'fixed' ? (
                  <Input placeholder="Text to send" value={r.value} onChange={(e) => patchRow(i, { value: e.target.value })} maxLength={1000} className="h-11" />
                ) : (
                  <Input placeholder="If empty, use…" value={r.fallback} onChange={(e) => patchRow(i, { fallback: e.target.value })} maxLength={200} className="h-11" />
                )}
              </div>
            ))}
            {showProblems && problem && (problem.includes('variable') || problem.includes('Fixed') || problem.includes('fixed')) && <p className="text-[12.5px] text-[var(--error)]">{problem}</p>}
            <Button type="button" variant="secondary" size="sm" onClick={() => setForm((f) => ({ ...f, rows: [...f.rows, { key: '', source: 'contact.name', value: '', fallback: '' }] }))}>
              <Plus size={13} /> Add variable
            </Button>
          </Section>

          <Section title="After each call" hint="Labels, status, follow-ups, meetings and WhatsApp messages that run after a call.">
            <p className="text-[13px] text-[var(--text)]">{saved ? ruleSummary(saved) : 'No after-call rules yet.'}</p>
            <p className="text-[12px] text-[var(--text-muted)]">{saved ? 'These stay exactly as they are when you save here.' : 'Add them in the admin web app after saving.'} Editing the rules happens in the admin web app.</p>
          </Section>

          <div className="rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]">
            <ToggleRow title="Available for calls" text={form.active ? 'On. It can be chosen for a call.' : 'Off. It can’t be chosen for a call.'} checked={form.active} onChange={(active) => set({ active })} />
          </div>
        </div>
      </div>

      <SaveBar note={showProblems && problem ? <span className="text-[var(--error)]">{problem}</span> : saved ? (dirty ? 'You have unsaved changes.' : 'No changes yet.') : 'You can switch it off any time.'}>
        <Button variant="secondary" onClick={() => (dirty ? setLeaving(true) : navigate(BACK))} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={review} disabled={busy || (Boolean(saved) && !dirty)}>
          {busy ? 'Saving…' : saved?.is_active ? 'Review and save' : 'Save'}
        </Button>
      </SaveBar>

      {confirming && (
        <ConfirmDialog title="Save changes to a live purpose?" confirmLabel="Save" busy={busy} onConfirm={() => void save()} onClose={() => setConfirming(null)}>
          <div className="space-y-2">
            <p>This purpose is switched on, so from the next call, including campaigns that are running:</p>
            <ul className="list-disc space-y-1 pl-5">
              {confirming.map((l) => (
                <li key={l}>{l}</li>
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
