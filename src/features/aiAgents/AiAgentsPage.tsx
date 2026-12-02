import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Bot, GraduationCap, Pencil, Plus } from 'lucide-react'
import { AI_AGENTS_KEY, fetchAiAgents, updateAiAgent, type AiAgent } from '@/api/aiAgentsApi'
import { AI_CONNECTION_KEY, fetchAiConnection } from '@/api/aiSettingsApi'
import { useLeadStageTypes } from '@/api/queries'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { TeamHeader, ToggleRow } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'
import { LIMITS } from './agentUi'

/** Admin: the AI agents that can answer customers on WhatsApp, with an on/off switch each. */
export function AiAgentsPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const agents = useQuery({ queryKey: [...AI_AGENTS_KEY, businessId], queryFn: fetchAiAgents })
  const connection = useQuery({ queryKey: [...AI_CONNECTION_KEY, businessId], queryFn: fetchAiConnection })
  const stages = useLeadStageTypes()
  const [switchingOn, setSwitchingOn] = useState<AiAgent | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const stageName = (id: string) => stages.data?.find((s) => s.id === id)?.lead_stage ?? 'a stage'
  const refresh = () => queryClient.invalidateQueries({ queryKey: AI_AGENTS_KEY })

  async function setActive(a: AiAgent, active: boolean) {
    setBusyId(a.id)
    try {
      // Only the switch is sent, so nothing else about the agent can be changed or lost.
      await updateAiAgent(a.id, { is_active: active })
      await refresh()
      toast.show({ title: active ? `${a.name} is on` : `${a.name} is off`, tone: 'success' })
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      void refresh()
    } finally {
      setBusyId(null)
      setSwitchingOn(null)
    }
  }

  const list = agents.data ?? []
  return (
    <div className="flex h-full flex-col">
      <TeamHeader title="AI agents" subtitle="Assistants that answer customers on WhatsApp." backTo="/admin" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          <p className="text-[12.5px] text-[var(--text-muted)]">
            An agent learns your business from what you write, then replies to customers in your name, on your own AI account. It hands the chat to your team when it can’t help. An agent only answers chats it has been given, and nothing is sent until you switch it on.
          </p>
          {connection.data && !connection.data.configured && (
            <p className="flex items-start gap-2 rounded-2xl bg-[var(--warning-bg)] px-4 py-3 text-[12.5px] text-[var(--text-h)]">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <span>
                No AI model is connected, so agents can’t answer.{' '}
                <Link to="/admin/ai" className="font-semibold underline">
                  Connect one in Admin → AI models
                </Link>
                .
              </span>
            </p>
          )}
          <Button size="sm" onClick={() => navigate('/admin/ai/agents/new')} className="self-start">
            <Plus size={14} /> New agent
          </Button>

          {agents.isLoading ? (
            <PageLoader />
          ) : agents.isError && !agents.data ? (
            <div className="space-y-3 py-10 text-center">
              <p role="alert" className="text-[13px] text-[var(--error)]">
                {errorText(agents.error)}
              </p>
              <Button variant="secondary" size="sm" onClick={() => void agents.refetch()}>
                Try again
              </Button>
            </div>
          ) : list.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[var(--border)] px-4 py-10 text-center">
              <Bot size={22} className="text-[var(--text-muted)]" />
              <p className="text-[14px] font-semibold text-[var(--text-h)]">No AI agents yet</p>
              <p className="max-w-sm text-[12.5px] text-[var(--text-muted)]">Create one, write what your business sells and how it should talk, and try it in the test chat before any customer sees it.</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {list.map((a) => {
                const pct = Math.min(100, Math.round((a.size / (a.size_limit || LIMITS.total)) * 100))
                const works = a.stage_ids.length === 0 ? 'Every stage' : a.stage_ids.map(stageName).join(', ')
                return (
                  <li key={a.id} className="rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]">
                    <div className="flex items-start gap-2.5 px-3 pt-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white">
                        <Bot size={17} aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-[14.5px] font-semibold text-[var(--text-h)]">{a.name}</p>
                        <p className="line-clamp-2 break-words text-[12.5px] text-[var(--text-muted)]">{a.description || a.instructions}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2">
                      {a.is_active ? <Badge tone="success">On</Badge> : <Badge tone="neutral">Off</Badge>}
                      <Badge tone="neutral">
                        {a.products.length} product{a.products.length === 1 ? '' : 's'}
                      </Badge>
                      {(a.corrections_count ?? 0) > 0 && (
                        <Badge tone="accent">
                          <GraduationCap size={11} /> {a.corrections_count} taught
                        </Badge>
                      )}
                    </div>
                    <p className="break-words px-3 pt-2 text-[12px] text-[var(--text-muted)]">
                      Works in: {works}. {a.size.toLocaleString()} characters ({pct}% of the limit).
                    </p>
                    <ToggleRow
                      title="Answers customers"
                      text={a.is_active ? 'On. It replies on the chats it has been given.' : 'Off. It stays silent.'}
                      checked={a.is_active}
                      disabled={busyId === a.id}
                      onChange={(on) => (on ? setSwitchingOn(a) : void setActive(a, false))}
                    />
                    <div className="px-3 pb-3">
                      <Button size="sm" variant="secondary" onClick={() => navigate(`/admin/ai/agents/${a.id}`)}>
                        <Pencil size={13} /> Open and test
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      {switchingOn && (
        <ConfirmDialog title={`Switch on “${switchingOn.name}”?`} confirmLabel="Switch on" busy={busyId === switchingOn.id} onConfirm={() => void setActive(switchingOn, true)} onClose={() => setSwitchingOn(null)}>
          <div className="space-y-2">
            <p>From the customer’s next message, this agent writes the replies on every WhatsApp chat it has been given, in your name. Customers see what it says, and your own AI account is charged.</p>
            <p>Have you tried it in the test chat? You can switch it off at any time. A chat it was answering then stays quiet until your team takes it.</p>
          </div>
        </ConfirmDialog>
      )}
    </div>
  )
}
