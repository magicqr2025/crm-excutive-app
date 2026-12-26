import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, ChevronDown, Users } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { Avatar } from '@/components/ui/Avatar'
import { useLeadStageTypes, useLeadStatuses } from '@/api/queries'
import { fetchPipelineLeads } from '@/api/pipelineReportsApi'
import { cn } from '@/lib/utils'
import { usePipelineAgents } from '../admin/pipelineQueries'
import { pipelineNumbers } from './performanceData'

/**
 * Admin summary at the top of a pipeline's leads: how far its leads have got, and who holds them.
 * It always describes the whole pipeline, whatever the list below is filtered to.
 */
export function PipelineOverview({
  pipelineId,
  selectedStaffId,
  onPickStaff,
  onPickNotStarted,
}: {
  pipelineId: string
  selectedStaffId: string
  onPickStaff: (staffId: string) => void
  onPickNotStarted: (newStageId: string) => void
}) {
  const leads = useQuery({ queryKey: ['pipeline-overview-leads', pipelineId], queryFn: () => fetchPipelineLeads(pipelineId) })
  const agents = usePipelineAgents(pipelineId)
  const stages = useLeadStageTypes()
  const statuses = useLeadStatuses()
  const [pickingStaff, setPickingStaff] = useState(false)

  const ready = !!leads.data && !!stages.data && !!statuses.data
  const numbers = ready
    ? pipelineNumbers([pipelineId], leads.data!, statuses.data!, stages.data!, [], { staffId: '', stageId: '', statusId: '', from: '', to: '' }).get(pipelineId)!
    : null
  const newStageId = stages.data?.find((s) => s.lead_stage.trim().toLowerCase() === 'new')?.id

  if (leads.isError || agents.isError) return null
  const picked = agents.data?.find((a) => a.agent_id === selectedStaffId)

  return (
    <div className="space-y-2.5">
      <dl className="grid grid-cols-3 divide-x divide-[var(--border)] rounded-3xl bg-[var(--surface)] py-2 shadow-sm ring-1 ring-[var(--border)]">
        {[
          { label: 'Not started', value: numbers?.notStarted, color: 'var(--error)', pick: newStageId && numbers?.notStarted ? () => onPickNotStarted(newStageId) : undefined },
          { label: 'In progress', value: numbers?.inProgress, color: 'var(--accent)' },
          { label: 'Closed', value: numbers?.closed, color: 'var(--success)' },
        ].map((s) => {
          const body = (
            <>
              <dd className="text-[19px] font-bold tabular-nums leading-none" style={{ color: s.color }}>
                {s.value ?? '…'}
              </dd>
              <dt className="mt-1 text-[11.5px] font-medium text-[var(--text-h)]">{s.label}</dt>
            </>
          )
          return s.pick ? (
            <button key={s.label} type="button" onClick={s.pick} title="Show these leads" className="min-w-0 px-1 text-center">
              {body}
            </button>
          ) : (
            <div key={s.label} className="min-w-0 px-1 text-center">
              {body}
            </div>
          )
        })}
      </dl>

      {(agents.data?.length ?? 0) > 0 && (
        <button type="button" onClick={() => setPickingStaff(true)} className={cn('flex h-11 w-full items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold ring-1', picked ? 'bg-[var(--accent-bg)] text-[var(--accent-strong)] ring-[var(--accent-border)]' : 'bg-[var(--surface)] text-[var(--text-h)] ring-[var(--border)]')}>
          <Users size={16} aria-hidden className="shrink-0" />
          <span className="min-w-0 flex-1 truncate text-left">{picked ? picked.agent_name || 'Unnamed' : `All staff (${agents.data!.length})`}</span>
          <ChevronDown size={15} aria-hidden className="shrink-0 text-[var(--text-muted)]" />
        </button>
      )}

      {pickingStaff && (
        <Dialog open variant="sheet" onClose={() => setPickingStaff(false)}>
          <Dialog.Header>
            <Dialog.Title>Leads by staff</Dialog.Title>
            <Dialog.CloseButton onClose={() => setPickingStaff(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-1">
            {[undefined, ...(agents.data ?? [])].map((agent) => {
              const id = agent?.agent_id ?? ''
              const name = agent ? agent.agent_name || 'Unnamed' : 'All staff'
              // Anyone not in the list (e.g. Unassigned from the filters) leaves "All staff" unticked.
              const on = selectedStaffId === id
              const tag = agent?.is_member === false ? 'Not in pipeline' : agent?.is_inactive ? 'Inactive' : null
              return (
                <button
                  key={id || 'all'}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    onPickStaff(id)
                    setPickingStaff(false)
                  }}
                  className={cn('flex min-h-14 w-full items-center gap-2.5 rounded-2xl px-3 text-left', on ? 'bg-[var(--accent-bg)]' : 'hover:bg-[var(--surface-hover)]')}
                >
                  <Avatar name={name} size={34} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-[var(--text-h)]">{name}</span>
                    {agent && (
                      <span className="block text-[12px] text-[var(--text-muted)]">
                        {agent.total} leads{agent.uncontacted !== undefined ? ` · ${agent.uncontacted} new` : ''}
                        {tag && <span className="font-medium text-[var(--error)]"> · {tag}</span>}
                      </span>
                    )}
                  </span>
                  {on && <Check size={16} aria-hidden className="shrink-0 text-[var(--accent-strong)]" />}
                </button>
              )
            })}
          </Dialog.Body>
        </Dialog>
      )}
    </div>
  )
}
