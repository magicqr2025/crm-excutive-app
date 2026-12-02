import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { KeyRound, Plus } from 'lucide-react'
import { API_KEYS_KEY, fetchApiKeys, type ApiKey } from '@/api/apiKeysApi'
import { useMyLeadCampaigns } from '@/api/queries'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { TeamHeader } from '@/features/team/teamParts'
import { useTeam } from '@/features/team/teamQueries'
import { errorText, staffName } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { purposeOf } from './apiKeyUi'
import { RegenerateKeyDialog, RevokeKeyDialog } from './KeyActionDialogs'
import { RevealKeyDialog } from './RevealKeyDialog'

/** Admin: the keys other software uses to talk to this business. */
export function ApiKeysPage() {
  const navigate = useNavigate()
  const keys = useQuery({ queryKey: API_KEYS_KEY, queryFn: fetchApiKeys })
  const pipelines = useMyLeadCampaigns()
  const team = useTeam()
  const [regenerating, setRegenerating] = useState<ApiKey | null>(null)
  const [revoking, setRevoking] = useState<ApiKey | null>(null)
  // The new secret, kept only while its box is open.
  const [secret, setSecret] = useState<string | null>(null)

  const pipelineName = (id: string | null) => (id ? (pipelines.data?.find((p) => p.id === id)?.name ?? `Pipeline ${id}`) : 'none')
  const staffLabel = (id: string | null) => {
    if (!id) return 'automatic'
    const member = team.data?.find((m) => m.user_id === id)
    return member ? staffName(member) : `Staff ${id}`
  }

  return (
    <div className="flex h-full flex-col">
      <TeamHeader
        title="API Keys"
        subtitle="Let other software talk to this business."
        backTo="/admin"
        action={
          <Button size="sm" onClick={() => navigate('/admin/api-keys/new')}>
            <Plus size={14} /> New key
          </Button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          <p className="px-1 text-[12.5px] text-[var(--text-muted)]">
            A key works only for what it was made for: Leads, Tickets, Workflows or WhatsApp bots. Anyone who has a key can use it, so keep it in the other software's server settings only.
          </p>
          {keys.isLoading ? (
            <PageLoader />
          ) : keys.isError && !keys.data ? (
            <div className="space-y-3 py-10 text-center">
              <p role="alert" className="text-[13px] text-[var(--error)]">
                {errorText(keys.error)}
              </p>
              <Button variant="secondary" size="sm" onClick={() => void keys.refetch()}>
                Try again
              </Button>
            </div>
          ) : (keys.data ?? []).length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center text-[13px] text-[var(--text-muted)]">
              <KeyRound size={24} aria-hidden />
              <p>No API keys yet. Make one so another system can send leads, work with tickets, or start workflows and WhatsApp bots.</p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {(keys.data ?? []).map((key) => {
                const purpose = purposeOf(key.purpose)
                return (
                  <li key={key.id} className={`rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)] ${key.is_active ? '' : 'opacity-65'}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="min-w-0 break-words text-[14.5px] font-semibold text-[var(--text-h)]">{key.name}</p>
                      <Badge tone={purpose.tone}>{purpose.badge}</Badge>
                      <Badge tone={key.is_active ? 'success' : 'neutral'}>{key.is_active ? 'Active' : 'Revoked'}</Badge>
                    </div>
                    <p className="mt-1 break-all font-mono text-[12px] text-[var(--text-muted)]">{key.key_prefix}…</p>
                    <dl className="mt-1.5 space-y-0.5 text-[12.5px] text-[var(--text)]">
                      {key.purpose === 'leads' && (
                        <div>
                          Pipeline: {pipelineName(key.default_campaign_id)} · Staff: {staffLabel(key.default_staff_id)}
                        </div>
                      )}
                      {key.allowed_origin && <div className="break-all">Website: {key.allowed_origin}</div>}
                      <div className="text-[var(--text-muted)]">
                        Last used: {key.last_used_at ? formatDateTime(key.last_used_at) : 'never'} · Made {formatDateTime(key.created_at)}
                      </div>
                    </dl>
                    {key.is_active && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" onClick={() => navigate(`/admin/api-keys/${key.id}/edit`)}>
                          Edit
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => setRegenerating(key)}>
                          Regenerate
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => setRevoking(key)}>
                          Revoke
                        </Button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      {regenerating && (
        <RegenerateKeyDialog
          key={regenerating.id}
          target={regenerating}
          onClose={() => setRegenerating(null)}
          onIssued={(issued) => {
            setRegenerating(null)
            setSecret(issued)
          }}
        />
      )}
      {revoking && <RevokeKeyDialog key={revoking.id} target={revoking} onClose={() => setRevoking(null)} />}
      {secret !== null && <RevealKeyDialog secret={secret} title="Copy your new API key" onClose={() => setSecret(null)} />}
    </div>
  )
}
