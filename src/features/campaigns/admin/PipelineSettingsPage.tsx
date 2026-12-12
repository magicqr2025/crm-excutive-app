import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CheckCircle2, List, Pencil, PhoneCall, XCircle } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import type { PipelineAgent } from '@/api/pipelineApi'
import { formatDate } from '@/lib/dateFormat'
import { Section, TeamHeader } from '@/features/team/teamParts'
import { useSetStaffAvailability, useTeam } from '@/features/team/teamQueries'
import { errorText, staffName } from '@/features/team/teamUtils'
import { DISTRIBUTIONS, PRIORITIES, activeMembers, offDetails, routingSentence } from './pipelineText'
import { usePipeline, usePipelineAgents, useSetPipelineAgent } from './pipelineQueries'
import { useAuthStore } from '@/store/useAuthStore'

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-[12.5px] text-[var(--text-muted)]">{label}</dt>
      <dd className="min-w-0 break-words text-right text-[13.5px] font-medium text-[var(--text-h)]">{children}</dd>
    </div>
  )
}

export function PipelineSettingsPage() {
  const { campaignId = '' } = useParams<{ campaignId: string }>()
  const navigate = useNavigate()
  const pipeline = usePipeline(campaignId)
  const agents = usePipelineAgents(campaignId)
  const team = useTeam()
  const data = pipeline.data

  const nameOf = (id: string) => {
    const member = team.data?.find((m) => m.user_id === id)
    return member ? staffName(member) : team.isLoading ? '…' : 'Unknown staff'
  }
  // Deactivated people with no leads here aren't listed; the server leaves them out.
  const staffNames = (agents.data ?? [])
    .filter((a) => a.is_member !== false)
    .map((a) => `${a.agent_name || 'Unnamed'}${a.is_inactive ? ' (Inactive)' : ''}`)
  const priority = PRIORITIES.find((p) => p.value === data?.priority)
  const mode = DISTRIBUTIONS.find((d) => d.value === data?.distribution_mode)

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <TeamHeader
        title={data?.name ?? 'Pipeline settings'}
        subtitle="Pipeline settings"
        backTo="/campaigns"
        action={
          data && (
            <Button onClick={() => navigate(`/campaigns/${campaignId}/edit`)}>
              <Pencil size={14} /> Edit
            </Button>
          )
        }
      />
      {pipeline.isLoading ? (
        <PageLoader />
      ) : !data ? (
        <p className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">{pipeline.error ? errorText(pipeline.error) : 'Pipeline not found.'}</p>
      ) : (
        <div className="mx-auto grid w-full max-w-5xl gap-4 px-4 pb-10 pt-4 md:px-6 lg:grid-cols-2 lg:items-start">
          <Section title="About this pipeline" hint="Change these with Edit.">
            <dl className="divide-y divide-[var(--border)]">
              <Fact label="Manager">{data.manager_id ? nameOf(data.manager_id) : 'Not set'}</Fact>
              <Fact label="Priority">{priority?.label ?? data.priority}</Fact>
              <Fact label="Lead distribution">{mode?.label ?? data.distribution_mode}</Fact>
              <Fact label="Staff">{agents.isLoading ? '…' : staffNames.length ? staffNames.join(', ') : 'Nobody yet'}</Fact>
              <Fact label="Leads">{data.lead_count.toLocaleString('en-IN')}</Fact>
              <Fact label="Duplicates">Checked across all pipelines; ignored</Fact>
              {data.created_at && <Fact label="Created">{formatDate(data.created_at)}</Fact>}
            </dl>
            <Button variant="secondary" className="w-full justify-center" onClick={() => navigate(`/campaigns/${campaignId}/leads`)}>
              <List size={15} /> View leads
            </Button>
            <Button variant="secondary" className="w-full justify-center" onClick={() => navigate(`/campaigns/${campaignId}/call-logs`)}>
              <PhoneCall size={15} /> Call logs
            </Button>
          </Section>

          <Section title="Who gets new leads" hint="Old leads stay with the same person.">
            {agents.isLoading ? (
              <PageLoader />
            ) : agents.isError ? (
              <div className="space-y-2 text-center">
                <p className="text-[13px] text-[var(--error)]">{errorText(agents.error)}</p>
                <Button variant="secondary" size="sm" onClick={() => void agents.refetch()}>
                  Try again
                </Button>
              </div>
            ) : (
              <Receiving pipelineId={campaignId} mode={data.distribution_mode} agents={activeMembers(agents.data ?? [])} />
            )}
          </Section>
        </div>
      )}
    </div>
  )
}

// Both buttons act on this pipeline only: turning on someone stopped in their profile switches that back on
// and keeps their other pipelines off. Ending someone's leave is the exception, since leave covers every
// pipeline. Both of those ask first.
function Receiving({ pipelineId, mode, agents }: { pipelineId: string; mode: Parameters<typeof routingSentence>[0]; agents: PipelineAgent[] }) {
  const toast = useToast()
  const setEnabled = useSetPipelineAgent(pipelineId)
  const availability = useSetStaffAvailability()
  const userId = useAuthStore((s) => s.user?.id)
  const { data: team = [] } = useTeam()
  // The person whose "Turn on" is waiting to be confirmed.
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const viewerIsOwner = team.find((m) => m.user_id === userId)?.is_owner === true
  // Only the owner may change the owner's lead settings.
  const isLocked = (staffId: string) => !viewerIsOwner && staffId !== userId && team.some((m) => m.user_id === staffId && m.is_owner)
  const receiving = agents.filter((a) => a.takes_new_leads !== false).length
  const busy = setEnabled.isPending || availability.isPending

  if (agents.length === 0) return <p className="text-[13px] text-[var(--text-muted)]">This pipeline has no staff yet. Add some with Edit.</p>

  const failed = (err: unknown) => toast.show({ title: errorText(err), tone: 'error' })

  async function turnOff(agent: PipelineAgent) {
    try {
      await setEnabled.mutateAsync({ userId: agent.agent_id, enabled: false })
      toast.show({ title: `${agent.agent_name || 'Staff member'} won’t get new leads from this pipeline`, tone: 'success' })
    } catch (err) {
      failed(err)
    }
  }

  async function turnOn(agent: PipelineAgent) {
    try {
      if (agent.receives_leads === false) {
        await setEnabled.mutateAsync({ userId: agent.agent_id, enabled: true, onlyThisPipeline: true })
      } else {
        if (agent.on_leave) await availability.mutateAsync({ userId: agent.agent_id, patch: { on_leave: false } })
        // Also refreshes this list after a leave change.
        await setEnabled.mutateAsync({ userId: agent.agent_id, enabled: true })
      }
      setConfirmId(null)
      toast.show({ title: `${agent.agent_name || 'Staff member'} will get new leads`, tone: 'success' })
    } catch (err) {
      failed(err)
    }
  }

  return (
    <>
      <p className="rounded-xl bg-[var(--accent-bg)] px-3 py-2.5 text-[12.5px] text-[var(--text-h)]">
        <span className="font-semibold">
          {receiving} of {agents.length} getting new leads.
        </span>{' '}
        {routingSentence(mode, receiving)}
      </p>
      <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
        {agents.map((agent) => {
          const name = agent.agent_name || 'Unnamed'
          const getting = agent.takes_new_leads !== false
          const needsConfirm = agent.receives_leads === false || agent.on_leave === true
          return (
            <li key={agent.agent_id} className="p-3">
              <div className="flex items-center gap-3">
                <Avatar name={name} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-[var(--text-h)]">{name}</p>
                  {getting ? (
                    <p className="flex items-center gap-1 text-[12px] font-medium text-[var(--success)]">
                      <CheckCircle2 size={13} className="shrink-0" /> Getting new leads
                    </p>
                  ) : (
                    <>
                      <p className="flex items-center gap-1 text-[12px] font-medium text-[var(--error)]">
                        <XCircle size={13} className="shrink-0" /> Not getting new leads
                      </p>
                      <p className="text-[12px] text-[var(--text-muted)]">{offDetails(agent)}</p>
                    </>
                  )}
                </div>
                {confirmId !== agent.agent_id && (
                  <Button
                    variant={getting ? 'secondary' : 'primary'}
                    className="h-11 w-24 shrink-0 justify-center"
                    disabled={busy || isLocked(agent.agent_id)}
                    onClick={() => void (getting ? turnOff(agent) : needsConfirm ? setConfirmId(agent.agent_id) : turnOn(agent))}
                    aria-label={`Turn ${getting ? 'off' : 'on'} new leads for ${name}`}
                  >
                    {getting ? 'Turn off' : 'Turn on'}
                  </Button>
                )}
              </div>
              {confirmId === agent.agent_id && (
                <div className="mt-3 space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-hover)] p-3">
                  <p className="text-[13px] text-[var(--text-h)]">
                    {agent.receives_leads === false ? (
                      <>
                        {name} will get new leads from <strong>this pipeline only</strong>. Other pipelines stay off.
                        {agent.on_leave ? ' Their leave will end.' : ''}
                      </>
                    ) : (
                      <>
                        {name}’s leave will end, for <strong>all their pipelines</strong>.
                      </>
                    )}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="secondary" className="h-11 justify-center" disabled={busy} onClick={() => setConfirmId(null)}>
                      Cancel
                    </Button>
                    <Button className="h-11 justify-center" disabled={busy} onClick={() => void turnOn(agent)}>
                      Yes, turn on
                    </Button>
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
