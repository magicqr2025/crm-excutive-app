import { useState } from 'react'
import { Check, ChevronDown, Plus, Power, QrCode, ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import type { PaymentLinkRow, PaymentLinkState, PaymentLinkStatus } from '@/api/collectApi'
import { PaymentLinkDialog } from '@/features/contacts/lead/PaymentLinkDialog'
import { errorText } from '@/features/team/teamUtils'
import { formatDate } from '@/lib/dateFormat'
import { cn } from '@/lib/utils'
import { usePaymentLinksPage, useTogglePaymentLink } from './collectQueries'
import { LinkShare } from './LinkShare'
import { ReviewPaymentDialog } from './ReviewPaymentDialog'
import { inr, paymentMessage, referenceText } from './paymentLinkText'
import { usePayOrigin } from './usePayOrigin'
import { usePayQr } from './usePayQr'

const FILTERS: { value: PaymentLinkStatus | ''; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'submitted', label: 'Awaiting approval' },
  { value: 'open', label: 'Not paid yet' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
]

const STATE: Record<PaymentLinkState, { label: string; tone: 'neutral' | 'accent' | 'success' | 'warning' | 'error' }> = {
  open: { label: 'Waiting for payment', tone: 'accent' },
  submitted: { label: 'Awaiting approval', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'error' },
  expired: { label: 'Expired', tone: 'neutral' },
  disabled: { label: 'Disabled', tone: 'neutral' },
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export function PaymentLinksPanel({ filter, onFilter }: { filter: PaymentLinkStatus | ''; onFilter: (filter: PaymentLinkStatus | '') => void }) {
  const { show } = useToast()
  const [creating, setCreating] = useState(false)
  const [filtering, setFiltering] = useState(false)
  const [sharing, setSharing] = useState<PaymentLinkRow | null>(null)
  const [reviewing, setReviewing] = useState<PaymentLinkRow | null>(null)
  const { items, summary, isLoading, isError, error, hasNextPage, isFetchingNextPage, fetchNextPage } = usePaymentLinksPage(filter || undefined)
  const toggle = useTogglePaymentLink()
  const origin = usePayOrigin()
  // The list refreshes while the share window is open, so a link paid meanwhile loses its payment QR.
  const payQr = usePayQr(sharing && (items.find((l) => l.id === sharing.id) ?? null))
  // The count follows the chosen filter on the server, so it is only meaningful on All and Awaiting approval.
  const awaiting = filter === '' || filter === 'submitted' ? (summary?.awaiting_count ?? 0) : 0

  function setDisabled(link: PaymentLinkRow, disabled: boolean) {
    toggle.mutate(
      { id: link.id, disabled },
      {
        onSuccess: () => show({ title: disabled ? 'Link disabled' : 'Link enabled', tone: 'success' }),
        onError: (e) => show({ title: errorText(e), tone: 'error' }),
      },
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFiltering(true)}
          aria-label="Filter links"
          aria-haspopup="dialog"
          className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[13.5px] font-medium text-[var(--text-h)] sm:max-w-60"
        >
          <span className="truncate">{FILTERS.find((f) => f.value === filter)?.label}</span>
          {awaiting > 0 && <Badge tone="warning">{awaiting}</Badge>}
          <ChevronDown size={16} aria-hidden className="ml-auto shrink-0 text-[var(--text-muted)]" />
        </button>
        <Button className="h-11 shrink-0 gap-1.5 rounded-xl sm:ml-auto" onClick={() => setCreating(true)}>
          <Plus size={16} /> New link
        </Button>
      </div>
      {filtering && (
        <Dialog open variant="sheet" onClose={() => setFiltering(false)} className="sm:max-w-sm">
          <Dialog.Header>
            <Dialog.Title>Show links</Dialog.Title>
            <Dialog.CloseButton onClose={() => setFiltering(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-1">
            {FILTERS.map((f) => (
              <button
                key={f.value || 'all'}
                type="button"
                aria-pressed={filter === f.value}
                onClick={() => {
                  onFilter(f.value)
                  setFiltering(false)
                }}
                className={cn('flex h-12 w-full items-center gap-2 rounded-xl px-3 text-left text-[14px]', filter === f.value ? 'bg-[var(--accent-bg)] font-semibold text-[var(--accent-strong)]' : 'text-[var(--text-h)] hover:bg-[var(--surface-hover)]')}
              >
                <span className="flex-1">
                  {f.label}
                  {f.value === 'submitted' && awaiting > 0 ? ` (${awaiting})` : ''}
                </span>
                {filter === f.value && <Check size={16} aria-hidden />}
              </button>
            ))}
          </Dialog.Body>
        </Dialog>
      )}

      {isLoading ? (
        <PageLoader />
      ) : isError && items.length === 0 ? (
        <p role="alert" className="py-10 text-center text-[13px] text-[var(--error)]">
          {errorText(error)}
        </p>
      ) : items.length === 0 ? (
        <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">{filter ? 'No links here.' : 'No payment links yet. Create one and send it to a client.'}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {items.map((link) => {
            const used = link.status !== 'open'
            const own = link.source === 'staff'
            return (
              <li key={link.id} className="flex min-w-0 flex-col gap-1 rounded-2xl bg-[var(--surface)] p-3 ring-1 ring-[var(--border)]">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 break-words text-[14px] font-semibold text-[var(--text-h)]">{link.contact_name ?? link.payer_name ?? 'Anyone with the link'}</p>
                  <Badge tone={STATE[link.state].tone}>{STATE[link.state].label}</Badge>
                </div>
                <p className="text-[13px] text-[var(--text)]">
                  <span className="font-mono-num text-[17px] font-semibold text-[var(--accent-strong)]">{used ? inr(link.paid_amount) : link.amount == null ? 'Client enters amount' : inr(link.amount)}</span>
                  {used && <span className="text-[var(--text-muted)]"> · {referenceText(link)}</span>}
                </p>
                <p className="break-words text-[12px] text-[var(--text-muted)]">
                  {own ? (link.created_by_name ? `By ${link.created_by_name} · ` : '') : 'Sent from your general payment page · '}
                  {formatDate(link.created_at)}
                  {!used && (link.expires_at ? ` · ${link.state === 'expired' ? 'expired' : 'expires'} ${when(link.expires_at)}` : ' · no expiry')}
                </p>
                {link.note && <p className="break-words text-[12px] text-[var(--text-muted)]">Note: {link.note}</p>}
                {link.review_note && <p className="break-words text-[12px] text-[var(--text-muted)]">Review note: {link.review_note}</p>}
                {(link.status === 'submitted' || (own && !used)) && (
                  <div className="mt-auto flex gap-2 border-t border-[var(--border)] pt-2 [&>button]:flex-1 [&>button]:justify-center">
                    {link.status === 'submitted' && (
                      <Button size="sm" className="h-10 gap-1.5" onClick={() => setReviewing(link)}>
                        <ShieldCheck size={14} /> Review
                      </Button>
                    )}
                    {own && link.state === 'open' && (
                      <Button size="sm" variant="secondary" className="h-10 gap-1.5" onClick={() => setSharing(link)} disabled={!origin}>
                        <QrCode size={14} /> Share / QR
                      </Button>
                    )}
                    {own && (link.state === 'open' || link.state === 'disabled') && (
                      <Button size="sm" variant="outline" className="h-10 gap-1.5" onClick={() => setDisabled(link, link.state === 'open')} disabled={toggle.isPending}>
                        <Power size={14} /> {link.state === 'disabled' ? 'Enable' : 'Disable'}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />

      <PaymentLinkDialog open={creating} onClose={() => setCreating(false)} />
      {sharing && origin && (
        <Dialog open onClose={() => setSharing(null)}>
          <Dialog.Header>
            <Dialog.Title>Share payment link</Dialog.Title>
            <Dialog.CloseButton onClose={() => setSharing(null)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-4">
            <div className="text-center">
              <p className="font-mono-num text-[24px] font-semibold text-[var(--text-h)]">{sharing.amount ? inr(sharing.amount) : 'Client enters the amount'}</p>
              {sharing.contact_name && <p className="text-[13px] text-[var(--text-muted)]">For {sharing.contact_name}</p>}
            </div>
            <LinkShare url={`${origin}/pay/l/${sharing.token}`} payQr={payQr} message={paymentMessage(`${origin}/pay/l/${sharing.token}`, sharing.amount, sharing.contact_name)} />
          </Dialog.Body>
          <Dialog.Footer>
            <Button onClick={() => setSharing(null)}>Done</Button>
          </Dialog.Footer>
        </Dialog>
      )}
      {reviewing && <ReviewPaymentDialog key={reviewing.id} link={reviewing} onClose={() => setReviewing(null)} />}
    </div>
  )
}
