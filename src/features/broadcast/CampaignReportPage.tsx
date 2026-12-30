import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CheckCheck, Eye, Pencil, RotateCcw, Search, Send, Trash2, XCircle } from 'lucide-react'
import { fetchCampaign, type Campaign, type RecipientStatus } from '@/api/broadcastsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { TeamHeader } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { cn } from '@/lib/utils'
import { audienceText, CAMPAIGN_STATUS, canRetry, messageText, percent, RECIPIENT_STATUS } from './broadcastUi'
import { DeleteCampaignDialog, RetryDialog } from './CampaignActions'

const SHOWN_AT_ONCE = 50
const FILTERS: (RecipientStatus | '')[] = ['', 'queued', 'sent', 'delivered', 'read', 'failed']

/** One campaign: how it went, who got it, and why a message failed. */
export function CampaignReportPage() {
  const { campaignId = '' } = useParams()
  const query = useQuery({
    queryKey: ['broadcast', campaignId],
    queryFn: () => fetchCampaign(campaignId),
    // Delivered and read ticks keep arriving after sending finishes.
    refetchInterval: (q) => (q.state.data?.status === 'sending' ? 5000 : 20_000),
  })
  const campaign = query.data

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <TeamHeader title="Campaign report" backTo="/admin/broadcasts" />
      <div className="mx-auto w-full max-w-4xl space-y-3 px-4 pb-10 pt-3 md:px-6">
        {campaign ? (
          <Report campaign={campaign} />
        ) : query.isError ? (
          <div className="space-y-3 py-10 text-center">
            <p role="alert" className="text-[13px] text-[var(--error)]">
              {errorText(query.error)}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <PageLoader />
        )}
      </div>
    </div>
  )
}

function Report({ campaign }: { campaign: Campaign }) {
  const navigate = useNavigate()
  const [retrying, setRetrying] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [status, setStatus] = useState<RecipientStatus | ''>('')
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(SHOWN_AT_ONCE)

  const term = search.trim().toLowerCase()
  const matching = campaign.recipients.filter((r) => !term || r.chatId.includes(term) || r.firstName.toLowerCase().includes(term))
  const visible = matching.filter((r) => !status || r.status === status)

  const stats = [
    { label: 'Processed', count: campaign.processed, of: campaign.targeted, icon: Send, color: 'var(--accent)' },
    { label: 'Delivered', count: campaign.delivered, of: campaign.processed, icon: CheckCheck, color: 'var(--success)' },
    { label: 'Read', count: campaign.opened, of: campaign.delivered, icon: Eye, color: '#0ea5e9' },
    { label: 'Failed', count: campaign.unreached, of: campaign.targeted, icon: XCircle, color: 'var(--error)' },
  ]
  const details = [
    ['Audience', audienceText(campaign)],
    ['Included labels', campaign.includedLabels.join(', ') || 'No filter'],
    ['Excluded labels', campaign.excludedLabels.join(', ') || 'None'],
    ['Country', campaign.country || 'Any'],
    ['Only recently added', campaign.recentSubscriberFilter ? 'Yes' : 'No'],
    ['Label added after', campaign.assignLabelAfterBroadcast || 'None'],
    [campaign.status === 'scheduled' ? 'Sends at' : 'Started', formatDateTime(campaign.startedAt ?? campaign.scheduledAt)],
    ['Created', formatDateTime(campaign.createdAt)],
  ]

  const card = 'rounded-3xl bg-[var(--surface)] shadow-sm ring-1 ring-[var(--border)]'
  const hasActions = campaign.status !== 'sending' || canRetry(campaign)

  return (
    <>
      <section className={cn(card, 'space-y-2.5 p-4')}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 break-words text-[17px] font-bold leading-snug text-[var(--text-h)]">{campaign.name}</h2>
          <Badge tone={CAMPAIGN_STATUS[campaign.status].tone}>{CAMPAIGN_STATUS[campaign.status].label}</Badge>
        </div>
        <p className="text-[13px] text-[var(--text-h)]">
          <b>{campaign.targeted.toLocaleString()}</b> {campaign.status === 'scheduled' ? 'expected recipients (chosen again when it sends)' : `recipient${campaign.targeted === 1 ? '' : 's'}`}
          {campaign.status === 'sending' && campaign.pending > 0 ? ` · ${campaign.pending.toLocaleString()} still to send` : ''}
        </p>
        {campaign.error && (
          <p className="flex items-start gap-2 rounded-2xl bg-[var(--error-bg)] px-3 py-2 text-[12.5px] text-[var(--error)]">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden /> <span className="min-w-0 break-words">{campaign.error}</span>
          </p>
        )}
        {hasActions && (
          <div className="flex gap-2 border-t border-[var(--border)] pt-3">
            {campaign.status === 'scheduled' && (
              <Button className="h-11 flex-1 justify-center gap-1.5 rounded-full" onClick={() => navigate(`/admin/broadcasts/${campaign.id}/edit`)}>
                <Pencil size={15} /> Edit
              </Button>
            )}
            {canRetry(campaign) && (
              <Button className="h-11 flex-1 justify-center gap-1.5 rounded-full" onClick={() => setRetrying(true)}>
                <RotateCcw size={15} /> {campaign.processed === 0 ? 'Retry campaign' : 'Retry failed'}
              </Button>
            )}
            {campaign.status !== 'sending' && (
              <Button variant="secondary" className="h-11 flex-1 justify-center gap-1.5 rounded-full text-[var(--error)]" onClick={() => setDeleting(true)}>
                <Trash2 size={15} /> Delete
              </Button>
            )}
          </div>
        )}
      </section>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className={cn(card, 'p-3')}>
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ color: s.color, background: `color-mix(in oklab, ${s.color} 14%, transparent)` }}>
                <s.icon size={16} aria-hidden />
              </span>
              <p className="text-[13px] font-semibold text-[var(--text-h)]">{s.label}</p>
            </div>
            <p className="mt-2 font-mono-num text-[22px] font-semibold leading-none text-[var(--text-h)]">
              {s.count.toLocaleString()} <span className="text-[12px] font-medium text-[var(--text-muted)]">of {s.of.toLocaleString()}</span>
            </p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-hover)]">
              <div className="h-full rounded-full" style={{ width: `${percent(s.count, s.of)}%`, background: s.color }} />
            </div>
          </div>
        ))}
      </div>

      <section className={cn(card, 'p-4')}>
        <h3 className="text-[14px] font-semibold text-[var(--text-h)]">Message</h3>
        <p className="mt-2 whitespace-pre-wrap break-words rounded-2xl rounded-tl-sm bg-[var(--accent-bg)] px-3.5 py-2.5 text-[13.5px] text-[var(--text-h)]">{messageText(campaign)}</p>
        <dl className="mt-2 divide-y divide-[var(--border)]">
          {details.map(([label, value]) => (
            <div key={label} className="flex items-start justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-[13px] text-[var(--text-muted)]">{label}</dt>
              <dd className="min-w-0 break-words text-right text-[13px] font-semibold text-[var(--text-h)]">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <h3 className="pt-1 text-[15px] font-semibold text-[var(--text-h)]">Recipients</h3>
      {campaign.recipients.length === 0 ? (
        <p className={cn(card, 'px-4 py-6 text-center text-[13px] text-[var(--text-muted)]')}>{campaign.status === 'scheduled' ? 'Recipients are listed once it starts sending.' : 'Nobody was sent to.'}</p>
      ) : (
        <>
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setLimit(SHOWN_AT_ONCE)
              }}
              placeholder="Search by name or number…"
              aria-label="Search recipients"
              className="h-11 rounded-full pl-11"
            />
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6" role="group" aria-label="Filter recipients">
            {FILTERS.map((value) => (
              <button
                key={value || 'all'}
                type="button"
                aria-pressed={status === value}
                onClick={() => {
                  setStatus(value)
                  setLimit(SHOWN_AT_ONCE)
                }}
                className={cn('flex min-h-14 flex-col items-center justify-center rounded-2xl px-1', status === value ? 'bg-[var(--accent)] text-white shadow-sm' : 'bg-[var(--surface)] text-[var(--text-h)] ring-1 ring-[var(--border)]')}
              >
                <span className="font-mono-num text-[17px] font-semibold leading-tight">{(value ? matching.filter((r) => r.status === value).length : matching.length).toLocaleString()}</span>
                <span className="text-[12px] font-medium leading-tight">{value ? RECIPIENT_STATUS[value].label : 'All'}</span>
              </button>
            ))}
          </div>
          {visible.length === 0 ? (
            <p className="py-4 text-center text-[13px] text-[var(--text-muted)]">Nobody matches.</p>
          ) : (
            <ul className={cn(card, 'divide-y divide-[var(--border)] overflow-hidden')}>
              {visible.slice(0, limit).map((r) => (
                <li key={r.id} className="flex gap-3 px-3.5 py-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[15px] font-semibold uppercase text-[var(--accent-strong)]" aria-hidden>
                    {r.firstName.trim().charAt(0) || '#'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-[14px] font-semibold text-[var(--text-h)]">{r.firstName || 'No name'}</p>
                      <Badge tone={RECIPIENT_STATUS[r.status].tone}>{RECIPIENT_STATUS[r.status].label}</Badge>
                    </div>
                    <p className="text-[12.5px] text-[var(--text-h)]">+{r.chatId.replace(/^\+/, '')}</p>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      {r.openedAt ? `Read ${formatDateTime(r.openedAt)}` : r.deliveredAt ? `Delivered ${formatDateTime(r.deliveredAt)}` : r.sentAt ? `Sent ${formatDateTime(r.sentAt)}` : r.failedAt ? `Failed ${formatDateTime(r.failedAt)}` : ''}
                    </p>
                    {r.status === 'failed' && r.error && <p className="mt-1 break-words text-[12.5px] text-[var(--error)]">{r.error}</p>}
                    {r.status === 'failed' && r.errorHint && <p className="break-words text-[12px] text-[var(--text-muted)]">{r.errorHint}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {visible.length > limit && (
            <Button variant="secondary" className="h-11 w-full justify-center rounded-full" onClick={() => setLimit((n) => n + SHOWN_AT_ONCE)}>
              Show more ({(visible.length - limit).toLocaleString()} left)
            </Button>
          )}
        </>
      )}

      {retrying && <RetryDialog campaign={campaign} onClose={() => setRetrying(false)} />}
      {deleting && <DeleteCampaignDialog campaign={campaign} onClose={() => setDeleting(false)} onDeleted={() => navigate('/admin/broadcasts', { replace: true })} />}
    </>
  )
}
