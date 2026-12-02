import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, Check, Copy, ExternalLink, RefreshCw } from 'lucide-react'
import { rotateVoiceWebhook, saveVoiceConnection, testVoiceConnection, VOICE_STATUS_KEY, type VoiceStatus } from '@/api/voiceSettingsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { PasswordInput } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { DisconnectVoiceDialog } from './DisconnectVoiceDialog'
import { maskLink, SARVAM_DASHBOARD } from './voiceUi'

/** Admin: your Sarvam workspace, which places the AI voice calls. You pay Sarvam directly for call minutes. */
export function ConnectionCard({ status }: { status: VoiceStatus }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const configured = status.configured
  const [orgId, setOrgId] = useState(status.org_id ?? '')
  const [workspaceId, setWorkspaceId] = useState(status.workspace_id ?? '')
  // The key is never shown back. Only text typed or pasted counts: a value the browser filled in by itself is not sent.
  const [keyValue, setKeyValue] = useState('')
  const [keyTyped, setKeyTyped] = useState(false)
  const [showKey, setShowKey] = useState(false)
  const [showProblems, setShowProblems] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string[] | null>(null)
  const [disconnecting, setDisconnecting] = useState(false)
  const [replacing, setReplacing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)
  const [copied, setCopied] = useState(false)

  const newKey = keyTyped ? keyValue.trim() : ''
  const problem = !orgId.trim() || !workspaceId.trim() ? 'The organisation ID and workspace ID are required.' : !configured && !newKey ? 'Enter your Sarvam API key.' : newKey && newKey.length < 8 ? 'That API key is too short.' : null
  const lines: string[] = []
  if (configured) {
    if (orgId.trim() !== (status.org_id ?? '')) lines.push('The organisation ID changes.')
    if (workspaceId.trim() !== (status.workspace_id ?? '')) lines.push('The workspace ID changes.')
    if (newKey) lines.push('The API key is replaced.')
  }
  const markTyped = { onKeyDown: () => setKeyTyped(true), onPaste: () => setKeyTyped(true), onDrop: () => setKeyTyped(true), onBeforeInput: () => setKeyTyped(true) }

  function review() {
    setShowProblems(true)
    setError(null)
    if (problem) return
    if (!configured) return void save()
    if (lines.length === 0) return toast.show({ title: 'Nothing has changed.' })
    setConfirming(lines)
  }

  async function save() {
    setBusy(true)
    setError(null)
    try {
      // The server checks the details with Sarvam first, and refuses a wrong key or workspace.
      const saved = await saveVoiceConnection({ org_id: orgId.trim(), workspace_id: workspaceId.trim(), ...(newKey ? { api_key: newKey } : {}) })
      queryClient.setQueryData(VOICE_STATUS_KEY, saved)
      setKeyValue('')
      setKeyTyped(false)
      setConfirming(null)
      setShowProblems(false)
      toast.show({ title: 'Sarvam connected', tone: 'success' })
    } catch (err) {
      // Saving the same details again is harmless, so trying again is safe.
      setError(errorText(err))
      setConfirming(null)
    } finally {
      setBusy(false)
    }
  }

  async function test() {
    setTesting(true)
    try {
      const r = await testVoiceConnection()
      toast.show({ title: r.ok ? 'The connection works' : (r.error ?? 'The connection failed'), tone: r.ok ? 'success' : 'error' })
      await queryClient.invalidateQueries({ queryKey: VOICE_STATUS_KEY })
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
    } finally {
      setTesting(false)
    }
  }

  async function replaceLink() {
    setBusy(true)
    try {
      const next = await rotateVoiceWebhook()
      queryClient.setQueryData(VOICE_STATUS_KEY, next)
      setReplacing(false)
      toast.show({ title: 'Result link replaced', tone: 'success' })
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      void queryClient.invalidateQueries({ queryKey: VOICE_STATUS_KEY })
      setReplacing(false)
    } finally {
      setBusy(false)
    }
  }

  async function copyLink() {
    if (!status.webhook_url) return
    try {
      await navigator.clipboard.writeText(status.webhook_url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.show({ title: "Copying was blocked here, so the link wasn't copied.", tone: 'error' })
    }
  }

  return (
    <section className="rounded-2xl bg-[var(--surface)] p-4 ring-1 ring-[var(--border)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[15px] font-semibold text-[var(--text-h)]">Sarvam connection</h2>
          {configured ? (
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
        <a href={SARVAM_DASHBOARD} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12.5px] text-[var(--accent-strong)] underline">
          Sarvam dashboard <ExternalLink size={12} aria-hidden />
        </a>
      </div>
      <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">Connect your own Sarvam workspace to place AI voice calls. You pay Sarvam directly for call minutes.</p>
      {configured && status.last_checked_at && <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">Last checked {formatDateTime(status.last_checked_at)}.</p>}

      {!status.webhook_ready && (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text-h)]">
          <AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0 text-[var(--warning)]" />
          <span>The server's public address isn't set (VOICE_WEBHOOK_BASE_URL), so calls can't be placed yet. Ask whoever hosts this CRM to set it.</span>
        </p>
      )}
      {status.last_error && (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg bg-[var(--error-bg)] px-3 py-2 text-[12.5px] text-[var(--error)]">
          <AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0" />
          <span className="min-w-0 break-words">{status.last_error}</span>
        </p>
      )}
      <p className="mt-3 text-[12px] text-[var(--text-muted)]">
        Calls are placed between {status.call_window.start} and {status.call_window.end} ({status.call_window.timezone}).
      </p>

      <div className="mt-3 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Organisation ID *" hint="Copy it from your Sarvam dashboard address or Settings." error={showProblems && problem?.includes('organisation') ? problem : undefined}>
            <Input value={orgId} onChange={(e) => setOrgId(e.target.value)} autoComplete="off" autoCapitalize="off" className="h-11" />
          </Field>
          <Field label="Workspace ID *">
            <Input value={workspaceId} onChange={(e) => setWorkspaceId(e.target.value)} autoComplete="off" autoCapitalize="off" className="h-11" />
          </Field>
        </div>
        <Field
          label={configured ? 'API key' : 'API key *'}
          hint={configured ? `Saved key ${status.api_key_masked}. Leave empty to keep it.` : 'Sarvam dashboard → Settings → API Key. It is stored encrypted and never shown again.'}
          error={showProblems && problem && !problem.includes('organisation') ? problem : undefined}
        >
          <PasswordInput show={showKey} onShowChange={setShowKey} value={keyValue} onChange={(e) => setKeyValue(e.target.value)} {...markTyped} placeholder={configured ? '••••••••' : ''} />
        </Field>
      </div>

      {error && (
        <p role="alert" className="mt-3 break-words text-[12.5px] text-[var(--error)]">
          {error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button onClick={review} disabled={busy}>
          {busy ? 'Checking with Sarvam…' : configured ? 'Review and save' : 'Connect'}
        </Button>
        {configured && (
          <>
            <Button variant="secondary" onClick={() => void test()} disabled={testing || busy}>
              <RefreshCw size={14} /> {testing ? 'Testing…' : 'Test connection'}
            </Button>
            <Button variant="outline" onClick={() => setDisconnecting(true)} disabled={busy}>
              Disconnect
            </Button>
          </>
        )}
      </div>

      {configured && status.webhook_url && (
        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <p className="text-[13.5px] font-medium text-[var(--text-h)]">Result link</p>
          <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">Calls placed from this CRM already send their results here by themselves. Only use this link if you also place calls from your Sarvam dashboard and want them recorded here. Treat it like a password: anyone with it can send results to this CRM.</p>
          <code className="mt-2 block break-all rounded-lg bg-[var(--surface-hover)] px-3 py-2 text-[12px] text-[var(--text-h)]">{maskLink(status.webhook_url)}</code>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={() => void copyLink()}>
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy link'}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setReplacing(true)} disabled={busy}>
              Replace link
            </Button>
          </div>
        </div>
      )}

      {confirming && (
        <ConfirmDialog title="Save these Sarvam details?" confirmLabel="Save" busy={busy} onConfirm={() => void save()} onClose={() => setConfirming(null)}>
          <div className="space-y-2">
            <ul className="list-disc space-y-1 pl-5">
              {confirming.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <p className="text-[12.5px] text-[var(--text-muted)]">Every call and campaign uses these from now on. They are checked with Sarvam first, and a wrong key or workspace is refused.</p>
          </div>
        </ConfirmDialog>
      )}
      {replacing && (
        <ConfirmDialog title="Replace the result link?" confirmLabel="Replace" busy={busy} onConfirm={() => void replaceLink()} onClose={() => setReplacing(false)}>
          <div className="space-y-2">
            <p>Use this if the link leaked. The old link stops working.</p>
            <p className="text-[12.5px] text-[var(--text-muted)]">Campaigns that are already running keep sending results to the old link, so those results only arrive through the automatic check every few minutes. If you pasted the old link into Sarvam, paste the new one.</p>
          </div>
        </ConfirmDialog>
      )}
      {disconnecting && <DisconnectVoiceDialog onClose={() => setDisconnecting(false)} />}
    </section>
  )
}
