import { useState, type FormEvent } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input } from '@/components/ui/Input'
import { useLeadStageTypes, useLeadStatuses } from '@/api/queries'
import type { CrmLeadStageType, CrmLeadStatus } from '@/api/crmApi'
import { createStatus, updateStatus } from '@/api/leadSetupApi'
import { STAGE_COLORS } from '@/features/performance/PerformanceParts'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { cn } from '@/lib/utils'
import { ColorPicker, ConfirmDialog, SetupPage } from './setupParts'
import { PALETTE } from './palette'
import { useSetupAction } from './useSetupAction'

const REFRESH = ['lead-statuses']

export function LeadStatusPage() {
  const statuses = useLeadStatuses()
  const stages = useLeadStageTypes()
  // null = closed; 'new' = adding.
  const [editing, setEditing] = useState<CrmLeadStatus | 'new' | null>(null)
  const [turningOff, setTurningOff] = useState<CrmLeadStatus | null>(null)
  const change = useSetupAction((input: { id: string; active?: boolean }) => updateStatus(input.id, input), 'Status updated', REFRESH)

  const query = {
    isLoading: statuses.isLoading || stages.isLoading,
    isError: statuses.isError || stages.isError,
    error: statuses.error ?? stages.error,
    refetch: () => Promise.all([statuses.refetch(), stages.refetch()]),
  }

  return (
    <SetupPage
      bare
      title="Lead Status"
      subtitle="The statuses your team puts on leads, by stage."
      query={query}
      action={
        <Button className="h-11 w-full justify-center rounded-full" onClick={() => setEditing('new')} disabled={!stages.data?.length}>
          <Plus size={16} /> Add status
        </Button>
      }
    >
      {(stages.data ?? []).map((stage) => {
        const items = (statuses.data ?? []).filter((s) => s.stage_id === stage.id).sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0))
        const stageColor = STAGE_COLORS[stage.lead_stage] ?? 'var(--accent)'
        return (
          <section key={stage.id} aria-label={stage.lead_stage} className="overflow-hidden rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]">
            <div className="flex items-center gap-2 px-3 py-2" style={{ background: `color-mix(in srgb, ${stageColor} 10%, transparent)` }}>
              <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: stageColor }} />
              <h2 className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[var(--text-h)]">{stage.lead_stage}</h2>
              <span className="shrink-0 text-[12px] font-semibold text-[var(--text-muted)]">
                {items.length} status{items.length === 1 ? '' : 'es'}
              </span>
            </div>
            {items.length === 0 ? (
              <p className="px-4 py-6 text-center text-[13px] text-[var(--text-muted)]">No statuses in this stage yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {items.map((s) => {
                  const off = s.status === '0'
                  const color = s.color || PALETTE[0]
                  return (
                    <li key={s.id} className="flex items-center gap-2 py-1.5 pl-3 pr-2">
                      <span aria-hidden className={cn('h-3.5 w-3.5 shrink-0 rounded-full', off && 'opacity-40')} style={{ background: color }} />
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5">
                        <span className={cn('min-w-0 truncate text-[14px] font-medium', off ? 'text-[var(--text-muted)]' : 'text-[var(--text-h)]')}>{s.lead_status}</span>
                        {s.is_default && <Badge tone="accent">Default</Badge>}
                        {off && <Badge tone="neutral">Off</Badge>}
                      </div>
                      <button type="button" onClick={() => setEditing(s)} aria-label={`Edit ${s.lead_status}`} title="Edit" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--accent-strong)] hover:bg-[var(--surface-hover)]">
                        <Pencil size={16} aria-hidden />
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={!off}
                        aria-label={`${s.lead_status}: ${off ? 'turn on' : 'turn off'}`}
                        title={off ? 'Turn on' : 'Turn off'}
                        disabled={change.isPending}
                        onClick={() => (off ? change.mutate({ id: s.id, active: true }) : setTurningOff(s))}
                        className="flex h-10 w-12 shrink-0 items-center justify-center disabled:opacity-60"
                      >
                        <span aria-hidden className={cn('flex h-6 w-11 items-center rounded-full p-0.5', off ? 'bg-[var(--border)]' : 'bg-[var(--success)]')}>
                          <span className={cn('h-5 w-5 rounded-full bg-white shadow transition-transform', !off && 'translate-x-5')} />
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )
      })}

      {editing && <StatusDialog status={editing === 'new' ? null : editing} stages={stages.data ?? []} onClose={() => setEditing(null)} />}
      {turningOff && (
        <ConfirmDialog
          title="Turn off status?"
          confirmLabel="Turn off"
          busy={change.isPending}
          onClose={() => setTurningOff(null)}
          onConfirm={() => change.mutate({ id: turningOff.id, active: false }, { onSuccess: () => setTurningOff(null) })}
        >
          “{turningOff.lead_status}” won’t be offered for new changes. You can turn it on again here.
        </ConfirmDialog>
      )}
    </SetupPage>
  )
}

function StatusDialog({ status, stages, onClose }: { status: CrmLeadStatus | null; stages: CrmLeadStageType[]; onClose: () => void }) {
  const [name, setName] = useState(status?.lead_status ?? '')
  const [color, setColor] = useState(status?.color || PALETTE[3])
  const [sequence, setSequence] = useState(String(status?.sequence ?? 1))
  const [stageId, setStageId] = useState(status?.stage_id ?? stages[0]?.id ?? '')
  const save = useSetupAction(
    () => {
      const input = { name: name.trim(), color, sequence: Number(sequence) || 1, stageId }
      return status ? updateStatus(status.id, input) : createStatus(input)
    },
    status ? 'Status updated' : 'Status added',
    REFRESH,
  )
  const close = () => !save.isPending && onClose()

  function submit(e: FormEvent) {
    e.preventDefault()
    if (name.trim() && stageId && !save.isPending) save.mutate(undefined, { onSuccess: onClose })
  }

  return (
    <Dialog open onClose={close} className="sm:max-w-md">
      <Dialog.Header>
        <Dialog.Title>{status ? 'Edit status' : 'Add status'}</Dialog.Title>
        <Dialog.CloseButton onClose={close} />
      </Dialog.Header>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <Dialog.Body className="space-y-4">
          <Field label="Name *">
            <Input value={name} onChange={(e) => setName(e.target.value)} className="h-11 rounded-2xl" />
          </Field>
          <ChoiceField label="Stage" value={stageId} options={stages.map((s) => ({ value: s.id, label: s.lead_stage }))} onChange={setStageId} />
          <Field label="Order" hint="Lower numbers come first.">
            <Input type="number" inputMode="numeric" min="1" value={sequence} onChange={(e) => setSequence(e.target.value)} className="h-11 rounded-2xl" />
          </Field>
          <Field label="Colour">
            <ColorPicker value={color} onChange={setColor} />
          </Field>
        </Dialog.Body>
        <Dialog.Footer>
          <Button type="submit" className="w-full justify-center" disabled={!name.trim() || !stageId || save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </Dialog.Footer>
      </form>
    </Dialog>
  )
}
