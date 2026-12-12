import { useToast } from '@/components/ui/useToast'
import type { Pipeline } from '@/api/pipelineApi'
import { usePipelines, useSetPipelineAgent } from '@/features/campaigns/admin/pipelineQueries'
import { ToggleRow } from './teamParts'
import { errorText } from './teamUtils'

/**
 * Staff edit page: the pipelines this person is on, each with its "gets new leads" switch. Each switch
 * saves at once. `blocked` says why none of them can deliver a lead right now; the list is then greyed.
 */
export function StaffPipelines({ staffId, blocked }: { staffId: string; blocked: string | null }) {
  const { data, isLoading, isError } = usePipelines()
  const mine = (data ?? []).filter((p) => p.agent_ids.includes(staffId))
  const on = blocked ? 0 : mine.filter((p) => !p.disabled_agent_ids?.includes(staffId)).length

  if (isLoading || isError) return null

  return (
    <div className="rounded-xl border border-[var(--border)]">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-[var(--border)] px-3 py-2.5">
        <p className="text-[13.5px] font-semibold text-[var(--text-h)]">Pipelines</p>
        {mine.length > 0 && (
          <p className="text-[12px] text-[var(--text-muted)]">
            Getting new leads from {on} of {mine.length}
          </p>
        )}
      </div>
      {mine.length === 0 ? (
        <p className="px-3 py-3 text-[12.5px] text-[var(--text-muted)]">Not added to any pipeline yet.</p>
      ) : (
        <>
          {blocked && <p className="border-b border-[var(--border)] px-3 py-2 text-[12.5px] text-[var(--error)]">{blocked}</p>}
          <div className="divide-y divide-[var(--border)]">
            {mine.map((p) => (
              <PipelineRow key={p.id} pipeline={p} staffId={staffId} blocked={blocked !== null} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function PipelineRow({ pipeline, staffId, blocked }: { pipeline: Pipeline; staffId: string; blocked: boolean }) {
  const setEnabled = useSetPipelineAgent(pipeline.id)
  const toast = useToast()
  const enabled = !blocked && !pipeline.disabled_agent_ids?.includes(staffId)

  function toggle(next: boolean) {
    setEnabled.mutate(
      { userId: staffId, enabled: next },
      {
        onSuccess: () => toast.show({ title: next ? `Getting new leads from ${pipeline.name}` : `No new leads from ${pipeline.name}`, tone: 'success' }),
        onError: (err) => toast.show({ title: errorText(err), tone: 'error' }),
      },
    )
  }

  return <ToggleRow title={pipeline.name} text={enabled ? 'On' : 'Off'} checked={enabled} onChange={toggle} disabled={blocked || setEnabled.isPending} />
}
