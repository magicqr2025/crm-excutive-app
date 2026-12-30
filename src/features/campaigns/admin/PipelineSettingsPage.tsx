import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CalendarDays, CheckCircle2, Copy, Flag, List, MoreVertical, Pencil, PhoneCall, Shuffle, UserCog, Users, XCircle, type LucideIcon } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import type { PipelineAgent } from '@/api/pipelineApi'
import { formatDate } from '@/lib/dateFormat'
import { useSetStaffAvailability, useTeam } from '@/features/team/teamQueries'
import { errorText, staffName } from '@/features/team/teamUtils'
import { DISTRIBUTIONS, PRIORITIES, activeMembers, offDetails, routingSentence } from './pipelineText'
import { usePipeline, usePipelineAgents, useSetPipelineAgent } from './pipelineQueries'
import { useAuthStore } from '@/store/useAuthStore'

function Fact({ icon: Icon, label, value, wide }: { icon: LucideIcon; label: string; value: string; wide?: boolean }) {
  return (
    <div className={`flex min-w-0 items-start gap-2.5 rounded-2xl bg-[var(--surface-hover)] p-2.5 ${wide ? 'col-span-2' : ''}`}>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--accent-strong)]">
        <Icon size={15} aria-hidden />
      </span>
      <div className="min-w-0">
        <dt className="text-[11.5px] text-[var(--text-muted)]">{label}</dt>
        <dd className="break-words text-[13.5px] font-semibold leading-snug text-[var(--text-h)]">{value}</dd>
      </div>
    </div>
  )
}

const CARD = 'rounded-3xl bg-[var(--surface)] p-4 shadow-sm ring-1 ring-[var(--border)]'
const ROUND = 'flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--surface)] text-[13.5px] font-semibold text-[var(--text-h)] ring-1 ring-[var(--border)]'

export function PipelineSettingsPage() {
  const { campaignId = '' } = useParams<{ campaignId: string }>()
  const navigate = useNavigate()
  const pipeline = usePipeline(campaignId)
  const agents = usePipelineAgents(campaignId)
  const team = useTeam()
  const data = pipeline.data
  const [showDetails, setShowDetails] = useState(false)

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
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--bg)]">
      <PageHeader title="Pipeline settings" />
      {pipeline.isLoading ? (
        <PageLoader />
      ) : !data ? (
        <p className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">{pipeline.error ? errorText(pipeline.error) : 'Pipeline not found.'}</p>
      ) : (
        <div className="mx-auto grid w-full max-w-5xl gap-3 p-3 pb-10 sm:p-4 lg:grid-cols-2 lg:items-start">
          <div className="space-y-3">
            <section className={CARD}>
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="break-words text-[18px] font-bold leading-snug text-[var(--text-h)]">{data.name}</h2>
                  <p className="text-[12.5px] text-[var(--text-muted)]">
                    {data.lead_count.toLocaleString('en-IN')} lead{data.lead_count === 1 ? '' : 's'}
                  </p>
                </div>
                <button type="button" onClick={() => navigate(`/campaigns/${campaignId}/edit`)} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-[13px] font-semibold text-white shadow-sm">
                  <Pencil size={14} aria-hidden /> Edit
                </button>
                <button type="button" onClick={() => setShowDetails(true)} aria-label="Pipeline details" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-h)] ring-1 ring-[var(--border)]">
                  <MoreVertical size={17} />
                </button>
              </div>
              {/* Only what matters day to day; the rest is behind the three dots. */}
              <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--border)] pt-3 text-[13px] font-medium text-[var(--text-h)]">
                <span className="flex w-full min-w-0 items-start gap-1.5">
                  <Users size={15} aria-label="Staff" className="mt-0.5 shrink-0 text-[var(--accent-strong)]" />
                  <span className="min-w-0 break-words">{agents.isLoading ? '…' : staffNames.length ? staffNames.join(', ') : 'No staff yet'}</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <Shuffle size={15} aria-label="Lead distribution" className="shrink-0 text-[var(--accent-strong)]" />
                  {mode?.label ?? data.distribution_mode}
                </span>
              </p>
            </section>
            <div className="flex gap-2">
              <button type="button" className={ROUND} onClick={() => navigate(`/campaigns/${campaignId}/leads`)}>
                <List size={16} aria-hidden /> View leads
              </button>
              <button type="button" className={ROUND} onClick={() => navigate(`/campaigns/${campaignId}/call-logs`)}>
                <PhoneCall size={16} aria-hidden /> Call logs
              </button>
            </div>
          </div>

          <section className={`${CARD} space-y-3`}>
            <div>
              <h2 className="text-[15px] font-bold text-[var(--text-h)]">Who gets new leads</h2>
              <p className="text-[12.5px] text-[var(--text-muted)]">Old leads stay with the same person.</p>
            </div>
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
          </section>
        </div>
      )}
      {data && showDetails && (
        <Dialog open variant="sheet" onClose={() => setShowDetails(false)}>
          <Dialog.Header>
            <Dialog.Title>Pipeline details</Dialog.Title>
            <Dialog.CloseButton onClose={() => setShowDetails(false)} />
          </Dialog.Header>
          <Dialog.Body>
            <dl className="grid grid-cols-2 gap-2">
              <Fact icon={UserCog} label="Manager" value={data.manager_id ? nameOf(data.manager_id) : 'Not set'} />
              <Fact icon={Flag} label="Priority" value={priority?.label ?? data.priority} />
              <Fact icon={Shuffle} label="Lead distribution" value={mode?.label ?? data.distribution_mode} wide />
              <Fact icon={Users} label="Staff" value={agents.isLoading ? '…' : staffNames.length ? staffNames.join(', ') : 'Nobody yet'} wide />
              <Fact icon={Copy} label="Duplicates" value="Checked across all pipelines; ignored" wide />
              {data.created_at && <Fact icon={CalendarDays} label="Created" value={formatDate(data.created_at)} wide />}
            </dl>
          </Dialog.Body>
        </Dialog>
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
      <ul className="space-y-2">
        {agents.map((agent) => {
          const name = agent.agent_name || 'Unnamed'
          const getting = agent.takes_new_leads !== false
          const needsConfirm = agent.receives_leads === false || agent.on_leave === true
          return (
            <li key={agent.agent_id} className="rounded-2xl p-3 ring-1 ring-[var(--border)]">
              <div className="flex items-center gap-3">
                <Avatar name={name} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-[var(--text-h)]">{name}</p>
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
                    className="h-10 w-24 shrink-0 justify-center rounded-full"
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
