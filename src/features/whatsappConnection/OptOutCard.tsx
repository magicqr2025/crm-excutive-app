import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BellOff, X } from 'lucide-react'
import { fetchOptOutSettings, OPT_OUT_KEY, saveOptOutSettings, type OptOutSettings } from '@/api/whatsappConnectionApi'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { ToggleRow } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { draftFromSettings, draftProblem, MESSAGE_MAX, normalizeWord, optOutChanges, optOutPayload, wordProblem, WORD_MAX, type OptOutDraft } from './connectionUi'

/** Admin: "reply STOP to unsubscribe". Customers who send a stop word stop getting broadcasts, sequences and bot messages. */
export function OptOutCard() {
  const settings = useQuery({ queryKey: OPT_OUT_KEY, queryFn: fetchOptOutSettings })
  if (settings.isLoading) return <PageLoader />
  if (settings.isError && !settings.data) {
    return (
      <div className="space-y-3 rounded-2xl bg-[var(--surface)] p-4 text-center ring-1 ring-[var(--border)]">
        <p role="alert" className="text-[13px] text-[var(--error)]">
          {errorText(settings.error)}
        </p>
        <Button variant="secondary" size="sm" onClick={() => void settings.refetch()}>
          Try again
        </Button>
      </div>
    )
  }
  // Keyed by what is saved, so the form starts from the saved values after a save.
  return settings.data ? <OptOutForm key={JSON.stringify(settings.data)} saved={settings.data} /> : null
}

function OptOutForm({ saved }: { saved: OptOutSettings }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const start = draftFromSettings(saved)
  const [draft, setDraft] = useState<OptOutDraft>(start)
  const [stopInput, setStopInput] = useState('')
  const [startInput, setStartInput] = useState('')
  const [confirming, setConfirming] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<OptOutDraft>) => setDraft((d) => ({ ...d, ...patch }))

  const problem = draftProblem(draft)
  const changes = optOutChanges(start, draft)

  function addWord(kind: 'stop' | 'start') {
    const raw = kind === 'stop' ? stopInput : startInput
    const word = normalizeWord(raw)
    if (!word) return
    const own = kind === 'stop' ? draft.stopWords : draft.startWords
    const other = kind === 'stop' ? draft.startWords : draft.stopWords
    const why = wordProblem(word, own, other, kind === 'stop')
    if (why) return toast.show({ title: why, tone: 'error' })
    if (!own.includes(word)) set(kind === 'stop' ? { stopWords: [...own, word] } : { startWords: [...own, word] })
    if (kind === 'stop') setStopInput('')
    else setStartInput('')
  }

  const removeWord = (kind: 'stop' | 'start', word: string) => set(kind === 'stop' ? { stopWords: draft.stopWords.filter((w) => w !== word) } : { startWords: draft.startWords.filter((w) => w !== word) })

  async function save() {
    setBusy(true)
    try {
      await saveOptOutSettings(optOutPayload(draft, saved))
      await queryClient.invalidateQueries({ queryKey: OPT_OUT_KEY })
      setConfirming(null)
      toast.show({ title: 'Unsubscribe settings saved', tone: 'success' })
    } catch (err) {
      // Saving the same settings again is harmless, so trying again is safe.
      toast.show({ title: errorText(err), tone: 'error' })
      setConfirming(null)
    } finally {
      setBusy(false)
    }
  }

  function review() {
    if (problem) return
    if (changes.length === 0) return toast.show({ title: 'Nothing has changed.' })
    setConfirming(changes)
  }

  const words = (kind: 'stop' | 'start', list: string[], input: string, onInput: (v: string) => void) => (
    <div className="space-y-2">
      {list.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {list.map((w) => (
            <span key={w} className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-hover)] py-1 pl-3 pr-1.5 text-[12.5px] text-[var(--text-h)]">
              {w}
              <button type="button" aria-label={`Remove ${w}`} onClick={() => removeWord(kind, w)} className="rounded-full p-1 hover:bg-[var(--border)]">
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Input
          value={input}
          onChange={(e) => onInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            addWord(kind)
          }}
          maxLength={WORD_MAX}
          placeholder="Type a word"
          autoCapitalize="off"
          className="h-11"
        />
        <Button type="button" variant="secondary" className="h-11 shrink-0" onClick={() => addWord(kind)}>
          Add
        </Button>
      </div>
    </div>
  )

  return (
    <section className="rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]">
      <div className="flex items-start gap-3 border-b border-[var(--border)] px-4 py-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-bg)] text-[var(--accent-strong)]">
          <BellOff size={17} aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-[var(--text-h)]">Reply STOP to unsubscribe</h2>
          <p className="text-[12px] text-[var(--text-muted)]">Lets customers opt out of your WhatsApp messages.</p>
        </div>
      </div>
      <div className="space-y-4 p-4">
        <p className="text-[12.5px] text-[var(--text-muted)]">
          When a customer replies with one of the stop words below (the whole message), they are unsubscribed: broadcasts, sequences, bot automations, workflows and the AI agent stop messaging them. Staff can still reply by hand from the inbox. A start word subscribes them again.
        </p>
        <div className="rounded-xl ring-1 ring-[var(--border)]">
          <ToggleRow title="Unsubscribe by replying" text={draft.enabled ? 'On.' : 'Off. Stop and start words are normal messages.'} checked={draft.enabled} onChange={(enabled) => set({ enabled })} />
        </div>
        {!draft.enabled && saved.enabled === false && <p className="text-[12px] text-[var(--text-muted)]">Contacts who already unsubscribed stay unsubscribed.</p>}

        <Field label="Stop words" hint="Capitals don't matter. “Stop!” counts, “please stop calling” doesn't.">
          {words('stop', draft.stopWords, stopInput, setStopInput)}
        </Field>
        <Field label="Message sent after they unsubscribe">
          <Textarea rows={3} value={draft.outMessage} onChange={(e) => set({ outMessage: e.target.value })} />
          <div className="mt-1 flex justify-between text-[11.5px] text-[var(--text-muted)]">
            <button type="button" className="underline" onClick={() => set({ outMessage: saved.default_opt_out_message })}>
              Use the default text
            </button>
            <span className={draft.outMessage.length > MESSAGE_MAX ? 'text-[var(--error)]' : ''}>
              {draft.outMessage.length}/{MESSAGE_MAX}
            </span>
          </div>
        </Field>
        <Field label="Start words" hint="Only works for someone who unsubscribed.">
          {words('start', draft.startWords, startInput, setStartInput)}
        </Field>
        <Field label="Message sent after they subscribe again">
          <Textarea rows={2} value={draft.inMessage} onChange={(e) => set({ inMessage: e.target.value })} />
          <div className="mt-1 flex justify-between text-[11.5px] text-[var(--text-muted)]">
            <button type="button" className="underline" onClick={() => set({ inMessage: saved.default_opt_in_message })}>
              Use the default text
            </button>
            <span className={draft.inMessage.length > MESSAGE_MAX ? 'text-[var(--error)]' : ''}>
              {draft.inMessage.length}/{MESSAGE_MAX}
            </span>
          </div>
        </Field>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <p className="mr-auto text-[12.5px] text-[var(--error)]">{problem}</p>
          <Button onClick={review} disabled={busy || Boolean(problem) || changes.length === 0}>
            {busy ? 'Saving…' : 'Review and save'}
          </Button>
        </div>
      </div>

      {confirming && (
        <ConfirmDialog title="Save these unsubscribe settings?" confirmLabel="Save" busy={busy} onConfirm={() => void save()} onClose={() => setConfirming(null)}>
          <div className="space-y-2">
            <p>This changes what happens when a customer replies:</p>
            <ul className="list-disc space-y-1 pl-5">
              {confirming.map((line) => (
                <li key={line} className="break-words">
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </ConfirmDialog>
      )}
    </section>
  )
}
