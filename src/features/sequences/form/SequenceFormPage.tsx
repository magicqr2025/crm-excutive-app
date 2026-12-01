import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Plus } from 'lucide-react'
import { botLabel, fetchBots, type Bot } from '@/api/botsApi'
import { createSequence, fetchSequence, updateSequence, type Sequence } from '@/api/sequencesApi'
import { fetchTemplates, type MessageTemplate } from '@/api/templatesApi'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConditionBuilder } from '@/features/conditions/ConditionBuilder'
import { isBroadRule, NO_CONDITIONS, specProblem } from '@/features/conditions/conditionCatalog'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { SaveBar, Section, ToggleRow } from '@/features/team/teamParts'
import { errorText, SELECT_CLASSES } from '@/features/team/teamUtils'
import { uploadImage } from '@/lib/cloudMedia'
import { useAuthStore } from '@/store/useAuthStore'
import { SaveChangesDialog } from './SaveChangesDialog'
import {
  changesBetween,
  draftFromStep,
  elapsedMinutes,
  IMAGE_MAX_MB,
  IMAGE_TYPES,
  MAX_STEPS,
  newStep,
  stepInputs,
  stepProblem,
  type FormValues,
  type SequenceChanges,
  type StepDraft,
  WINDOW_MINUTES,
} from './sequenceDraft'
import { StepCard } from './StepCard'

const LIST = '/admin/sequences'

/** Admin: write a sequence, or change one. */
export function SequenceFormPage() {
  const { sequenceId } = useParams()
  const navigate = useNavigate()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const bots = useQuery({ queryKey: ['bots', businessId], queryFn: fetchBots })
  const templates = useQuery({ queryKey: ['templates', businessId], queryFn: fetchTemplates })
  // An edit starts from a fresh read and is not refreshed while being filled in.
  const sequence = useQuery({
    queryKey: ['sequence-edit', sequenceId],
    queryFn: () => fetchSequence(sequenceId!),
    enabled: Boolean(sequenceId),
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
  })

  const connected = (bots.data ?? []).filter((b) => b.meta)
  const failed = [bots, templates, ...(sequenceId ? [sequence] : [])].find((q) => q.isError)
  const ready = !failed && bots.data && templates.data && (!sequenceId || (sequence.isFetchedAfterMount && sequence.data))
  // A saved sequence keeps its number, connected or not.
  const choices = sequenceId ? (bots.data ?? []).filter((b) => b.id === sequence.data?.botId) : connected

  if (ready && choices.length > 0) {
    return <SequenceForm key={sequenceId ?? 'new'} sequence={sequenceId ? sequence.data! : null} bots={choices} templates={templates.data!} />
  }
  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={sequenceId ? 'Edit sequence' : 'New sequence'}
        action={
          <Button size="sm" variant="secondary" onClick={() => navigate(LIST)}>
            <ArrowLeft size={14} /> Back
          </Button>
        }
      />
      {failed ? (
        <p role="alert" className="px-4 py-10 text-center text-[13px] text-[var(--error)]">
          {errorText(failed.error)}
        </p>
      ) : !ready ? (
        <PageLoader />
      ) : (
        <p className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">
          {sequenceId ? "This sequence's WhatsApp number is no longer here." : 'Connect a WhatsApp number first, in the admin web app: Control Panel → Integrations → WhatsApp.'}
        </p>
      )}
    </div>
  )
}

function SequenceForm({ sequence, bots, templates }: { sequence: Sequence | null; bots: Bot[]; templates: MessageTemplate[] }) {
  const navigate = useNavigate()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const { show } = useToast()
  const queryClient = useQueryClient()
  const [params] = useSearchParams()
  const [start] = useState<FormValues>(() => ({
    name: sequence?.name ?? '',
    stopOnReply: sequence?.stopOnReply ?? true,
    steps: sequence ? sequence.steps.map(draftFromStep) : [newStep()],
    stopRules: sequence?.exitFilters ?? NO_CONDITIONS,
  }))
  const [name, setName] = useState(start.name)
  const [stopOnReply, setStopOnReply] = useState(start.stopOnReply)
  const [steps, setSteps] = useState(start.steps)
  const [stopRules, setStopRules] = useState(start.stopRules)
  const [botId, setBotId] = useState(() => bots.find((b) => b.id === params.get('bot'))?.id ?? bots[0].id)
  const [showProblems, setShowProblems] = useState(false)
  const [confirming, setConfirming] = useState<SequenceChanges | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [previews, setPreviews] = useState<Record<string, string>>({})
  /** The latest upload of each step: an older one that finishes late is dropped. */
  const uploads = useRef<Record<string, number>>({})
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((url) => URL.revokeObjectURL(url)), [])

  const bot = bots.find((b) => b.id === botId) ?? bots[0]
  const elapsed = elapsedMinutes(steps)
  const problems = steps.map((s, i) => stepProblem(s, elapsed[i], templates))
  const values = { name, stopOnReply, steps, stopRules }
  const changes = changesBetween(start, values)
  const dirty = Object.keys(changes).length > 0 || steps.some((s) => s.uploading)
  const listUrl = `${LIST}?bot=${sequence?.botId ?? bot.id}`
  const backUrl = sequence ? `${LIST}/${sequence.id}` : listUrl
  // Saved rules are left alone unless changed, so only changed ones have to be complete.
  const rulesProblem = !sequence || changes.exitFilters !== undefined ? specProblem(stopRules) : null

  const patchStep = (key: string, patch: Partial<StepDraft>) => setSteps((all) => all.map((s) => (s.key === key ? { ...s, ...patch } : s)))

  async function pickImage(key: string, file: File) {
    if (!IMAGE_TYPES.includes(file.type) || file.size > IMAGE_MAX_MB * 1024 * 1024) return show({ title: `Choose a JPG or PNG up to ${IMAGE_MAX_MB} MB`, tone: 'error' })
    const run = (uploads.current[key] ?? 0) + 1
    uploads.current[key] = run
    const url = URL.createObjectURL(file)
    urls.current.push(url)
    setPreviews((p) => ({ ...p, [key]: url }))
    patchStep(key, { mediaId: '', mediaUrl: '', fileName: file.name, uploading: true })
    try {
      // Kept in storage and sent by its link, so it still works however long the sequence runs.
      const mediaUrl = await uploadImage(businessId ?? '', file)
      if (uploads.current[key] === run) patchStep(key, { mediaUrl, mediaMimeType: file.type, uploading: false })
    } catch (e) {
      if (uploads.current[key] !== run) return
      show({ title: errorText(e), tone: 'error' })
      patchStep(key, { uploading: false })
      setPreviews((p) => ({ ...p, [key]: '' }))
    }
  }

  const save = useMutation({
    mutationFn: (edit: SequenceChanges) => (sequence ? updateSequence(sequence.id, edit) : createSequence({ botId: bot.id, name: name.trim(), stopOnReply, steps: stepInputs(steps), exitFilters: stopRules.rules.length ? stopRules : null })),
    onSuccess: async (saved) => {
      show({ title: sequence ? 'Sequence saved' : 'Sequence created', tone: 'success' })
      await Promise.all(['sequences', 'sequence'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
      navigate(`${LIST}/${saved.id}`, { replace: true })
    },
    onError: (e) => {
      setConfirming(null)
      show({ title: errorText(e), tone: 'error' })
      // It may have been saved anyway.
      void queryClient.invalidateQueries({ queryKey: ['sequences'] })
    },
  })

  function submit() {
    setShowProblems(true)
    if (!name.trim() || problems.some(Boolean) || rulesProblem) return
    if (!sequence) return save.mutate({})
    if (Object.keys(changes).length === 0) return navigate(backUrl)
    if (changes.steps || changes.exitFilters !== undefined) return setConfirming(changes)
    save.mutate(changes)
  }

  function move(index: number, by: -1 | 1) {
    setSteps((all) => {
      const next = [...all]
      const [step] = next.splice(index, 1)
      next.splice(index + by, 0, step)
      return next
    })
  }

  const note = showProblems && !name.trim() ? 'Give the sequence a name.' : showProblems && problems.some(Boolean) ? `Fix step ${problems.findIndex(Boolean) + 1}.` : showProblems && rulesProblem ? 'Finish the stop rules.' : null

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title={sequence ? 'Edit sequence' : 'New sequence'}
        subtitle="Messages sent one after another."
        action={
          <Button size="sm" variant="secondary" onClick={() => (dirty ? setLeaving(true) : navigate(backUrl))}>
            <ArrowLeft size={14} /> Back
          </Button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-3 px-4 py-4 md:px-6">
          <Section title="Sequence details" hint="A name for your own records, and the number it is sent from.">
            <Field label="Sequence name *" error={showProblems && !name.trim() ? 'Give the sequence a name.' : undefined}>
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} placeholder="e.g. Welcome series" className="h-11" />
            </Field>
            <Field label="Send from">
              <select
                value={bot.id}
                disabled={Boolean(sequence)}
                // Stored images work from any number, so nothing has to be uploaded again.
                onChange={(e) => setBotId(e.target.value)}
                className={`${SELECT_CLASSES} h-11 w-full`}
              >
                {bots.map((b) => (
                  <option key={b.id} value={b.id}>
                    {botLabel(b)}
                  </option>
                ))}
              </select>
            </Field>
          </Section>

          <p className="text-[12.5px] text-[var(--text-muted)]">
            Each wait counts from the step before. WhatsApp delivers text and images only within 24 hours of the contact's last message, so anything later must be an approved template.
          </p>
          <ol className="space-y-3">
            {steps.map((step, i) => (
              <StepCard
                key={step.key}
                step={step}
                index={i}
                count={steps.length}
                elapsed={elapsed[i]}
                templates={templates}
                preview={previews[step.key] || step.mediaUrl || undefined}
                // The 24-hour rule is pointed out as soon as it is broken; the rest once Save is pressed.
                error={showProblems || (step.type !== 'template' && elapsed[i] >= WINDOW_MINUTES) ? problems[i] : null}
                onChange={(patch) => patchStep(step.key, patch)}
                onPickImage={(file) => void pickImage(step.key, file)}
                onMove={(by) => move(i, by)}
                onRemove={() => setSteps((all) => all.filter((s) => s.key !== step.key))}
              />
            ))}
          </ol>
          {steps.length < MAX_STEPS && (
            <Button type="button" variant="secondary" className="h-11 w-full justify-center gap-1.5" onClick={() => setSteps((all) => [...all, newStep({ amount: '1', unit: 'days', type: 'template' })])}>
              <Plus size={15} /> Add step
            </Button>
          )}

          <Section title="Stopping" hint="When a contact should get no more of these messages.">
            <div className="rounded-xl ring-1 ring-[var(--border)]">
              <ToggleRow title="Stop when the contact replies" text="Once they write back, your team takes over the conversation." checked={stopOnReply} onChange={setStopOnReply} />
            </div>
            <div className="space-y-2">
              <div>
                <h3 className="text-[13px] font-semibold text-[var(--text-h)]">Also stop when…</h3>
                <p className="text-[12px] text-[var(--text-muted)]">Checked just before each message. A contact who matches is taken out and can't join this sequence again.</p>
              </div>
              <ConditionBuilder
                value={stopRules}
                onChange={setStopRules}
                addLabel="Add stop rule"
                emptyText="No extra stop rules. Example: stop when the contact has the label “Converted”."
                showProblems={showProblems && rulesProblem !== null}
              />
              {stopRules.rules.some(isBroadRule) && (
                <p role="status" className="rounded-lg bg-[var(--warning-bg)] px-3 py-2.5 text-[12.5px] leading-snug text-[var(--text)]">
                  <span className="font-semibold text-[var(--text-h)]">Check this carefully.</span> A rule like “has none of”, “does not exist” or “has not written back” is true for most contacts, so it could take nearly everyone out.
                </p>
              )}
            </div>
          </Section>
          {!sequence && <p className="text-[12.5px] text-[var(--text-muted)]">Nothing is sent until contacts join it, through automatic rules (add them from its report) or bot flows set up in the admin web app.</p>}
        </div>
      </div>

      <SaveBar note={note ? <span className="text-[var(--error)]">{note}</span> : `${steps.length} of ${MAX_STEPS} steps`}>
        <Button onClick={submit} disabled={save.isPending || steps.some((s) => s.uploading)}>
          {save.isPending ? 'Saving…' : sequence ? 'Save changes' : 'Create sequence'}
        </Button>
      </SaveBar>

      {confirming && sequence && (
        <SaveChangesDialog
          sequenceId={sequence.id}
          stepsChanged={Boolean(confirming.steps)}
          stopRulesChanged={confirming.exitFilters !== undefined}
          busy={save.isPending}
          onConfirm={() => save.mutate(confirming)}
          onClose={() => setConfirming(null)}
        />
      )}
      {leaving && (
        <ConfirmDialog title="Discard your changes?" confirmLabel="Discard" busy={false} onConfirm={() => navigate(backUrl)} onClose={() => setLeaving(false)}>
          <p>What you changed in this sequence will be lost.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
