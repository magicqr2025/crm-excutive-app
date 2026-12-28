import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, ExternalLink, RefreshCw, Sparkles, Unlink } from 'lucide-react'
import { AI_CONNECTION_KEY, fetchAiModels, saveAiConnection, testAiConnection, type AiConnection, type AiModelOption, type AiProviderId } from '@/api/aiSettingsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { PasswordInput } from '@/features/team/teamParts'
import { Segmented } from '@/features/broadcast/create/Segmented'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { errorText } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { cn } from '@/lib/utils'
import { aiChanges, aiPayload, aiProblem, KEY_LINKS, PROVIDER_BLURB, providerLabel, type AiForm } from './aiUi'
import { DisconnectAiDialog } from './DisconnectAiDialog'

export type AiTab = 'connect' | 'models' | 'usage'

/** Admin: the provider, API key and models every AI feature uses. */
export function ConnectionForm({ status, tab, onTab }: { status: AiConnection; tab: AiTab; onTab: (tab: AiTab) => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [provider, setProvider] = useState<AiProviderId>(status.provider ?? 'openai')
  // A new connection shows no provider until one is picked; 'openai' above only keeps the form's type simple.
  const [chosen, setChosen] = useState(Boolean(status.provider))
  // The key is never shown back. Only text typed or pasted counts: a value the browser filled in by itself is not sent.
  const [keyValue, setKeyValue] = useState('')
  const [keyTyped, setKeyTyped] = useState(false)
  const [showKey, setShowKey] = useState(false)
  const [model, setModel] = useState(status.model ?? '')
  const [models, setModels] = useState<AiModelOption[]>([])
  const [limit, setLimit] = useState(status.monthly_token_limit ? String(status.monthly_token_limit) : '')
  // A model for a particular job; a blank job uses the default model.
  const [featureModels, setFeatureModels] = useState<Record<string, string>>(status.feature_models ?? {})
  // Kie.ai bills in its own credits; the balance comes back when its models are loaded or the connection is tested.
  const [credits, setCredits] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showProblems, setShowProblems] = useState(false)
  const [confirming, setConfirming] = useState<string[] | null>(null)
  const [disconnecting, setDisconnecting] = useState(false)
  const [loadingModels, setLoadingModels] = useState(false)
  const [testing, setTesting] = useState(false)
  const [busy, setBusy] = useState(false)

  const newKey = keyTyped ? keyValue.trim() : ''
  const form: AiForm = { provider, model, limit, featureModels, newKey }
  const reuseKey = status.configured && provider === status.provider
  const problem = aiProblem(form, status)
  const markTyped = { onKeyDown: () => setKeyTyped(true), onPaste: () => setKeyTyped(true), onDrop: () => setKeyTyped(true), onBeforeInput: () => setKeyTyped(true) }

  function pickProvider(next: AiProviderId) {
    setChosen(true)
    setError(null)
    if (next === provider) return
    setProvider(next)
    setModels([])
    // Another provider has other models, so the saved choices don't carry over.
    setModel(next === status.provider ? (status.model ?? '') : '')
    setFeatureModels(next === status.provider ? (status.feature_models ?? {}) : {})
    setCredits(null)
    setKeyValue('')
    setKeyTyped(false)
    setError(null)
  }

  async function loadModels() {
    setError(null)
    if (!chosen) return setError('Choose the AI model first.')
    if (!newKey && !reuseKey) return setError(`Enter your ${providerLabel(status, provider)} API key first.`)
    setLoadingModels(true)
    try {
      const r = await fetchAiModels({ provider, ...(newKey ? { api_key: newKey } : {}) })
      setModels(r.models)
      setCredits(r.credits ?? null)
      if (r.suggested && !model.trim()) setModel(r.suggested)
      toast.show({ title: `${r.models.length} models found` })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setLoadingModels(false)
    }
  }

  async function test() {
    setTesting(true)
    try {
      const r = await testAiConnection()
      if (r.credits != null) setCredits(r.credits)
      toast.show({ title: r.ok ? 'The connection works' : (r.error ?? 'The connection failed'), tone: r.ok ? 'success' : 'error' })
      await queryClient.invalidateQueries({ queryKey: AI_CONNECTION_KEY })
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
    } finally {
      setTesting(false)
    }
  }

  function review() {
    setShowProblems(true)
    setError(null)
    if (!chosen) {
      onTab('connect')
      return setError('Choose the AI model first.')
    }
    // Show the tab the missing value is on.
    if (problem) return onTab(problem.includes('API key') ? 'connect' : 'models')
    if (!status.configured) return void save()
    const lines = aiChanges(form, status)
    if (lines.length === 0) return toast.show({ title: 'Nothing has changed.' })
    setConfirming(lines)
  }

  async function save() {
    setBusy(true)
    setError(null)
    try {
      // The server checks the key and every chosen model with the provider before it keeps them.
      const saved = await saveAiConnection(aiPayload(form))
      queryClient.setQueryData(AI_CONNECTION_KEY, saved)
      setKeyValue('')
      setKeyTyped(false)
      setConfirming(null)
      setShowProblems(false)
      toast.show({ title: `${saved.provider_label ?? 'AI'} connected`, tone: 'success' })
    } catch (err) {
      // Saving the same settings again is harmless, so trying again is safe.
      setError(errorText(err))
      setConfirming(null)
    } finally {
      setBusy(false)
    }
  }

  const label = providerLabel(status, provider)
  const jobsSet = Object.values(featureModels).filter(Boolean).length
  return (
    <div className="space-y-3 [&_input]:!rounded-2xl">
      <section className="rounded-2xl bg-[var(--surface)] shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)] p-3.5">
        <div className="flex items-center gap-3">
          <span className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-full', status.configured && !status.last_error ? 'bg-[var(--success)] text-white' : 'bg-[var(--accent-bg)] text-[var(--accent-strong)]')}>
            <Sparkles size={22} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[15px] font-semibold text-[var(--text-h)]">{status.configured ? status.provider_label : 'Connection'}</h2>
            <p className="text-[12px] leading-snug text-[var(--text-muted)]">{status.configured ? status.model : 'Your own AI key. You pay the provider directly.'}</p>
          </div>
          {status.configured ? (
            status.last_error ? (
              <Badge tone="warning">Needs attention</Badge>
            ) : (
              <Badge tone="success">
                <CheckCircle2 size={11} aria-hidden /> Connected
              </Badge>
            )
          ) : (
            <Badge tone="neutral">Not connected</Badge>
          )}
        </div>
        {status.configured && status.last_checked_at && <p className="mt-2 text-[11.5px] text-[var(--text-muted)]">Last checked {formatDateTime(status.last_checked_at)}.</p>}
        {status.last_error && (
          <p role="alert" className="mt-2 flex items-start gap-2 rounded-xl bg-[var(--error-bg)] px-3 py-2 text-[12.5px] text-[var(--error)]">
            <AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">{status.last_error}</span>
          </p>
        )}
        {status.configured && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" className="flex h-9 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-bg)] text-[12.5px] font-semibold text-[var(--accent-strong)] disabled:opacity-60" onClick={() => void test()} disabled={testing || busy}>
              <RefreshCw size={14} /> {testing ? 'Testing…' : 'Test connection'}
            </button>
            <button type="button" className="flex h-9 items-center justify-center gap-1.5 rounded-full bg-[var(--error-bg)] text-[12.5px] font-semibold text-[var(--error)] disabled:opacity-60" onClick={() => setDisconnecting(true)} disabled={busy}>
              <Unlink size={14} /> Disconnect
            </button>
          </div>
        )}
      </section>

      <Segmented
        label="AI settings"
        value={tab}
        options={[
          { value: 'connect', label: 'Provider' },
          { value: 'models', label: 'Models' },
          { value: 'usage', label: 'Usage' },
        ]}
        onChange={onTab}
      />

      <section className={cn('rounded-2xl bg-[var(--surface)] shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)] space-y-3 p-3.5', tab !== 'connect' && 'hidden')}>
        <div>
          <ChoiceField label="Provider" placeholder="Choose the AI model" value={chosen ? provider : ''} options={status.providers.map((p) => ({ value: p.id, label: p.label }))} onChange={(v) => pickProvider(v as AiProviderId)} />
          {chosen && <p className="mt-1 text-[11.5px] text-[var(--text-muted)]">{PROVIDER_BLURB[provider]}</p>}
        </div>
        {chosen && (
          <>
            <Field
              label={reuseKey ? 'API key' : 'API key *'}
              hint={reuseKey ? `Saved key ${status.api_key_masked}. Leave empty to keep it.` : `${status.providers.find((p) => p.id === provider)?.key_hint ?? ''}. It is stored encrypted and never shown again.`}
              error={showProblems && problem?.includes('API key') ? problem : undefined}
            >
              <PasswordInput show={showKey} onShowChange={setShowKey} value={keyValue} onChange={(e) => setKeyValue(e.target.value)} {...markTyped} placeholder={reuseKey ? '••••••••' : ''} />
            </Field>
            <a href={KEY_LINKS[provider]} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-bg)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--accent-strong)]">
              Get a {label} API key <ExternalLink size={12} aria-hidden />
            </a>
          </>
        )}
      </section>

      <div className={cn('space-y-3', tab !== 'models' && 'hidden')}>
        <section className="rounded-2xl bg-[var(--surface)] shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)] space-y-2.5 p-3.5">
          <Field label="Default model *" hint="Used by any job without its own model. A small, fast one is much cheaper." error={showProblems && problem?.includes('model') ? problem : undefined}>
            <div className="flex gap-2">
              <Input list="ai-model-options" value={model} onChange={(e) => setModel(e.target.value)} autoComplete="off" autoCapitalize="off" placeholder="Type a model name" className="h-11" />
              <Button type="button" variant="secondary" className="h-11 shrink-0 !rounded-full" onClick={() => void loadModels()} disabled={loadingModels}>
                <RefreshCw size={13} /> {loadingModels ? 'Loading…' : 'Load models'}
              </Button>
            </div>
            <datalist id="ai-model-options">
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </datalist>
          </Field>
          {provider === 'kie' && credits !== null && (
            <p className="text-[12.5px] text-[var(--text-muted)]">
              Kie.ai credits left: <span className="font-semibold text-[var(--text-h)]">{credits.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
            </p>
          )}
        </section>

        {(status.features ?? []).length > 0 && (
          <details className="rounded-2xl bg-[var(--surface)] shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)] px-3.5 py-3">
            <summary className="cursor-pointer text-[14px] font-semibold text-[var(--text-h)]">
              A model for each job <span className="text-[12px] font-normal text-[var(--text-muted)]">· {jobsSet > 0 ? `${jobsSet} set` : 'optional'}</span>
            </summary>
            <p className="mt-1.5 text-[12px] text-[var(--text-muted)]">Use a stronger model where quality matters and a cheap one for routine work. A job left empty uses the default model.</p>
            <div className="mt-3 space-y-3">
              {(status.features ?? []).map((f) => (
                <Field key={f.id} label={f.label} hint={f.hint}>
                  <div className="flex gap-2">
                    <Input
                      list="ai-model-options"
                      value={featureModels[f.id] ?? ''}
                      onChange={(e) => setFeatureModels((m) => ({ ...m, [f.id]: e.target.value }))}
                      placeholder={model.trim() ? `Same as the default (${model.trim()})` : 'Same as the default model'}
                      autoComplete="off"
                      autoCapitalize="off"
                      className="h-11"
                    />
                    {featureModels[f.id] && (
                      <Button type="button" variant="secondary" className="h-11 shrink-0 !rounded-full" onClick={() => setFeatureModels((m) => ({ ...m, [f.id]: '' }))}>
                        Clear
                      </Button>
                    )}
                  </div>
                </Field>
              ))}
            </div>
            <p className="mt-2 text-[11.5px] text-[var(--text-muted)]">A single AI agent can also have its own model, which beats the choice here.</p>
          </details>
        )}

        <section className="rounded-2xl bg-[var(--surface)] shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)] p-3.5">
          <Field label="Monthly limit (tokens)" hint="Optional. AI stops for the month once it is used. Empty means no limit." error={showProblems && problem?.includes('limit') ? problem : undefined}>
            <Input inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="No limit" className="h-11" />
          </Field>
        </section>
      </div>

      {error && (
        <p role="alert" className="break-words rounded-xl bg-[var(--error-bg)] px-3 py-2 text-[12.5px] text-[var(--error)]">
          {error}
        </p>
      )}
      {showProblems && problem && !problem.includes('API key') && !problem.includes('model') && !problem.includes('limit') && <p className="text-[12.5px] text-[var(--error)]">{problem}</p>}
      <Button className={cn('h-12 w-full justify-center !rounded-full', tab === 'usage' && '!hidden')} onClick={review} disabled={busy}>
        {busy ? `Checking with ${label}…` : status.configured ? 'Review and save' : 'Connect'}
      </Button>

      {confirming && (
        <ConfirmDialog title="Save these AI settings?" confirmLabel="Save" busy={busy} onConfirm={() => void save()} onClose={() => setConfirming(null)}>
          <div className="space-y-2">
            <ul className="list-disc space-y-1 pl-5">
              {confirming.map((line) => (
                <li key={line} className="break-words">
                  {line}
                </li>
              ))}
            </ul>
            <p className="text-[12.5px] text-[var(--text-muted)]">This applies to every AI feature at once: call analysis, customer insight and AI agent replies. Saving checks the key and models with the provider first.</p>
          </div>
        </ConfirmDialog>
      )}
      {disconnecting && <DisconnectAiDialog status={status} onClose={() => setDisconnecting(false)} />}
    </div>
  )
}
