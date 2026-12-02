import { useQuery } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import type { Bot } from '@/api/botsApi'
import { checkConnection } from '@/api/whatsappConnectionApi'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { PageLoader } from '@/components/ui/Spinner'
import { errorText } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { checkWarnings, humanize, limitText, qualityText } from './connectionUi'

/** What Meta says about the number right now. Looking only: nothing is changed. */
export function CheckConnectionDialog({ bot, onClose }: { bot: Bot; onClose: () => void }) {
  const check = useQuery({ queryKey: ['whatsapp-check', bot.id], queryFn: () => checkConnection(bot.id), gcTime: 0, retry: false, refetchOnWindowFocus: false })
  const c = check.data
  const warnings = c ? checkWarnings(c) : []

  return (
    <Dialog open onClose={onClose} variant="sheet" className="sm:max-w-md">
      <Dialog.Header>
        <Dialog.Title>Check with Meta</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <Dialog.Body className="space-y-3 text-[13px] text-[var(--text)]">
        {check.isFetching ? (
          <PageLoader />
        ) : check.isError || !c ? (
          <p role="alert" className="text-[var(--error)]">
            Couldn't check: {errorText(check.error)}
          </p>
        ) : (
          <>
            {warnings.length > 0 ? (
              <div role="alert" className="space-y-1.5 rounded-lg bg-[var(--warning-bg)] px-3 py-2.5">
                {warnings.map((w) => (
                  <p key={w} className="flex items-start gap-2 text-[12.5px] text-[var(--text-h)]">
                    <AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0 text-[var(--warning)]" />
                    <span>{w}</span>
                  </p>
                ))}
              </div>
            ) : (
              <p className="rounded-lg bg-[var(--success-bg)] px-3 py-2 text-[12.5px] font-medium text-[var(--text-h)]">Nothing needs attention.</p>
            )}
            <dl className="grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-1.5">
              <dt className="text-[var(--text-muted)]">Number</dt>
              <dd className="text-[var(--text-h)]">{c.phone?.displayPhoneNumber ?? 'Not reported'}</dd>
              <dt className="text-[var(--text-muted)]">Display name</dt>
              <dd className="break-words text-[var(--text-h)]">
                {c.phone?.verifiedName ?? 'Not reported'}
                {c.phone?.nameStatus ? ` · ${humanize(c.phone.nameStatus)}` : ''}
              </dd>
              <dt className="text-[var(--text-muted)]">Quality</dt>
              <dd className="text-[var(--text-h)]">{qualityText(c.phone?.qualityRating)}</dd>
              <dt className="text-[var(--text-muted)]">Daily limit</dt>
              <dd className="text-[var(--text-h)]">{limitText(c.phone?.messagingLimit)}</dd>
              <dt className="text-[var(--text-muted)]">Status</dt>
              <dd className="text-[var(--text-h)]">{humanize(c.phone?.status)}</dd>
              <dt className="text-[var(--text-muted)]">WhatsApp account</dt>
              <dd className="break-words text-[var(--text-h)]">{c.waba?.name ?? 'Not reported'}</dd>
              <dt className="text-[var(--text-muted)]">Business check</dt>
              <dd className="text-[var(--text-h)]">{humanize(c.waba?.businessVerificationStatus)}</dd>
              <dt className="text-[var(--text-muted)]">Receiving messages</dt>
              <dd className="text-[var(--text-h)]">{c.webhook.subscribed === null ? 'Not reported' : c.webhook.subscribed ? 'Yes' : 'No'}</dd>
              <dt className="text-[var(--text-muted)]">Chats, last 24 h</dt>
              <dd className="text-[var(--text-h)]">{c.chatsMessagedLast24h.toLocaleString()} messaged</dd>
            </dl>
            <p className="text-[11.5px] text-[var(--text-muted)]">Checked {formatDateTime(c.checkedAt)}. The name and number shown in the CRM are updated from this.</p>
          </>
        )}
      </Dialog.Body>
      <Dialog.Footer>
        {!check.isFetching && (
          <Button variant="secondary" onClick={() => void check.refetch()}>
            Check again
          </Button>
        )}
        <Button onClick={onClose}>Close</Button>
      </Dialog.Footer>
    </Dialog>
  )
}
