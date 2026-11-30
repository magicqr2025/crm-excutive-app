import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { fetchCampaign, type Campaign, type RecipientStatus } from '@/api/broadcastsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { chipClass } from '@/features/reports/reportStyles'
import { TeamHeader } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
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
      <TeamHeader title="Campaign report" subtitle={campaign?.name} backTo="/admin/broadcasts" />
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
    { label: 'Processed', count: campaign.processed, of: campaign.targeted },
    { label: 'Delivered', count: campaign.delivered, of: campaign.processed },
    { label: 'Read', count: campaign.opened, of: campaign.delivered },
    { label: 'Failed', count: campaign.unreached, of: campaign.targeted },
  ]
  const details = [
    ['Message', messageText(campaign)],
    ['Audience', audienceText(campaign)],
    ['Included labels', campaign.includedLabels.join(', ') || 'No filter'],
    ['Excluded labels', campaign.excludedLabels.join(', ') || 'None'],
    ['Country', campaign.country || 'Any'],
    ['Only recently added', campaign.recentSubscriberFilter ? 'Yes' : 'No'],
    ['Label added after', campaign.assignLabelAfterBroadcast || 'None'],
    [campaign.status === 'scheduled' ? 'Sends at' : 'Started', formatDateTime(campaign.startedAt ?? campaign.scheduledAt)],
    ['Created', formatDateTime(campaign.createdAt)],
  ]

  return (
    <>
      <section className="space-y-2 rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="min-w-0 break-words text-[15px] font-semibold text-[var(--text-h)]">{campaign.name}</h2>
          <Badge tone={CAMPAIGN_STATUS[campaign.status].tone}>{CAMPAIGN_STATUS[campaign.status].label}</Badge>
        </div>
        <p className="text-[13px] text-[var(--text-muted)]">
          {campaign.targeted.toLocaleString()} {campaign.status === 'scheduled' ? 'expected recipients (chosen again when it sends)' : `recipient${campaign.targeted === 1 ? '' : 's'}`}
          {campaign.status === 'sending' && campaign.pending > 0 ? ` · ${campaign.pending.toLocaleString()} still to send` : ''}
        </p>
        {campaign.error && (
          <p className="flex items-start gap-2 rounded-lg bg-[var(--error-bg)] px-3 py-2 text-[12.5px] text-[var(--error)]">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden /> <span className="min-w-0 break-words">{campaign.error}</span>
          </p>
        )}
      </section>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl bg-[var(--surface)] px-3 py-2.5 ring-1 ring-[var(--border)]">
            <p className="text-[12px] text-[var(--text-muted)]">{s.label}</p>
            <p className="text-[18px] font-semibold tabular-nums text-[var(--text-h)]">
              {s.count.toLocaleString()} <span className="text-[12px] font-normal text-[var(--text-muted)]">of {s.of.toLocaleString()}</span>
            </p>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--surface-hover)]">
              <div className="h-full rounded-full" style={{ width: `${percent(s.count, s.of)}%`, background: s.label === 'Failed' ? 'var(--error)' : 'var(--accent)' }} />
            </div>
          </div>
        ))}
      </div>

      <dl className="grid grid-cols-2 gap-3 rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)] sm:grid-cols-3">
        {details.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-[12px] text-[var(--text-muted)]">{label}</dt>
            <dd className="break-words text-[13px] font-medium text-[var(--text-h)]">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-2">
        {campaign.status === 'scheduled' && (
          <Button className="h-11 gap-1.5" onClick={() => navigate(`/admin/broadcasts/${campaign.id}/edit`)}>
            <Pencil size={15} /> Edit
          </Button>
        )}
        {canRetry(campaign) && (
          <Button className="h-11 gap-1.5" onClick={() => setRetrying(true)}>
            <RotateCcw size={15} /> {campaign.processed === 0 ? 'Retry campaign' : 'Retry failed'}
          </Button>
        )}
        {campaign.status !== 'sending' && (
          <Button variant="secondary" className="h-11 gap-1.5 text-[var(--error)]" onClick={() => setDeleting(true)}>
            <Trash2 size={15} /> Delete
          </Button>
        )}
      </div>

      <h3 className="pt-1 text-[14px] font-semibold text-[var(--text-h)]">Recipients</h3>
      {campaign.recipients.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">{campaign.status === 'scheduled' ? 'Recipients are listed once it starts sending.' : 'Nobody was sent to.'}</p>
      ) : (
        <>
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setLimit(SHOWN_AT_ONCE)
            }}
            placeholder="Search by name or number…"
            aria-label="Search recipients"
            className="h-11"
          />
          <div className="scrollbar-thin flex gap-1.5 overflow-x-auto pb-1" aria-label="Filter recipients">
            {FILTERS.map((value) => (
              <button
                key={value || 'all'}
                type="button"
                aria-pressed={status === value}
                onClick={() => {
                  setStatus(value)
                  setLimit(SHOWN_AT_ONCE)
                }}
                className={chipClass(status === value)}
              >
                {value ? RECIPIENT_STATUS[value].label : 'All'} ({value ? matching.filter((r) => r.status === value).length : matching.length})
              </button>
            ))}
          </div>
          <ul className="space-y-2">
            {visible.slice(0, limit).map((r) => (
              <li key={r.id} className="space-y-1 rounded-xl bg-[var(--surface)] px-3.5 py-2.5 ring-1 ring-[var(--border)]">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-[13.5px] font-medium text-[var(--text-h)]">{r.firstName || 'No name'}</p>
                  <Badge tone={RECIPIENT_STATUS[r.status].tone}>{RECIPIENT_STATUS[r.status].label}</Badge>
                </div>
                <p className="text-[12px] text-[var(--text-muted)]">
                  +{r.chatId.replace(/^\+/, '')}
                  {r.openedAt ? ` · read ${formatDateTime(r.openedAt)}` : r.deliveredAt ? ` · delivered ${formatDateTime(r.deliveredAt)}` : r.sentAt ? ` · sent ${formatDateTime(r.sentAt)}` : r.failedAt ? ` · failed ${formatDateTime(r.failedAt)}` : ''}
                </p>
                {r.status === 'failed' && r.error && <p className="break-words text-[12.5px] text-[var(--error)]">{r.error}</p>}
                {r.status === 'failed' && r.errorHint && <p className="break-words text-[12px] text-[var(--text-muted)]">{r.errorHint}</p>}
              </li>
            ))}
          </ul>
          {visible.length === 0 && <p className="py-4 text-center text-[13px] text-[var(--text-muted)]">Nobody matches.</p>}
          {visible.length > limit && (
            <Button variant="secondary" className="h-11 w-full justify-center" onClick={() => setLimit((n) => n + SHOWN_AT_ONCE)}>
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
