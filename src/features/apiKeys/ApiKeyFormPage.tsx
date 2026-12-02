import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy } from 'lucide-react'
import { API_KEYS_KEY, createApiKey, fetchApiKeys, updateApiKey, type ApiKey, type ApiKeyPatch, type ApiKeyPurpose } from '@/api/apiKeysApi'
import { useLeadStatuses, useMyLeadCampaigns } from '@/api/queries'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { usePipeline } from '@/features/campaigns/admin/pipelineQueries'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { SaveBar, Section, TeamHeader } from '@/features/team/teamParts'
import { useTeam } from '@/features/team/teamQueries'
import { SELECT_CLASSES, errorText, staffName } from '@/features/team/teamUtils'
import { ApiError } from '@/lib/apiClient'
import { describeRouting, normalizeOrigin, PURPOSES, purposeOf, usageExample } from './apiKeyUi'
import { RevealKeyDialog } from './RevealKeyDialog'

const BACK = '/admin/api-keys'

/** Admin: make a key, or change one. */
export function ApiKeyFormPage() {
  const { keyId } = useParams()
  const navigate = useNavigate()
  // An edit starts from a fresh read and is not refreshed while being filled in.
  const keys = useQuery({
    queryKey: ['api-key-edit', keyId],
    queryFn: fetchApiKeys,
    enabled: Boolean(keyId),
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
  })
  const saved = keys.data?.find((k) => k.id === keyId)
  const ready = !keyId || (keys.isFetchedAfterMount && saved && saved.is_active)

  if (ready) return <Form key={keyId ?? 'new'} saved={keyId ? saved! : null} />
  return (
    <div className="flex h-full flex-col">
      <TeamHeader title="Edit API key" backTo={BACK} />
      {keys.isError ? (
        <p role="alert" className="px-4 py-10 text-center text-[13px] text-[var(--error)]">
          {errorText(keys.error)}
        </p>
      ) : !keys.isFetchedAfterMount ? (
        <PageLoader />
      ) : (
        <p className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">{saved ? 'This key has been revoked, so it can no longer be changed.' : 'This key no longer exists.'}</p>
      )}
      <div className="px-4 pb-6 text-center">
        <Button variant="secondary" onClick={() => navigate(BACK)}>
          Back to API keys
        </Button>
      </div>
    </div>
  )
}

function Form({ saved }: { saved: ApiKey | null }) {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const pipelines = useMyLeadCampaigns()
  const statuses = useLeadStatuses()
  const team = useTeam()

  const [start] = useState(() => ({
    purpose: (saved?.purpose ?? 'leads') as ApiKeyPurpose,
    name: saved?.name ?? '',
    origin: saved?.allowed_origin ?? '',
    pipelineId: saved?.default_campaign_id ?? '',
    statusId: saved?.default_status_id ?? '',
    staffId: saved?.default_staff_id ?? '',
  }))
  const [purpose, setPurpose] = useState(start.purpose)
  const [name, setName] = useState(start.name)
  const [origin, setOrigin] = useState(start.origin)
  const [pipelineId, setPipelineId] = useState(start.pipelineId)
  const [statusId, setStatusId] = useState(start.statusId)
  const [staffId, setStaffId] = useState(start.staffId)
  const [showProblems, setShowProblems] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [leaving, setLeaving] = useState(false)
  /** The new key's secret, kept only while its box is open. */
  const [secret, setSecret] = useState<string | null>(null)

  const picked = usePipeline(pipelineId)
  const usesRouting = purpose === 'leads'
  const info = purposeOf(purpose)
  const normalized = normalizeOrigin(origin)
  const problems = {
    name: name.trim() ? undefined : 'Enter a name.',
    origin: normalized === undefined ? 'Enter a website like https://app.example.com' : undefined,
  }
  const firstProblem = problems.name ?? problems.origin
  const dirty =
    name.trim() !== start.name ||
    (normalized ?? '') !== (normalizeOrigin(start.origin) ?? '') ||
    (usesRouting && (pipelineId !== start.pipelineId || statusId !== start.statusId || staffId !== start.staffId)) ||
    (!saved && purpose !== start.purpose)

  // With a pipeline picked, only its staff can be chosen. The server enforces the same rule.
  const activeStaff = (team.data ?? []).filter((m) => m.status === '1')
  const agentIds = pipelineId && picked.data ? picked.data.agent_ids : null
  const staffChoices = agentIds ? activeStaff.filter((m) => agentIds.includes(m.user_id)) : activeStaff
  const staffInvalid = Boolean(staffId) && agentIds !== null && !agentIds.includes(staffId)

  function changePipeline(next: string) {
    setPipelineId(next)
    // The staff list for the new pipeline isn't known yet: the choice is checked again once it is.
    if (!next) return
    setStaffId((s) => (s && start.pipelineId === next && start.staffId === s ? s : ''))
  }

  function review() {
    setShowProblems(true)
    if (firstProblem) return
    if (saved) return void save()
    setConfirming(true)
  }

  async function save() {
    setBusy(true)
    try {
      if (saved) {
        const patch: ApiKeyPatch = {
          ...(name.trim() !== start.name ? { name: name.trim() } : {}),
          ...((normalized ?? '') !== (normalizeOrigin(start.origin) ?? '') ? { allowed_origin: normalized ?? null } : {}),
          ...(usesRouting && pipelineId !== start.pipelineId ? { default_campaign_id: pipelineId || null } : {}),
          ...(usesRouting && statusId !== start.statusId ? { default_status_id: statusId || null } : {}),
          ...(usesRouting && staffId !== start.staffId ? { default_staff_id: staffId || null } : {}),
        }
        if (Object.keys(patch).length === 0) return navigate(BACK)
        await updateApiKey(saved.id, patch)
        void queryClient.invalidateQueries({ queryKey: API_KEYS_KEY })
        toast.show({ title: 'API key saved', tone: 'success' })
        return navigate(BACK, { replace: true })
      }
      const before = new Set((queryClient.getQueryData<ApiKey[]>(API_KEYS_KEY) ?? []).map((k) => k.id))
      try {
        const issued = await createApiKey({
          name: name.trim(),
          purpose,
          allowed_origin: normalized ?? null,
          default_campaign_id: usesRouting ? pipelineId || null : null,
          default_status_id: usesRouting ? statusId || null : null,
          default_staff_id: usesRouting ? staffId || null : null,
        })
        void queryClient.invalidateQueries({ queryKey: API_KEYS_KEY })
        setConfirming(false)
        setSecret(issued.key)
      } catch (err) {
        const refused = err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 408
        if (refused) throw err
        // No clear answer: the key may exist without its secret having reached this screen.
        const now = await fetchApiKeys().catch(() => null)
        void queryClient.invalidateQueries({ queryKey: API_KEYS_KEY })
        if (now?.some((k) => !before.has(k.id) && k.name === name.trim() && k.purpose === purpose)) {
          toast.show({ title: `${name.trim()} was made, but its key didn't reach you. Use Regenerate on it to get a key you can copy.`, tone: 'error' })
          return navigate(BACK, { replace: true })
        }
        throw err
      }
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      setConfirming(false)
    } finally {
      setBusy(false)
    }
  }

  const example = usageExample(purpose)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <TeamHeader title={saved ? 'Edit API key' : 'New API key'} subtitle="Let other software talk to this business." backTo={BACK} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          <Section title="Key" hint={saved ? 'What it is for is fixed once the key is made.' : 'A key only works for the one thing it is made for.'}>
            <Field label="Make a key for">
              <select value={purpose} disabled={Boolean(saved)} onChange={(e) => setPurpose(e.target.value as ApiKeyPurpose)} className={SELECT_CLASSES}>
                {PURPOSES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Name *" hint={usesRouting ? `Shown on every lead this key makes, for example “${info.nameExample}”.` : `For example “${info.nameExample}”.`} error={showProblems ? problems.name : undefined}>
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={info.nameExample} className="h-11" />
            </Field>
            <Field
              label="Allowed website"
              hint="Optional. Only if a website will call this from a browser, for example https://app.example.com. Leave it empty for server-to-server use: a browser on any other website is blocked."
              error={showProblems ? problems.origin : undefined}
            >
              <Input inputMode="url" autoCapitalize="off" value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="https://app.example.com" maxLength={255} className="h-11" />
            </Field>
            {typeof normalized === 'string' && normalized !== origin.trim() && <p className="text-[12px] text-[var(--text-muted)]">It will be saved as {normalized}.</p>}
          </Section>

          {usesRouting && (
            <Section title="Where leads go" hint="The sender never chooses these: they come from the key.">
              <Field label="Pipeline">
                <select value={pipelineId} onChange={(e) => changePipeline(e.target.value)} className={SELECT_CLASSES}>
                  <option value="">No pipeline</option>
                  {(pipelines.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Lead status">
                <select value={statusId} onChange={(e) => setStatusId(e.target.value)} className={SELECT_CLASSES}>
                  <option value="">Fresh (default)</option>
                  {(statuses.data ?? [])
                    .filter((s) => s.status !== '0')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.lead_status}
                      </option>
                    ))}
                </select>
              </Field>
              <Field
                label="Assign to"
                hint={pipelineId && picked.isLoading ? 'Loading the pipeline’s staff…' : undefined}
                error={staffInvalid ? 'This person is not on the chosen pipeline. Pick someone else, or Automatic.' : undefined}
              >
                <select value={staffId} onChange={(e) => setStaffId(e.target.value)} className={SELECT_CLASSES}>
                  <option value="">{pipelineId ? 'Automatic (the pipeline’s rule)' : 'Automatic (shared pool)'}</option>
                  {staffChoices.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {staffName(m)}
                    </option>
                  ))}
                  {staffId && !staffChoices.some((m) => m.user_id === staffId) && <option value={staffId}>Someone not available</option>}
                </select>
              </Field>
              <p className="rounded-lg bg-[var(--surface-hover)] px-3 py-2 text-[12.5px] text-[var(--text)]">{describeRouting(Boolean(pipelineId), Boolean(staffId))}</p>
            </Section>
          )}

          <Section title="What the other software sends" hint="A ready request to copy.">
            <p className="text-[12.5px] text-[var(--text-muted)]">{example.text}</p>
            <Snippet label="Copy request" text={example.payload} />
            <Snippet label="Copy curl" text={example.curl} />
          </Section>
        </div>
      </div>

      <SaveBar note={showProblems && firstProblem ? <span className="text-[var(--error)]">{firstProblem}</span> : saved ? (dirty ? 'You have unsaved changes.' : 'No changes yet.') : 'You see the key once, after it is made.'}>
        <Button variant="secondary" onClick={() => (dirty ? setLeaving(true) : navigate(BACK))} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={review} disabled={busy || staffInvalid || (Boolean(saved) && !dirty)}>
          {busy ? 'Saving…' : saved ? 'Save changes' : 'Review and make key'}
        </Button>
      </SaveBar>

      {confirming && (
        <ConfirmDialog title="Make this key?" confirmLabel="Make key" busy={busy} onConfirm={() => void save()} onClose={() => setConfirming(false)}>
          <div className="space-y-2">
            <p>
              <span className="font-semibold">{name.trim()}</span> · {info.badge}
            </p>
            <p>Next you see the key once. Anyone who has it can use it, until you revoke it.</p>
          </div>
        </ConfirmDialog>
      )}
      {leaving && (
        <ConfirmDialog title="Discard your changes?" confirmLabel="Discard" busy={false} onConfirm={() => navigate(BACK)} onClose={() => setLeaving(false)}>
          <p>What you entered will be lost.</p>
        </ConfirmDialog>
      )}
      {secret !== null && <RevealKeyDialog secret={secret} title="Copy your API key" onClose={() => navigate(BACK, { replace: true })} />}
    </div>
  )
}

function Snippet({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }
  return (
    <div className="space-y-1.5">
      <pre className="overflow-x-auto whitespace-pre rounded-lg bg-[var(--surface-hover)] p-2.5 text-[12px] leading-relaxed text-[var(--text-h)]">{text}</pre>
      <Button type="button" size="sm" variant="secondary" onClick={() => void copy()}>
        {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : label}
      </Button>
    </div>
  )
}
