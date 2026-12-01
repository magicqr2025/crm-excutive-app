import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Users } from 'lucide-react'
import { createRule, fetchRules, previewRule, rulesKey, updateRule, type SequenceRule } from '@/api/sequenceRulesApi'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConditionBuilder, ConditionPicker } from '@/features/conditions/ConditionBuilder'
import { isBroadRule, specProblem } from '@/features/conditions/conditionCatalog'
import { useConditionChoices } from '@/features/conditions/useConditionChoices'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { SaveBar, Section, ToggleRow } from '@/features/team/teamParts'
import { errorText, SELECT_CLASSES } from '@/features/team/teamUtils'
import { RuleConfirmDialog } from './RuleConfirmDialog'
import {
  emptyRule,
  formFromRule,
  formProblem,
  joinRisk,
  MAX_IDLE_DAYS,
  matchInput,
  matchProblem,
  RULE_EVENTS,
  ruleChanges,
  ruleInput,
  type RuleEvent,
  type RuleForm,
} from './ruleDraft'

/** Admin: write an automatic rule, or change one. */
export function RuleFormPage() {
  const { sequenceId = '', ruleId } = useParams()
  const navigate = useNavigate()
  // An edit starts from a fresh read and is not refreshed while being filled in.
  const rules = useQuery({
    queryKey: ['sequence-rule-edit', sequenceId, ruleId],
    queryFn: () => fetchRules(sequenceId),
    enabled: Boolean(ruleId),
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
  })
  const rule = rules.data?.find((r) => r.id === ruleId)
  const ready = !ruleId || (rules.isFetchedAfterMount && rule)

  if (ready) return <Form key={ruleId ?? 'new'} sequenceId={sequenceId} saved={ruleId ? rule! : null} />
  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Edit rule"
        action={
          <Button size="sm" variant="secondary" onClick={() => navigate(`/admin/sequences/${sequenceId}/rules`)}>
            <ArrowLeft size={14} /> Back
          </Button>
        }
      />
      {rules.isError ? (
        <p role="alert" className="px-4 py-10 text-center text-[13px] text-[var(--error)]">
          {errorText(rules.error)}
        </p>
      ) : !rules.isFetchedAfterMount ? (
        <PageLoader />
      ) : (
        <p className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">This rule no longer exists.</p>
      )}
    </div>
  )
}

function Form({ sequenceId, saved }: { sequenceId: string; saved: SequenceRule | null }) {
  const navigate = useNavigate()
  const { show } = useToast()
  const queryClient = useQueryClient()
  const choices = useConditionChoices()
  const [start] = useState(() => (saved ? formFromRule(saved) : emptyRule()))
  const [form, setForm] = useState(start)
  const [showProblems, setShowProblems] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const set = (patch: Partial<RuleForm>) => setForm((f) => ({ ...f, ...patch }))
  const back = `/admin/sequences/${sequenceId}/rules`

  const changes = ruleChanges(start, form)
  const dirty = Object.keys(changes).length > 0
  const problem = formProblem(form, saved ? start : null)
  const risk = joinRisk(saved ? start : null, form)
  const event = RULE_EVENTS.find((e) => e.value === form.event)!

  const save = useMutation({
    mutationFn: () => (saved ? updateRule(sequenceId, saved.id, changes) : createRule(sequenceId, ruleInput(form))),
    onSuccess: async () => {
      show({ title: saved ? 'Rule saved' : 'Rule created', tone: 'success' })
      await queryClient.invalidateQueries({ queryKey: rulesKey(sequenceId) })
      navigate(back, { replace: true })
    },
    onError: (e) => {
      setConfirming(false)
      show({ title: errorText(e), tone: 'error' })
      // It may have been saved anyway.
      void queryClient.invalidateQueries({ queryKey: rulesKey(sequenceId) })
    },
  })

  function submit() {
    setShowProblems(true)
    if (problem) return
    if (saved && !dirty) return navigate(back)
    if (risk) return setConfirming(true)
    save.mutate()
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title={saved ? 'Edit rule' : 'New rule'}
        subtitle="Adds contacts to the sequence by itself."
        action={
          <Button size="sm" variant="secondary" onClick={() => (dirty ? setLeaving(true) : navigate(back))}>
            <ArrowLeft size={14} /> Back
          </Button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-3 px-4 py-4 md:px-6">
          <Section title="When" hint="What has to happen for a contact to join.">
            <Field label="Rule name *" error={showProblems && !form.name.trim() ? 'Give the rule a name.' : undefined}>
              <Input value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={200} placeholder="e.g. Hot leads follow-up" className="h-11" />
            </Field>
            <Field label="Event" hint={saved ? "A saved rule keeps its event. To change it, add a new rule." : event.hint}>
              <select value={form.event} disabled={Boolean(saved)} onChange={(e) => set({ event: e.target.value as RuleEvent })} className={`${SELECT_CLASSES} h-11 w-full`}>
                {RULE_EVENTS.map((e) => (
                  <option key={e.value} value={e.value}>
                    {e.label}
                  </option>
                ))}
              </select>
            </Field>
            {(form.event === 'label_added' || form.event === 'status_set') && (
              <div className="space-y-1.5">
                <p className="text-[13px] font-medium text-[var(--text-h)]">{form.event === 'label_added' ? 'Labels *' : 'Lead statuses *'}</p>
                {form.event === 'label_added' ? (
                  <ConditionPicker title="Labels" choices={choices.labels} selected={form.labelNames} onChange={(labelNames) => set({ labelNames })} />
                ) : (
                  <ConditionPicker title="Lead statuses" choices={choices.statuses} selected={form.statusIds} onChange={(statusIds) => set({ statusIds })} />
                )}
                <p className="text-[12px] text-[var(--text-muted)]">Any one of them is enough.</p>
              </div>
            )}
            {form.event === 'idle' && (
              <Field label="Days of silence *" hint={`No message sent or received for this long, 1 to ${MAX_IDLE_DAYS} days.`}>
                <Input type="number" inputMode="numeric" min={1} max={MAX_IDLE_DAYS} value={form.idleDays} onChange={(e) => set({ idleDays: e.target.value })} className="h-11" />
              </Field>
            )}
          </Section>

          <Section title="Only if (optional)" hint="Extra conditions the contact must also meet.">
            <ConditionBuilder
              value={form.filters}
              onChange={(filters) => set({ filters })}
              // Nobody has joined yet, so there is no "since joining" to check.
              hideFields={['replied_since_start']}
              addLabel="Add condition"
              emptyText="No extra conditions: everyone the event happens to can join."
              showProblems={showProblems && specProblem(form.filters) !== null}
            />
            {form.filters.rules.some(isBroadRule) && (
              <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">A condition like “has none of” or “does not exist” is true for most contacts, so it narrows very little.</p>
            )}
          </Section>

          <Section title="Who and whether" hint="Check the number before switching a rule on.">
            <div className="rounded-xl ring-1 ring-[var(--border)]">
              <ToggleRow
                title="Include existing contacts"
                text={form.includeExisting ? 'Everyone who matches today joins too, up to 100 at each check.' : 'Meant for what happens from now on.'}
                checked={form.includeExisting}
                onChange={(includeExisting) => set({ includeExisting })}
              />
            </div>
            {form.event === 'status_set' && !form.includeExisting && (
              <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
                <span className="font-semibold">Even with this off,</span> a lead that already has the status joins as soon as anything about that lead is updated.
              </p>
            )}
            <MatchCount sequenceId={sequenceId} form={form} />
            <div className="rounded-xl ring-1 ring-[var(--border)]">
              <ToggleRow title="Rule is on" text={form.enabled ? 'It adds matching contacts. You confirm before saving.' : 'Saved switched off: it adds nobody.'} checked={form.enabled} onChange={(enabled) => set({ enabled })} />
            </div>
          </Section>
        </div>
      </div>

      <SaveBar note={showProblems && problem ? <span className="text-[var(--error)]">{problem}</span> : form.enabled ? 'This rule will be on.' : 'This rule will be off.'}>
        <Button onClick={submit} disabled={save.isPending}>
          {save.isPending ? 'Saving…' : saved ? 'Save rule' : 'Create rule'}
        </Button>
      </SaveBar>

      {confirming && risk && (
        <RuleConfirmDialog
          sequenceId={sequenceId}
          rule={form}
          risk={risk}
          activeFrom={saved?.activeFrom}
          confirmLabel={saved ? 'Save rule' : 'Create rule'}
          busy={save.isPending}
          onConfirm={() => save.mutate()}
          onClose={() => setConfirming(false)}
        />
      )}
      {leaving && (
        <ConfirmDialog title="Discard your changes?" confirmLabel="Discard" busy={false} onConfirm={() => navigate(back)} onClose={() => setLeaving(false)}>
          <p>What you changed in this rule will be lost.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}

/** "Who matches right now?" — asked only when pressed; nobody is added. */
function MatchCount({ sequenceId, form }: { sequenceId: string; form: RuleForm }) {
  const { show } = useToast()
  const check = useMutation({
    mutationFn: async () => {
      const match = matchInput(form)
      return { asked: JSON.stringify(match), result: await previewRule(sequenceId, match) }
    },
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
  })
  // A count is only shown while it still describes what is on screen.
  const result = check.data && check.data.asked === JSON.stringify(matchInput(form)) ? check.data.result : null

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="secondary"
        className="h-11 w-full justify-center gap-1.5"
        disabled={check.isPending}
        onClick={() => {
          const wrong = matchProblem(form) ?? specProblem(form.filters)
          if (wrong) return show({ title: wrong, tone: 'error' })
          check.mutate()
        }}
      >
        <Users size={15} /> {check.isPending ? 'Counting…' : 'Who matches right now?'}
      </Button>
      {result && (
        <p role="status" className="break-words rounded-lg bg-[var(--accent-bg)] px-3 py-2 text-[13px] text-[var(--text-h)]">
          <span className="font-semibold">
            {result.count.toLocaleString()}
            {result.more ? '+' : ''}
          </span>{' '}
          contact{result.count === 1 ? '' : 's'} match today and aren't in this sequence{result.sample.length ? ` (for example ${result.sample.join(', ')})` : ''}. Nobody was added.
        </p>
      )}
    </div>
  )
}
