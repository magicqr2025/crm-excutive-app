import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Plus, Trash2, X } from 'lucide-react'
import { AI_AGENTS_KEY, aiAgentKey, createAiAgent, fetchAiAgent, fetchAiAgents, updateAiAgent, type AiAgent, type AiAgentInput } from '@/api/aiAgentsApi'
import { AI_CONNECTION_KEY, fetchAiConnection } from '@/api/aiSettingsApi'
import { useLeadStageTypes } from '@/api/queries'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { SaveBar, Section, TeamHeader, ToggleRow } from '@/features/team/teamParts'
import { SELECT_CLASSES, errorText } from '@/features/team/teamUtils'
import { ApiError } from '@/lib/apiClient'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/useAuthStore'
import { AgentCorrections } from './AgentCorrections'
import { AgentTestChat } from './AgentTestChat'
import { DeleteAgentDialog } from './DeleteAgentDialog'
import { agentChanges, agentProblem, agentSize, canTest, cleanAgent, EMPTY_AGENT, inputFromAgent, LANGUAGES, LIMITS, PHRASE_SUGGESTIONS } from './agentUi'

const BACK = '/admin/ai/agents'
const box = 'rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]'

/** Admin: write an AI agent, try it in the test chat, teach it, then switch it on. */
export function AgentFormPage() {
  const { agentId } = useParams()
  const navigate = useNavigate()
  // An edit starts from a fresh read, and is not replaced while it is being filled in.
  const query = useQuery({ queryKey: aiAgentKey(agentId ?? ''), queryFn: () => fetchAiAgent(agentId!), enabled: Boolean(agentId), refetchOnMount: 'always', refetchOnWindowFocus: false, gcTime: 0 })
  const ready = !agentId || (query.isFetchedAfterMount && Boolean(query.data))

  if (ready) return <Form key={agentId ?? 'new'} saved={query.data ?? null} />
  return (
    <div className="flex h-full flex-col">
      <TeamHeader title="AI agent" backTo={BACK} />
      {query.isError ? (
        <p role="alert" className="px-4 py-10 text-center text-[13px] text-[var(--error)]">
          {errorText(query.error)}
        </p>
      ) : !query.isFetchedAfterMount ? (
        <PageLoader />
      ) : (
        <p className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">This agent no longer exists.</p>
      )}
      <div className="px-4 pb-6 text-center">
        <Button variant="secondary" onClick={() => navigate(BACK)}>
          Back to AI agents
        </Button>
      </div>
    </div>
  )
}

function Form({ saved }: { saved: AiAgent | null }) {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const connection = useQuery({ queryKey: [...AI_CONNECTION_KEY, businessId], queryFn: fetchAiConnection })
  const stages = useLeadStageTypes()
  // What was last saved, so "unsaved changes" and the change list are measured against it.
  const [base, setBase] = useState<AiAgentInput>(() => cleanAgent(saved ? inputFromAgent(saved) : EMPTY_AGENT))
  const [draft, setDraft] = useState<AiAgentInput>(() => (saved ? inputFromAgent(saved) : EMPTY_AGENT))
  const [showProblems, setShowProblems] = useState(false)
  const [confirming, setConfirming] = useState<string[] | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [phrase, setPhrase] = useState('')

  const patch = (p: Partial<AiAgentInput>) => setDraft((d) => ({ ...d, ...p }))
  const patchHandoff = (p: Partial<AiAgentInput['handoff']>) => setDraft((d) => ({ ...d, handoff: { ...d.handoff, ...p } }))

  const body = cleanAgent(draft)
  const problem = agentProblem(body)
  const dirty = JSON.stringify(body) !== JSON.stringify(base)
  const size = agentSize(body)
  const over = size > LIMITS.total
  const turningOn = body.is_active && !base.is_active

  function review() {
    setShowProblems(true)
    if (problem) return
    // An agent that is on writes to real customers, so a save says what changes first.
    if (body.is_active) {
      const lines = saved ? agentChanges(base, body) : ['A new agent that is switched on']
      if (lines.length === 0) return
      return setConfirming(lines)
    }
    void save()
  }

  async function save() {
    setBusy(true)
    const before = new Set((queryClient.getQueryData<AiAgent[]>([...AI_AGENTS_KEY, businessId]) ?? []).map((a) => a.id))
    try {
      // The whole agent is sent, exactly as shown.
      if (saved) {
        await updateAiAgent(saved.id, body)
        setBase(body)
        setConfirming(null)
        void queryClient.invalidateQueries({ queryKey: aiAgentKey(saved.id) })
        void queryClient.invalidateQueries({ queryKey: AI_AGENTS_KEY })
        toast.show({ title: 'Agent saved', tone: 'success' })
        setBusy(false)
        return
      }
      const made = await createAiAgent(body)
      void queryClient.invalidateQueries({ queryKey: AI_AGENTS_KEY })
      toast.show({ title: 'Agent created. Try it in the test chat.', tone: 'success' })
      navigate(`/admin/ai/agents/${made.id}`, { replace: true })
    } catch (err) {
      const refused = err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 408
      // A new agent can't be safely made twice: if it is unclear whether it was saved, look before trying again.
      if (!saved && !refused) {
        const now = await fetchAiAgents().catch(() => null)
        const found = now?.find((a) => !before.has(a.id) && a.name === body.name)
        if (found) {
          void queryClient.invalidateQueries({ queryKey: AI_AGENTS_KEY })
          toast.show({ title: 'It was saved.', tone: 'success' })
          return navigate(`/admin/ai/agents/${found.id}`, { replace: true })
        }
      }
      toast.show({ title: errorText(err), tone: 'error' })
      setConfirming(null)
      setBusy(false)
    }
  }

  const toggleStage = (id: string) => patch({ stage_ids: draft.stage_ids.includes(id) ? draft.stage_ids.filter((x) => x !== id) : [...draft.stage_ids, id] })
  function addPhrase() {
    const p = phrase.trim().slice(0, LIMITS.phrase)
    if (!p || draft.handoff.phrases.some((x) => x.toLowerCase() === p.toLowerCase()) || draft.handoff.phrases.length >= LIMITS.phrases) return setPhrase('')
    patchHandoff({ phrases: [...draft.handoff.phrases, p] })
    setPhrase('')
  }

  const err = (match: (p: string) => boolean) => (showProblems && problem && match(problem) ? problem : undefined)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <TeamHeader title={saved ? saved.name : 'New AI agent'} subtitle="Teach it your business, then let it answer on WhatsApp." backTo={BACK} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          {connection.data && !connection.data.configured && (
            <p className="flex items-start gap-2 rounded-2xl bg-[var(--warning-bg)] px-4 py-3 text-[12.5px] text-[var(--text-h)]">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <span>
                No AI model is connected, so the test chat can’t answer.{' '}
                <Link to="/admin/ai" className="font-semibold underline">
                  Connect one in Admin → AI models
                </Link>
                .
              </span>
            </p>
          )}

          <Section title="Basics" hint="Shown to your team. The customer only sees what the agent writes.">
            <Field label="Name *" error={err((p) => p.includes('name'))}>
              <Input value={draft.name} onChange={(e) => patch({ name: e.target.value })} maxLength={LIMITS.name} placeholder="e.g. Course advisor" className="h-11" />
            </Field>
            <Field label="Note for your team" hint="Optional.">
              <Input value={draft.description ?? ''} onChange={(e) => patch({ description: e.target.value })} maxLength={LIMITS.description} className="h-11" />
            </Field>
            <div className={box}>
              <ToggleRow
                title="Answers customers"
                text={draft.is_active ? 'On. It replies on the chats it has been given.' : 'Off. It stays silent. Try it in the test chat first.'}
                checked={draft.is_active}
                onChange={(is_active) => patch({ is_active })}
              />
            </div>
          </Section>

          <Section title="What it does" hint="Its job, in plain words. This is the most important box.">
            <Field label="Instructions *" error={err((p) => p.includes('what this agent'))}>
              <Textarea rows={6} value={draft.instructions} onChange={(e) => patch({ instructions: e.target.value })} maxLength={LIMITS.instructions} placeholder="e.g. Greet the customer, find out which course they want, answer questions about fees and timings, and offer a free demo. If they are ready to join, hand over to the team." />
            </Field>
            <Field label="Tone" hint="Optional.">
              <Input value={draft.tone ?? ''} onChange={(e) => patch({ tone: e.target.value })} maxLength={LIMITS.tone} placeholder="e.g. warm, respectful, short" className="h-11" />
            </Field>
            <Field label="Language">
              <select value={draft.language ?? ''} onChange={(e) => patch({ language: e.target.value || null })} className={SELECT_CLASSES}>
                <option value="">Match the customer’s language</option>
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
          </Section>

          <Section title="About your business" hint="Who you are, where, timings, policies, how to book. The agent states only facts written here, in the products or in the questions below.">
            <Textarea rows={7} value={draft.knowledge ?? ''} onChange={(e) => patch({ knowledge: e.target.value })} maxLength={LIMITS.knowledge} placeholder="e.g. Acme Academy teaches coding to school kids in Pune. Classes run Monday to Saturday, 4pm to 8pm." />
          </Section>

          <Section title="Products and services" hint="The agent quotes only what is written for it, so include prices, durations and what is included.">
            <div className={box}>
              <ToggleRow title="Use the products on your Products page" text="It gets each active product’s category, price, description and AI notes." checked={draft.use_catalog} onChange={(use_catalog) => patch({ use_catalog })} />
            </div>
            <Link to="/admin/products" className="block text-[12.5px] font-medium text-[var(--accent-strong)] underline">
              Manage products
            </Link>
            {draft.products.map((p, i) => (
              <div key={i} className="space-y-2 rounded-xl bg-[var(--surface-hover)] p-2.5">
                <div className="flex gap-2">
                  <Input placeholder="Product or service name" value={p.name} onChange={(e) => patch({ products: draft.products.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} maxLength={LIMITS.productName} className="h-10" />
                  <Button type="button" variant="secondary" aria-label="Remove this product" className="shrink-0" onClick={() => patch({ products: draft.products.filter((_, j) => j !== i) })}>
                    <Trash2 size={14} />
                  </Button>
                </div>
                <Textarea rows={4} value={p.details} onChange={(e) => patch({ products: draft.products.map((x, j) => (j === i ? { ...x, details: e.target.value } : x)) })} maxLength={LIMITS.productDetails} placeholder="Rates, duration, what is included, any conditions…" />
              </div>
            ))}
            <Button type="button" variant="secondary" size="sm" disabled={draft.products.length >= LIMITS.products} onClick={() => patch({ products: [...draft.products, { name: '', details: '' }] })}>
              <Plus size={13} /> Add a product only the agent should know
            </Button>
          </Section>

          <Section title="Frequently asked questions" hint="Exact answers to the questions you hear most.">
            {draft.faqs.map((f, i) => (
              <div key={i} className="space-y-2 rounded-xl bg-[var(--surface-hover)] p-2.5">
                <div className="flex gap-2">
                  <Input placeholder="Question" value={f.q} onChange={(e) => patch({ faqs: draft.faqs.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} maxLength={LIMITS.faqQ} className="h-10" />
                  <Button type="button" variant="secondary" aria-label="Remove this question" className="shrink-0" onClick={() => patch({ faqs: draft.faqs.filter((_, j) => j !== i) })}>
                    <Trash2 size={14} />
                  </Button>
                </div>
                <Textarea rows={3} value={f.a} onChange={(e) => patch({ faqs: draft.faqs.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} maxLength={LIMITS.faqA} placeholder="Answer" />
              </div>
            ))}
            <Button type="button" variant="secondary" size="sm" disabled={draft.faqs.length >= LIMITS.faqs} onClick={() => patch({ faqs: [...draft.faqs, { q: '', a: '' }] })}>
              <Plus size={13} /> Add a question
            </Button>
          </Section>

          <Section title="Never do" hint="Hard rules that are always followed.">
            <Textarea rows={4} value={draft.rules ?? ''} onChange={(e) => patch({ rules: e.target.value })} maxLength={LIMITS.rules} placeholder="e.g. Never offer a discount. Never promise a job after the course." />
          </Section>

          <Section title="Hand over to a person" hint="When the agent stops and leaves the chat to your team. It also hands over by itself when it doesn’t know an answer.">
            <Field label="Words that mean “I want a person”" hint="Type a word and tap Add.">
              <div className="flex gap-2">
                <Input
                  value={phrase}
                  onChange={(e) => setPhrase(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addPhrase()
                    }
                  }}
                  maxLength={LIMITS.phrase}
                  className="h-11"
                />
                <Button type="button" variant="secondary" className="shrink-0" onClick={addPhrase} disabled={!phrase.trim() || draft.handoff.phrases.length >= LIMITS.phrases}>
                  Add
                </Button>
              </div>
            </Field>
            <div className="flex flex-wrap gap-1.5">
              {draft.handoff.phrases.map((p) => (
                <span key={p} className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-bg)] py-1 pl-3 pr-1.5 text-[12.5px] text-[var(--accent-strong)]">
                  {p}
                  <button type="button" aria-label={`Remove ${p}`} onClick={() => patchHandoff({ phrases: draft.handoff.phrases.filter((x) => x !== p) })} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-[var(--surface-hover)]">
                    <X size={12} />
                  </button>
                </span>
              ))}
              {PHRASE_SUGGESTIONS.filter((s) => !draft.handoff.phrases.some((x) => x.toLowerCase() === s)).map((s) => (
                <button key={s} type="button" disabled={draft.handoff.phrases.length >= LIMITS.phrases} onClick={() => patchHandoff({ phrases: [...draft.handoff.phrases, s] })} className="h-8 rounded-full px-3 text-[12.5px] text-[var(--text-muted)] ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)] disabled:opacity-50">
                  + {s}
                </button>
              ))}
            </div>
            <div className={box}>
              <ToggleRow title="Hand over when the customer is upset" text="Angry or complaining customers go to a person." checked={draft.handoff.on_angry} onChange={(on_angry) => patchHandoff({ on_angry })} />
            </div>
            <Field label="Hand over after this many replies" hint="Leave empty for no limit.">
              <Input
                inputMode="numeric"
                value={draft.handoff.max_replies ?? ''}
                onChange={(e) => {
                  const n = Math.min(500, Number(e.target.value.replace(/\D/g, '')))
                  patchHandoff({ max_replies: e.target.value.trim() && n > 0 ? n : null })
                }}
                placeholder="No limit"
                className="h-11"
              />
            </Field>
            <Field label="What the customer is told" hint="Optional. Otherwise a standard line is used.">
              <Input value={draft.handoff.message ?? ''} onChange={(e) => patchHandoff({ message: e.target.value })} maxLength={LIMITS.handoffMessage} placeholder="e.g. A counsellor will call you today." className="h-11" />
            </Field>
          </Section>

          <Section title="Where it works" hint="The lead stages it may answer in. When a lead moves to a stage that is off, the agent stops by itself.">
            <div className="flex flex-wrap gap-2">
              <StageChip on={draft.stage_ids.length === 0} onClick={() => patch({ stage_ids: [] })}>
                Every stage
              </StageChip>
              {(stages.data ?? []).map((s) => (
                <StageChip key={s.id} on={draft.stage_ids.includes(s.id)} onClick={() => toggleStage(s.id)}>
                  {s.lead_stage}
                </StageChip>
              ))}
            </div>
            <div className={box}>
              <ToggleRow title="Also answer people who are not a lead yet" text="Chats from numbers that are not saved as a lead." checked={draft.include_no_lead} onChange={(include_no_lead) => patch({ include_no_lead })} />
            </div>
          </Section>

          <Section title="Advanced" hint="Most agents need nothing here.">
            <Field label="AI model for this agent" hint={connection.data?.model ? `Optional. Empty uses ${connection.data.feature_models?.agent_reply ?? connection.data.model}. A bigger model answers better and costs more per message.` : 'Optional. Empty uses the model chosen under Admin → AI models.'}>
              <Input value={draft.model ?? ''} onChange={(e) => patch({ model: e.target.value })} maxLength={LIMITS.model} autoCapitalize="off" autoComplete="off" className="h-11" />
            </Field>
          </Section>

          <AgentTestChat agentId={saved?.id} config={body} ready={canTest(body)} />
          {saved && <AgentCorrections agentId={saved.id} items={saved.corrections ?? []} />}

          {saved && (
            <Section title="Delete this agent" hint="Removes the agent and everything you taught it, for good.">
              <Button variant="secondary" onClick={() => setDeleting(true)}>
                <Trash2 size={14} /> Delete agent
              </Button>
            </Section>
          )}
        </div>
      </div>

      <SaveBar note={showProblems && problem ? <span className="text-[var(--error)]">{problem}</span> : <span className={cn(over && 'text-[var(--error)]')}>{`${size.toLocaleString()} of ${LIMITS.total.toLocaleString()} characters. All of it is read by the AI with every reply.${saved && dirty ? ' You have unsaved changes.' : ''}`}</span>}>
        <Button variant="secondary" onClick={() => (dirty ? setLeaving(true) : navigate(BACK))} disabled={busy}>
          {saved && !dirty ? 'Back' : 'Cancel'}
        </Button>
        <Button onClick={review} disabled={busy || over || (Boolean(saved) && !dirty)}>
          {busy ? 'Saving…' : body.is_active ? 'Review and save' : saved ? 'Save' : 'Create agent'}
        </Button>
      </SaveBar>

      {confirming && (
        <ConfirmDialog title={turningOn || !saved ? 'Switch this agent on?' : 'Save changes to a live agent?'} confirmLabel="Save" busy={busy} onConfirm={() => void save()} onClose={() => setConfirming(null)}>
          <div className="space-y-2">
            {turningOn || !saved ? (
              <p>From the customer’s next message, it writes the replies on every WhatsApp chat it has been given, in your name. Customers see what it says, and your AI account is charged.</p>
            ) : (
              <p>This agent is on, so from the customer’s next message, on every chat it is answering:</p>
            )}
            <ul className="list-disc space-y-1 pl-5">
              {confirming.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        </ConfirmDialog>
      )}
      {leaving && (
        <ConfirmDialog title="Discard your changes?" confirmLabel="Discard" busy={false} onConfirm={() => navigate(BACK)} onClose={() => setLeaving(false)}>
          <p>What you changed will be lost.</p>
        </ConfirmDialog>
      )}
      {deleting && saved && <DeleteAgentDialog agent={saved} onClose={() => setDeleting(false)} />}
    </div>
  )
}

function StageChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cn('h-10 rounded-full px-4 text-[13px] font-medium', on ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface)] text-[var(--text-h)] ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)]')}>
      {children}
    </button>
  )
}
