import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, AudioLines, ChevronDown, Headphones, Phone, PhoneOff } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useCan } from '@/store/useAuthStore'
import {
  VOICE_LANGUAGES,
  fetchLeadVoiceCalls,
  fetchVoiceAgents,
  fetchVoiceConnection,
  startVoiceCall,
  type VoiceCall,
  type VoiceLanguage,
} from '@/api/voiceApi'
import { SELECT_CLASS } from '@/features/meetings/meetingUi'
import { formatDateTime } from '@/lib/dateFormat'
import { cn } from '@/lib/utils'
import { CallBody } from './CallBody'
import { CALL_STATUS, INTENT_LABEL, MAX_INTENTS_SHOWN, formatSeconds, scoreTone, sentimentTone, type Tone } from './callUi'

// Ported from orm-whatsapp's LeadVoiceCallsTab: this lead's AI calls, how they went overall, and each call as a
// card that opens in place (summary, what the client wanted, what the CRM did, recording, transcript). The tab is
// only shown to roles with AI Calling (voice_calls); placing a new call needs its "add" right.



export function AiCallsTab({ leadId, contactName, phone }: { leadId: string; contactName: string; phone: string | null }) {
  const canStart = useCan('voice_calls', 'add')
  const { data: calls, isLoading } = useQuery({ queryKey: ['voice', 'lead-calls', leadId], queryFn: () => fetchLeadVoiceCalls(leadId), enabled: Boolean(leadId) })
  // undefined = nothing chosen yet, so the newest call is open; null = the person closed it.
  const [chosen, setChosen] = useState<string | null | undefined>(undefined)
  const [startOpen, setStartOpen] = useState(false)

  const stats = useMemo(() => {
    const list = calls ?? []
    const answered = list.filter((c) => c.status === 'connected')
    const scored = list.filter((c) => c.score !== null)
    return {
      total: list.length,
      answered: answered.length,
      avgScore: scored.length > 0 ? Math.round(scored.reduce((sum, c) => sum + (c.score ?? 0), 0) / scored.length) : null,
      talkSeconds: answered.reduce((sum, c) => sum + (c.duration_seconds ?? 0), 0),
    }
  }, [calls])

  const startButton = canStart ? (
    <button
      type="button"
      onClick={() => setStartOpen(true)}
      disabled={!phone}
      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--ink)] hover:bg-[var(--accent-strong)] disabled:opacity-50"
    >
      <AudioLines size={15} /> New AI call
    </button>
  ) : null
  const startDialog = canStart ? <StartCallDialog open={startOpen} onClose={() => setStartOpen(false)} leadId={leadId} name={contactName} phone={phone} /> : null

  if (isLoading) return <PageLoader />
  if (!calls || calls.length === 0) {
    return (
      <>
        <div className="flex flex-col items-center gap-2 rounded-[var(--radius-card)] border border-dashed border-[var(--border)] px-4 py-8 text-center">
          <AudioLines size={20} className="text-[var(--text-muted)]" />
          <p className="text-[13.5px] font-medium text-[var(--text-h)]">No AI calls yet</p>
          <p className="max-w-sm text-[12.5px] text-[var(--text-muted)]">Calls placed to this client by an AI agent show up here with their summary, score, recording and transcript.</p>
          {startButton && <div className="mt-2">{startButton}</div>}
        </div>
        {startDialog}
      </>
    )
  }

  const openId = chosen === undefined ? calls[0].id : chosen

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Stat label="Calls" value={String(stats.total)} />
        <Stat label="Answered" value={String(stats.answered)} sub={`${stats.total > 0 ? Math.round((stats.answered / stats.total) * 100) : 0}% of calls`} />
        <Stat label="Average score" value={stats.avgScore === null ? '—' : String(stats.avgScore)} sub={stats.avgScore === null ? 'No scored calls' : 'out of 100'} tone={scoreTone(stats.avgScore)} />
        <Stat label="Time on calls" value={formatSeconds(stats.talkSeconds)} sub="answered calls" />
      </div>
      {startButton && <div className="flex justify-end">{startButton}</div>}
      <ul className="space-y-2">
        {calls.map((call) => (
          <CallCard key={call.id} call={call} open={openId === call.id} onToggle={() => setChosen(openId === call.id ? null : call.id)} />
        ))}
      </ul>
      {startDialog}
    </div>
  )
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: Tone }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
      <p className="text-[11.5px] text-[var(--text-muted)]">{label}</p>
      <p className={cn('font-mono-num mt-0.5 text-[18px] font-semibold', tone === 'success' ? 'text-[var(--success)]' : tone === 'warning' ? 'text-[var(--warning)]' : 'text-[var(--text-h)]')}>{value}</p>
      {sub && <p className="truncate text-[11px] text-[var(--text-muted)]">{sub}</p>}
    </div>
  )
}

function CallCard({ call, open, onToggle }: { call: VoiceCall; open: boolean; onToggle: () => void }) {
  const status = CALL_STATUS[call.status]
  const answered = call.status === 'connected'
  const intents = call.intents.map((i) => INTENT_LABEL[i] ?? i)
  return (
    <li className={cn('overflow-hidden rounded-xl border bg-[var(--surface)]', open ? 'border-[var(--accent-border)]' : 'border-[var(--border)]')}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-3 px-3.5 py-3 text-left hover:bg-[var(--surface-hover)]">
        <span
          className={cn(
            'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
            answered ? 'bg-[var(--success-bg)] text-[var(--success)]' : call.status === 'queued' ? 'bg-[var(--info-bg)] text-[var(--info)]' : 'bg-[var(--surface-hover)] text-[var(--text-muted)]',
          )}
        >
          {answered || call.status === 'queued' ? <Phone size={15} /> : <PhoneOff size={15} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="text-[13.5px] font-semibold text-[var(--text-h)]">{call.agent_name ?? 'AI call'}</span>
            <span className="text-[12px] text-[var(--text-muted)]">{formatDateTime(call.started_at ?? call.created_at)}</span>
          </span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone={status.tone}>{status.label}</Badge>
            {answered && <span className="font-mono-num text-[12px] text-[var(--text-muted)]">{formatSeconds(call.duration_seconds)}</span>}
            {call.score !== null && <Badge tone={scoreTone(call.score)}>Score {call.score}</Badge>}
            {call.sentiment && (
              <Badge tone={sentimentTone(call.sentiment)} className="capitalize">
                {call.sentiment}
              </Badge>
            )}
            {intents.slice(0, MAX_INTENTS_SHOWN).map((label) => (
              <Badge key={label} tone="accent">
                {label}
              </Badge>
            ))}
            {intents.length > MAX_INTENTS_SHOWN && <Badge tone="neutral">+{intents.length - MAX_INTENTS_SHOWN}</Badge>}
            {call.has_recording && <Headphones size={13} className="text-[var(--text-muted)]" aria-label="Has a recording" />}
          </span>
          {!open && (call.summary || call.failure_reason) && <span className="mt-1.5 line-clamp-2 block text-[12.5px] text-[var(--text)]">{call.summary ?? call.failure_reason}</span>}
        </span>
        <ChevronDown size={16} className={cn('mt-2 shrink-0 text-[var(--text-muted)] transition-transform', open && 'rotate-180')} />
      </button>
      {open && <CallBody callId={call.id} />}
    </li>
  )
}


/* ---------------- Place a new AI call ---------------- */

function StartCallDialog({ open, onClose, leadId, name, phone }: { open: boolean; onClose: () => void; leadId: string; name: string; phone: string | null }) {
  return <Dialog open={open} onClose={onClose}>{open && <StartCallForm leadId={leadId} name={name} phone={phone} onClose={onClose} />}</Dialog>
}

function StartCallForm({ leadId, name, phone, onClose }: { leadId: string; name: string; phone: string | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { data: connection } = useQuery({ queryKey: ['voice', 'connection'], queryFn: fetchVoiceConnection })
  const { data: agents = [], isLoading } = useQuery({ queryKey: ['voice', 'agents'], queryFn: fetchVoiceAgents })
  const usable = agents.filter((a) => a.is_active)
  const [agentId, setAgentId] = useState('')
  const [language, setLanguage] = useState<VoiceLanguage | ''>('')
  const [overrides, setOverrides] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const chosenId = agentId || (usable.length === 1 ? usable[0].id : '')
  const agent = usable.find((a) => a.id === chosenId)

  const start = useMutation({
    mutationFn: startVoiceCall,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['voice', 'lead-calls', leadId] }),
  })
  const placed = start.data

  function submit() {
    setError(null)
    if (!chosenId) return setError('Choose what this call is for.')
    const variables = Object.fromEntries(Object.entries(overrides).filter(([, v]) => v.trim() !== ''))
    start.mutate(
      { agent_id: chosenId, lead_id: leadId, ...(language ? { language } : {}), ...(Object.keys(variables).length > 0 ? { variables } : {}) },
      { onError: (e) => setError(e instanceof Error ? e.message : 'Could not place the call') },
    )
  }

  if (placed) {
    return (
      <>
        <Dialog.Header>
          <Dialog.Title>Call placed</Dialog.Title>
          <Dialog.CloseButton onClose={onClose} />
        </Dialog.Header>
        <Dialog.Body className="flex flex-col items-center gap-3 py-6 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-strong)]">
            <Phone size={20} />
          </span>
          <p className="text-[14px] font-medium text-[var(--text-h)]">{name}</p>
          <p className="text-[12.5px] text-[var(--text-muted)]">Ringing now. The call shows up in this tab, and its result appears when it ends.</p>
        </Dialog.Body>
        <Dialog.Footer>
          <Button onClick={onClose}>Done</Button>
        </Dialog.Footer>
      </>
    )
  }

  const ready = connection?.configured && usable.length > 0
  return (
    <>
      <Dialog.Header>
        <Dialog.Title>AI call · {name}</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <Dialog.Body className="flex flex-col gap-4">
        {connection && !connection.configured ? (
          <p className="flex items-start gap-2 text-[13px] text-[var(--text)]">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-[var(--warning)]" />
            AI calls are not set up for this business yet. Ask your admin to connect them.
          </p>
        ) : isLoading ? (
          <PageLoader />
        ) : usable.length === 0 ? (
          <p className="text-[13px] text-[var(--text)]">There are no call purposes yet. Ask your admin to create one.</p>
        ) : (
          <>
            {phone && <p className="text-[13px] text-[var(--text-muted)]">Calling <span className="font-mono-num">{phone}</span></p>}
            <Field label="What is this call for? *">
              <select className={SELECT_CLASS} value={chosenId} onChange={(e) => setAgentId(e.target.value)}>
                <option value="">Choose a purpose…</option>
                {usable.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Opening language" hint={agent?.language ? `This purpose opens in ${agent.language} by default.` : 'Leave on Default to use the agent’s own setting.'}>
              <select className={SELECT_CLASS} value={language} onChange={(e) => setLanguage(e.target.value as VoiceLanguage | '')}>
                <option value="">Default</option>
                {VOICE_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            {agent && Object.keys(agent.variable_map).length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-[13px] font-medium text-[var(--text-h)]">Values for this call</p>
                <p className="-mt-1 text-[12px] text-[var(--text-muted)]">Filled from the client automatically. Type to change one for this call only.</p>
                {Object.entries(agent.variable_map).map(([key, spec]) => (
                  <div key={key} className="grid grid-cols-[110px_1fr] items-center gap-2">
                    <span className="truncate text-[12.5px] text-[var(--text)]" title={key}>
                      {key}
                    </span>
                    <Input value={overrides[key] ?? ''} onChange={(e) => setOverrides((o) => ({ ...o, [key]: e.target.value }))} placeholder={spec.source === 'fixed' ? (spec.value ?? '') : 'From CRM'} />
                  </div>
                ))}
              </div>
            )}
            {connection && <p className="text-[12px] text-[var(--text-muted)]">Calls are placed between {connection.call_window.start} and {connection.call_window.end} India time.</p>}
            {error && <p className="text-[12.5px] text-[var(--error)]">{error}</p>}
          </>
        )}
      </Dialog.Body>
      {ready && (
        <Dialog.Footer>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={start.isPending || !connection.webhook_ready}>
            <Phone size={14} /> {start.isPending ? 'Calling…' : 'Place call'}
          </Button>
        </Dialog.Footer>
      )}
    </>
  )
}
