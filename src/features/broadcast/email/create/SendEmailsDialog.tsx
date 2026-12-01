import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchEmailTemplates, fetchZeptomailStatus, sendBulkEmail } from '@/api/crmApi'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { errorText } from '@/features/team/teamUtils'
import { ApiError } from '@/lib/apiClient'
import { openBulkSend, wasAlreadySent } from '@/lib/bulkSendKeys'
import { useAuthStore } from '@/store/useAuthStore'
import { BATCH_SIZE, batchesOf, planOf, queueRemaining, type PlannedBatch, type Recipients } from './emailDraft'

export interface PendingEmail {
  templateId: string
  recipients: Recipients
}

type Stage =
  | { kind: 'review' }
  | { kind: 'sending'; accepted: number }
  | { kind: 'failed'; accepted: number; batch: number; message: string }

interface SendEmailsDialogProps {
  pending: PendingEmail
  /** Nothing was handed over: back to the form. */
  onClose: () => void
  /** Everything was accepted; the ids of the batches the server made. */
  onSent: (batchIds: string[]) => void
  /** Stopped after a failure. Something may already be sending, so the form must not be sent again. */
  onStopped: () => void
}

/**
 * The last step before any email goes out: the template and sender are read again right now, and the number of
 * emails is typed back to confirm.
 */
export function SendEmailsDialog({ pending, onClose, onSent, onStopped }: SendEmailsDialogProps) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  const owner = useAuthStore((s) => `${s.activeBusinessId}:${s.user?.id}`)
  const { recipients, templateId } = pending
  const total = recipients.items.length
  const batchCount = batchesOf(recipients.items).length
  const [typed, setTyped] = useState('')
  const [stage, setStage] = useState<Stage>({ kind: 'review' })
  /** Made on the first press and kept, so that "Try again" repeats the same requests. */
  const [plan, setPlan] = useState<PlannedBatch[] | null>(null)

  const check = useQuery({
    queryKey: ['email-send-check', templateId],
    queryFn: async () => {
      const [status, templates] = await Promise.all([fetchZeptomailStatus(), fetchEmailTemplates()])
      return { status, template: templates.find((t) => t.id === templateId && t.is_active !== false) }
    },
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
    retry: false,
  })
  const checked = check.isFetchedAfterMount && !check.isError && check.data !== undefined
  const blocked = !checked
    ? null
    : !check.data!.status.configured
      ? 'Email sending is no longer set up, so nothing can be sent.'
      : !check.data!.template
        ? 'This template has been switched off or removed. Go back and pick another.'
        : recipients.mode === 'emails' && !check.data!.status.can_send_custom_emails
          ? "You're no longer allowed to type email addresses."
          : null

  const sending = stage.kind === 'sending'
  // Leaving the page in the middle would leave the later batches unsent.
  useEffect(() => {
    if (!sending) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [sending])

  async function send() {
    const firstTry = plan === null
    const leadIds = recipients.mode === 'contacts' ? recipients.items : []
    const addresses = recipients.mode === 'emails' ? recipients.items : []
    // The same template to the same people gets the same keys until the server has confirmed all of it.
    const attempt = openBulkSend({ owner, mappingId: templateId, leadIds, emails: addresses }, batchCount)
    const current = plan ?? planOf(recipients.items, attempt.keys)
    setPlan(current)
    let repeats = 0
    setStage({ kind: 'sending', accepted: current.filter((b) => b.id !== null).length })
    const failure = await queueRemaining(
      current,
      async (batch) => {
        const result = await sendBulkEmail({
          mappingId: templateId,
          batchKey: batch.key,
          leadIds: recipients.mode === 'contacts' ? batch.items : [],
          emails: recipients.mode === 'emails' ? batch.items : [],
        })
        if (wasAlreadySent(result)) repeats++
        return result
      },
      (accepted) => setStage({ kind: 'sending', accepted }),
    )
    void queryClient.invalidateQueries({ queryKey: ['email-batches'] })
    void queryClient.invalidateQueries({ queryKey: ['channel-totals', 'email'] })

    if (!failure) {
      attempt.confirm()
      show({ title: repeats === batchCount ? 'This email had already gone through earlier. Nothing was sent twice.' : 'Emails are being sent in the background', tone: 'success' })
      return onSent(current.map((b) => b.id!))
    }
    const accepted = current.filter((b) => b.id !== null).length
    const { error } = failure
    attempt.failed(error, accepted > 0)
    // A plain refusal of the very first request: nothing exists on the server, so the form can be changed and sent.
    // Not on a later try: an earlier, unanswered one may have got through.
    const refused = error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 409
    if (refused && firstTry && accepted === 0) {
      show({ title: errorText(error), tone: 'error' })
      return onClose()
    }
    setStage({ kind: 'failed', accepted, batch: failure.index + 1, message: errorText(error) })
  }

  function confirm() {
    if (!checked || blocked) return show({ title: blocked ?? 'Still checking. Try again in a moment.', tone: 'error' })
    if (typed.trim() !== String(total)) return show({ title: `Type ${total} to confirm`, tone: 'error' })
    void send()
  }

  const close = () => {
    if (stage.kind === 'sending') return
    if (stage.kind === 'failed') onStopped()
    else onClose()
  }

  const emails = `${total.toLocaleString()} email${total === 1 ? '' : 's'}`

  return (
    <Dialog open onClose={close} variant="sheet" className="sm:max-w-sm">
      <Dialog.Header>
        <Dialog.Title>{stage.kind === 'failed' ? 'Not everything went through' : stage.kind === 'sending' ? 'Sending…' : `Send ${emails}?`}</Dialog.Title>
        {stage.kind !== 'sending' && <Dialog.CloseButton onClose={close} />}
      </Dialog.Header>
      <Dialog.Body className="text-[13.5px] text-[var(--text)]">
        {stage.kind === 'sending' ? (
          <div className="space-y-3" role="status">
            <p>
              Handing the emails to the server: <span className="font-semibold">{stage.accepted} of {batchCount}</span> batch{batchCount === 1 ? '' : 'es'} done.
            </p>
            <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-hover)]">
              <div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${(stage.accepted / batchCount) * 100}%` }} />
            </div>
            <p className="text-[12.5px] font-medium text-[var(--warning)]">Keep this screen open until it finishes.</p>
          </div>
        ) : stage.kind === 'failed' ? (
          <div className="space-y-3">
            <p role="alert">
              <span className="font-semibold">
                {stage.accepted} of {batchCount}
              </span>{' '}
              batch{batchCount === 1 ? '' : 'es'} accepted. Batch {stage.batch} didn't go through: <span className="text-[var(--error)]">{stage.message}</span>
            </p>
            <p className="rounded-lg bg-[var(--accent-bg)] px-3 py-2 text-[12.5px]">
              <span className="font-semibold">“Try again” here is safe:</span> nobody is emailed twice, even if the server did get that batch.
            </p>
            <p className="text-[12.5px] text-[var(--warning)]">
              If you stop instead, check the email list before changing the template or recipients: a changed email counts as new and could reach people a second time.
            </p>
          </div>
        ) : !checked ? (
          check.isError ? (
            <p role="alert" className="text-[var(--error)]">
              Couldn't check the template and sender, so nothing can be sent: {errorText(check.error)}
            </p>
          ) : (
            <PageLoader />
          )
        ) : blocked ? (
          <p role="alert" className="text-[var(--error)]">
            {blocked}
          </p>
        ) : (
          <div className="space-y-3">
            <div className="rounded-xl bg-[var(--accent-bg)] px-4 py-3 text-center">
              <p className="text-[30px] font-semibold leading-none tabular-nums text-[var(--text-h)]">{total.toLocaleString()}</p>
              <p className="mt-1 text-[13px]">real email{total === 1 ? '' : 's'} will be sent</p>
            </div>
            <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px]">
              {[
                ['Template', check.data!.template!.label],
                ['From', check.data!.status.from_email ?? 'Your ZeptoMail address'],
                ['To', recipients.mode === 'contacts' ? 'Chosen contacts' : 'Typed addresses'],
                ['For example', `${recipients.addresses.slice(0, 3).join(', ')}${total > 3 ? ` and ${(total - 3).toLocaleString()} more` : ''}`],
                ['When', 'Right now'],
                ...(batchCount > 1 ? [['Batches', `${batchCount}, up to ${BATCH_SIZE} each`]] : []),
              ].map(([term, value]) => (
                <div key={term} className="contents">
                  <dt className="text-[var(--text-muted)]">{term}</dt>
                  <dd className="min-w-0 break-words text-[var(--text-h)]">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="text-[12.5px] text-[var(--text-muted)]">
              Sending starts at once and can't be stopped or taken back. This app doesn't keep an unsubscribe list, so everyone chosen gets it.
            </p>
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-[var(--text-h)]">Type {total} to confirm</span>
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="numeric" className="h-11" />
            </label>
          </div>
        )}
      </Dialog.Body>
      {stage.kind !== 'sending' && (
        <Dialog.Footer>
          <Button variant="secondary" onClick={close}>
            {stage.kind === 'failed' ? 'Stop and check the list' : 'Cancel'}
          </Button>
          <Button variant="danger" onClick={stage.kind === 'failed' ? () => void send() : confirm}>
            {stage.kind === 'failed' ? 'Try again' : `Send ${total.toLocaleString()}`}
          </Button>
        </Dialog.Footer>
      )}
    </Dialog>
  )
}
