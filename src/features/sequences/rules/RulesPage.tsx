import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2, Zap } from 'lucide-react'
import { deleteRule, fetchRules, rulesKey, updateRule, type SequenceRule } from '@/api/sequenceRulesApi'
import { fetchSequence } from '@/api/sequencesApi'
import { useLeadStatuses } from '@/api/queries'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { TeamHeader, ToggleRow } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { RuleConfirmDialog } from './RuleConfirmDialog'
import { formFromRule, joinRisk } from './ruleDraft'

/** Admin: the rules that add contacts to one sequence by themselves. */
export function RulesPage() {
  const { sequenceId = '' } = useParams()
  const sequence = useQuery({ queryKey: ['sequence', sequenceId, 'detail'], queryFn: () => fetchSequence(sequenceId) })
  const rules = useQuery({ queryKey: rulesKey(sequenceId), queryFn: () => fetchRules(sequenceId), refetchInterval: 60_000 })
  const failed = [sequence, rules].find((q) => q.isError && !q.data)
  const first = sequence.data?.steps[0]

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <TeamHeader title="Automatic rules" subtitle={sequence.data?.name} backTo={`/admin/sequences/${sequenceId}`} />
      <div className="mx-auto w-full max-w-4xl space-y-3 px-4 pb-10 pt-3 md:px-6">
        <p className="text-[12.5px] text-[var(--text-muted)]">Rules add contacts to this sequence by themselves. They are checked about every 5 minutes, and each contact can join only once.</p>
        {sequence.data?.status === 'paused' && <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">This sequence is paused, so its rules add nobody until it is resumed.</p>}
        {first && first.messageType !== 'template' && (
          <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
            This sequence starts with a text or image. For someone who hasn't written in the last 24 hours, that first message is skipped. To reach quiet customers, start with a template.
          </p>
        )}
        {sequence.data && rules.data ? (
          <>
            <Link to={`/admin/sequences/${sequenceId}/rules/new`} className="flex h-11 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-white hover:brightness-95">
              <Plus size={15} aria-hidden /> Add rule
            </Link>
            {rules.data.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center text-[13px] text-[var(--text-muted)]">
                <Zap size={24} aria-hidden />
                No rules yet. Contacts join only through bot flows.
              </div>
            ) : (
              <ul className="space-y-3">
                {rules.data.map((rule) => (
                  <RuleCard key={rule.id} sequenceId={sequenceId} rule={rule} />
                ))}
              </ul>
            )}
          </>
        ) : failed ? (
          <div className="space-y-3 py-10 text-center">
            <p role="alert" className="text-[13px] text-[var(--error)]">
              {errorText(failed.error)}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void failed.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <PageLoader />
        )}
      </div>
    </div>
  )
}

function RuleCard({ sequenceId, rule }: { sequenceId: string; rule: SequenceRule }) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  const [dialog, setDialog] = useState<'on' | 'delete' | null>(null)
  const refresh = () => queryClient.invalidateQueries({ queryKey: rulesKey(sequenceId) })
  const settled = async () => {
    await refresh()
    setDialog(null)
  }

  const toggle = useMutation({
    mutationFn: (enabled: boolean) => updateRule(sequenceId, rule.id, { enabled }),
    onSuccess: (saved) => show({ title: saved.enabled ? 'Rule switched on' : 'Rule switched off', tone: 'success' }),
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
    onSettled: settled,
  })
  const remove = useMutation({
    mutationFn: () => deleteRule(sequenceId, rule.id),
    onSuccess: () => show({ title: 'Rule deleted', tone: 'success' }),
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
    onSettled: settled,
  })
  const form = formFromRule(rule)

  return (
    <li className="space-y-2 rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
      <h2 className="break-words text-[14.5px] font-semibold text-[var(--text-h)]">{rule.name}</h2>
      <p className="break-words text-[13px] text-[var(--text)]">
        <EventText rule={rule} />
      </p>
      <p className="text-[12px] text-[var(--text-muted)]">
        {rule.filters?.rules.length ? `${rule.filters.rules.length} extra condition${rule.filters.rules.length === 1 ? '' : 's'} · ` : ''}
        {rule.includeExisting ? 'includes existing contacts · ' : ''}
        {rule.totalEnrolled.toLocaleString()} added · {rule.lastRunAt ? `last checked ${formatDateTime(rule.lastRunAt)}` : 'not checked yet'}
      </p>
      <div className="rounded-xl ring-1 ring-[var(--border)]">
        <ToggleRow
          title={rule.enabled ? 'On' : 'Off'}
          text={rule.enabled ? 'Adding contacts who match.' : 'Adds nobody.'}
          checked={rule.enabled}
          disabled={toggle.isPending}
          // Switching off is safe and immediate; switching on asks first.
          onChange={(on) => (on ? setDialog('on') : toggle.mutate(false))}
        />
      </div>
      <div className="flex gap-2">
        <Link to={`/admin/sequences/${sequenceId}/rules/${rule.id}`} className="flex h-11 items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 text-[13.5px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)]">
          <Pencil size={15} aria-hidden /> Edit
        </Link>
        <Button variant="secondary" className="h-11 gap-1.5 text-[var(--error)]" onClick={() => setDialog('delete')}>
          <Trash2 size={15} /> Delete
        </Button>
      </div>

      {dialog === 'on' && (
        <RuleConfirmDialog
          sequenceId={sequenceId}
          rule={{ ...form, enabled: true }}
          risk={joinRisk({ ...form, enabled: false }, { ...form, enabled: true })!}
          confirmLabel="Switch on"
          busy={toggle.isPending}
          onConfirm={() => toggle.mutate(true)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'delete' && (
        <ConfirmDialog title="Delete this rule?" confirmLabel="Delete" busy={remove.isPending} onConfirm={() => remove.mutate()} onClose={() => setDialog(null)}>
          <p>
            Delete <span className="font-semibold">{rule.name}</span>? It adds nobody any more. Contacts it already added stay in the sequence and keep getting its messages.
          </p>
        </ConfirmDialog>
      )}
    </li>
  )
}

function EventText({ rule }: { rule: SequenceRule }) {
  const { data: statuses = [] } = useLeadStatuses()
  if (rule.event === 'label_added') return <>Label added: {rule.labelNames.join(', ')}</>
  if (rule.event === 'status_set') return <>Lead status set to: {rule.statusIds.map((id) => statuses.find((s) => String(s.id) === id)?.lead_status ?? 'a status not in the list').join(', ')}</>
  if (rule.event === 'lead_created') return <>A new lead is created</>
  return (
    <>
      Customer quiet for {rule.idleDays} day{rule.idleDays === 1 ? '' : 's'}
    </>
  )
}
