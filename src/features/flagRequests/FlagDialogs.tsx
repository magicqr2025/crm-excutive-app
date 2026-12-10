import { useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input, Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { useLeadFlags } from '@/api/queries'
import type { CrmLead } from '@/api/crmApi'
import type { FlagReplyReason, FlagRequest } from '@/api/flagRequestsApi'
import { cn } from '@/lib/utils'
import { REASON_LABEL } from './flagRequestText'
import { useReplyFlagRequest, useSendFlagRequest } from './useFlagRequests'

const LABEL = 'mb-2 block text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]'

// A rounded chip that shows whether it is picked. Chips wrap, so any number of flags fits neatly.
const chip = (active: boolean) =>
  cn(
    'inline-flex h-10 max-w-full items-center gap-2 rounded-full border px-3.5 text-[13px] font-medium transition-colors',
    active
      ? 'border-[var(--accent)] bg-[var(--accent-bg)] text-[var(--accent-strong)]'
      : 'border-[var(--border)] text-[var(--text-h)] hover:bg-[var(--surface-hover)]',
  )

function Title({ title, subtitle, onClose }: { title: string; subtitle: string; onClose: () => void }) {
  return (
    <Dialog.Header>
      <div className="min-w-0 pr-3">
        <Dialog.Title className="text-[17px]">{title}</Dialog.Title>
        <p className="mt-0.5 truncate text-[12.5px] text-[var(--text-muted)]">{subtitle}</p>
      </div>
      <Dialog.CloseButton onClose={onClose} />
    </Dialog.Header>
  )
}

function Actions({ label, busy, onCancel, onSubmit }: { label: ReactNode; busy: boolean; onCancel: () => void; onSubmit: () => void }) {
  return (
    <Dialog.Footer>
      <Button variant="secondary" className="h-11 flex-1 justify-center" onClick={onCancel}>
        Cancel
      </Button>
      <Button className="h-11 flex-[2] justify-center" onClick={onSubmit} disabled={busy}>
        {label}
      </Button>
    </Dialog.Footer>
  )
}

/** "YYYY-MM-DDTHH:mm" in the device's own time, the shape the date field uses. */
function localValue(daysAhead: number, hour: number): string {
  const d = new Date()
  d.setDate(d.getDate() + daysAhead)
  d.setHours(hour, 0, 0, 0)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:00`
}

/** Admin / manager: send a flag to whoever has this lead. */
export function SendFlagDialog({ lead, onClose }: { lead: CrmLead; onClose: () => void }) {
  const { data: flags = [] } = useLeadFlags()
  const send = useSendFlagRequest()
  const { show } = useToast()
  // Starts on the lead's current flag (if it can still be picked); nothing picked otherwise.
  const [picked, setPicked] = useState<string | null>(null)
  const activeFlags = flags.filter((f) => f.active)
  const flagId = picked ?? activeFlags.find((f) => f.id === lead.flag_id)?.id ?? ''
  const [message, setMessage] = useState('')
  const [dueAt, setDueAt] = useState('')
  // "Pick time" shows the date field; the other choices fill it in themselves.
  const [pickingTime, setPickingTime] = useState(false)
  const quickTimes = [
    // Gone once 6 PM has passed today.
    ...(new Date().getHours() < 18 ? [{ label: 'Today 6 PM', value: localValue(0, 18) }] : []),
    { label: 'Tomorrow 11 AM', value: localValue(1, 11) },
  ]
  const [error, setError] = useState<string | null>(null)
  const staff = lead.assign_staff_name ?? 'the assigned staff'

  function submit() {
    if (!flagId) return setError('Choose a flag.')
    if (!message.trim()) return setError(`Write what ${staff} should do.`)
    setError(null)
    send.mutate(
      { leadId: lead.id, flagId, message: message.trim(), dueAt: dueAt ? new Date(dueAt).toISOString() : undefined },
      {
        onSuccess: () => {
          show({ title: `Flag sent to ${staff}`, tone: 'success' })
          onClose()
        },
        onError: (err) => setError(err instanceof Error ? err.message : 'Could not send the flag'),
      },
    )
  }

  return (
    <Dialog open onClose={onClose} variant="sheet">
      <Title title="Send flag" subtitle={`To ${staff} · about ${lead.contact_name ?? 'this contact'}`} onClose={onClose} />
      <Dialog.Body className="space-y-5">
        <div>
          <span className={LABEL}>Flag</span>
          <div className="flex flex-wrap gap-2">
            {activeFlags.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={flagId === f.id}
                onClick={() => {
                  setPicked(f.id)
                  setError(null)
                }}
                className={chip(flagId === f.id)}
              >
                {flagId === f.id ? <Check size={15} className="shrink-0" /> : <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: f.color }} />}
                <span className="truncate">{f.name}</span>
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className={LABEL}>What should {lead.assign_staff_name ?? 'they'} do?</span>
          <Textarea
            rows={3}
            maxLength={500}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value)
              setError(null)
            }}
            placeholder="e.g. Call today about pricing and tell me what they say"
          />
        </label>
        <div>
          <span className={LABEL}>Reply by (optional)</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={!dueAt && !pickingTime}
              onClick={() => {
                setDueAt('')
                setPickingTime(false)
              }}
              className={chip(!dueAt && !pickingTime)}
            >
              No limit
            </button>
            {quickTimes.map((t) => (
              <button
                key={t.label}
                type="button"
                aria-pressed={!pickingTime && dueAt === t.value}
                onClick={() => {
                  setDueAt(t.value)
                  setPickingTime(false)
                }}
                className={chip(!pickingTime && dueAt === t.value)}
              >
                {t.label}
              </button>
            ))}
            <button type="button" aria-pressed={pickingTime} onClick={() => setPickingTime(true)} className={chip(pickingTime)}>
              Pick time
            </button>
          </div>
          {pickingTime && (
            <div className="mt-2">
              <Input type="datetime-local" aria-label="Reply by" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
            </div>
          )}
        </div>
        {error && <p className="rounded-lg bg-[var(--error-bg)] px-3 py-2 text-[13px] text-[var(--error)]">{error}</p>}
      </Dialog.Body>
      <Actions label={send.isPending ? 'Sending…' : 'Send flag'} busy={send.isPending} onCancel={onClose} onSubmit={submit} />
    </Dialog>
  )
}

/** The staff member's answer: what the customer said, or why they could not talk. */
export function ReplyFlagDialog({ request, result, onClose }: { request: FlagRequest; result: 'talked' | 'not_talked'; onClose: () => void }) {
  const reply = useReplyFlagRequest()
  const { show } = useToast()
  const [reason, setReason] = useState<FlagReplyReason | null>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const talked = result === 'talked'
  const name = request.contact_name ?? 'the customer'

  function submit() {
    if (talked && !note.trim()) return setError('Write what the customer said.')
    if (!talked && !reason) return setError('Choose why you could not talk.')
    if (!talked && reason === 'other' && !note.trim()) return setError('Write the reason.')
    setError(null)
    reply.mutate(
      { id: request.id, result, reason: talked ? undefined : (reason ?? undefined), note: note.trim() || undefined },
      {
        onSuccess: () => {
          show({ title: 'Your answer was saved', tone: 'success' })
          onClose()
        },
        onError: (err) => setError(err instanceof Error ? err.message : 'Could not save your answer'),
      },
    )
  }

  return (
    <Dialog open onClose={onClose} variant="sheet">
      <Title title={talked ? 'You talked' : "Couldn't talk"} subtitle={name} onClose={onClose} />
      <Dialog.Body className="space-y-4">
        <p className="rounded-lg bg-[var(--surface-hover)] px-3 py-2 text-[13px] text-[var(--text)]">
          {request.sent_by_name}: “{request.message}”
        </p>
        {!talked && (
          <div className="flex flex-wrap gap-2">
            {(Object.keys(REASON_LABEL) as FlagReplyReason[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={reason === key}
                onClick={() => {
                  setReason(key)
                  setError(null)
                }}
                className={chip(reason === key)}
              >
                {REASON_LABEL[key]}
              </button>
            ))}
          </div>
        )}
        <label className="block">
          <span className={LABEL}>{talked ? 'What did the customer say?' : reason === 'other' ? 'Reason' : 'More details (optional)'}</span>
          <Textarea
            rows={3}
            maxLength={500}
            value={note}
            onChange={(e) => {
              setNote(e.target.value)
              setError(null)
            }}
            placeholder={talked ? 'e.g. Wants a demo on Monday' : 'e.g. Will try again at 5 PM'}
          />
        </label>
        {error && <p className="text-[13px] text-[var(--error)]">{error}</p>}
      </Dialog.Body>
      <Actions label={reply.isPending ? 'Saving…' : 'Save'} busy={reply.isPending} onCancel={onClose} onSubmit={submit} />
    </Dialog>
  )
}
