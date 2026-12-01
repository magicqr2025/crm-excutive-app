import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Megaphone } from 'lucide-react'
import { botLabel, fetchBots } from '@/api/botsApi'
import { fetchCampaigns, type CampaignStatus } from '@/api/broadcastsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { chipClass } from '@/features/reports/reportStyles'
import { TeamHeader } from '@/features/team/teamParts'
import { errorText, SELECT_CLASSES } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { useAuthStore } from '@/store/useAuthStore'
import { audienceText, CAMPAIGN_STATUS, percent } from './broadcastUi'
import { ChannelCards } from './ChannelCards'
import { EmailBatches } from './email/EmailBatches'

const FILTERS: (CampaignStatus | '')[] = ['', 'scheduled', 'sending', 'completed', 'failed']

/** Admin: the WhatsApp campaigns of a number, and the bulk emails, with how they went. */
export function BroadcastsPage() {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const bots = useQuery({ queryKey: ['bots', businessId], queryFn: fetchBots })
  const [params, setParams] = useSearchParams()
  // Kept in the address, so a report can lead back to the same tab.
  const channel = params.get('channel') === 'email' ? 'email' : 'whatsapp'
  const bot = bots.data?.find((b) => b.id === params.get('bot')) ?? bots.data?.find((b) => b.meta) ?? bots.data?.[0]
  const [status, setStatus] = useState<CampaignStatus | ''>('')
  const [search, setSearch] = useState('')

  const query = useQuery({
    queryKey: ['broadcasts', businessId, bot?.id],
    queryFn: () => fetchCampaigns(bot!.id),
    enabled: Boolean(bot),
    // Progress while one sends; a slower look while one waits for its time.
    refetchInterval: (q) => (q.state.data?.some((c) => c.status === 'sending') ? 5000 : q.state.data?.some((c) => c.status === 'scheduled') ? 30_000 : false),
  })
  const campaigns = query.data ?? []
  const term = search.trim().toLowerCase()
  const visible = campaigns.filter((c) => (!status || c.status === status) && (!term || c.name.toLowerCase().includes(term)))
  const failed = bots.isError ? bots : query.isError && !query.data ? query : null
  // The same four totals, worked out the same way, as the admin web app. They cover every campaign, whatever is filtered.
  const sum = (key: 'processed' | 'delivered' | 'opened' | 'unreached') => campaigns.reduce((n, c) => n + c[key], 0)
  const processed = sum('processed')
  const totals = [
    { label: 'Campaigns', value: campaigns.length.toLocaleString(), note: `${campaigns.filter((c) => c.status === 'completed').length} completed` },
    { label: 'Messages sent', value: processed.toLocaleString() },
    { label: 'Avg. read rate', value: `${percent(sum('opened'), sum('delivered'))}%` },
    { label: 'Failed / unreached', value: `${percent(sum('unreached'), processed)}%`, tone: sum('unreached') > 0 ? 'text-[var(--error)]' : '' },
  ]

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <TeamHeader title="Broadcasts" subtitle={channel === 'email' ? 'Bulk emails.' : bot ? botLabel(bot) : 'WhatsApp campaigns.'} backTo="/admin" />
      <div className="mx-auto w-full max-w-5xl space-y-3 px-4 pb-10 pt-3 md:px-6">
        <ChannelCards
          bot={bot}
          botsLoaded={Boolean(bots.data)}
          campaigns={query.data}
          channel={channel}
          // The chosen WhatsApp number is kept while looking at the other tab.
          onChannel={(next) => {
            const nextParams = new URLSearchParams(params)
            if (next === 'email') nextParams.set('channel', next)
            else nextParams.delete('channel')
            setParams(nextParams, { replace: true })
          }}
        />
        {channel === 'email' ? (
          <EmailBatches />
        ) : (
          <>
            {bots.data && bots.data.length > 1 && (
              <select value={bot?.id ?? ''} onChange={(e) => setParams({ bot: e.target.value }, { replace: true })} aria-label="WhatsApp number" className={`${SELECT_CLASSES} h-11 w-full`}>
                {bots.data.map((b) => (
                  <option key={b.id} value={b.id}>
                    {botLabel(b)}
                  </option>
                ))}
              </select>
            )}
            {/* Only once the list has loaded: zeros before that would read as real figures. */}
            {query.data && (
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {totals.map((t) => (
                  <div key={t.label} className="flex flex-col rounded-2xl bg-[var(--surface)] px-3.5 py-3 ring-1 ring-[var(--border)]">
                    <dt className="order-2 text-[12px] text-[var(--text-muted)]">
                      {t.label}
                      {t.note ? ` · ${t.note}` : ''}
                    </dt>
                    <dd className={`text-[22px] font-semibold tabular-nums text-[var(--text-h)] ${t.tone ?? ''}`}>{t.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search campaigns…" aria-label="Search campaigns" className="h-11" />
            <div className="scrollbar-thin flex gap-1.5 overflow-x-auto pb-1" aria-label="Filter by status">
              {FILTERS.map((value) => (
                <button key={value || 'all'} type="button" aria-pressed={status === value} onClick={() => setStatus(value)} className={chipClass(status === value)}>
                  {value ? CAMPAIGN_STATUS[value].label : 'All'} ({value ? campaigns.filter((c) => c.status === value).length : campaigns.length})
                </button>
              ))}
            </div>

            {failed ? (
              <div className="space-y-3 py-10 text-center">
                <p role="alert" className="text-[13px] text-[var(--error)]">
                  {errorText(failed.error)}
                </p>
                <Button variant="secondary" size="sm" onClick={() => void failed.refetch()}>
                  Try again
                </Button>
              </div>
            ) : bots.isLoading || query.isLoading ? (
              <PageLoader />
            ) : visible.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center text-[13px] text-[var(--text-muted)]">
                <Megaphone size={24} aria-hidden />
                {!bot ? 'No WhatsApp number is set up yet.' : campaigns.length === 0 ? 'No campaigns on this number yet.' : 'No campaigns match.'}
              </div>
            ) : (
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {visible.map((c) => (
                  <li key={c.id}>
                    <Link to={`/admin/broadcasts/${c.id}`} className="flex h-full flex-col gap-2 rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)]">
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0 break-words text-[14.5px] font-semibold text-[var(--text-h)]">{c.name}</span>
                        <Badge tone={CAMPAIGN_STATUS[c.status].tone}>{CAMPAIGN_STATUS[c.status].label}</Badge>
                      </span>
                      <span className="text-[12px] text-[var(--text-muted)]">
                        {c.status === 'scheduled' ? 'Sends ' : ''}
                        {formatDateTime(c.status === 'scheduled' ? c.scheduledAt : (c.startedAt ?? c.scheduledAt))} · {audienceText(c)}
                      </span>
                      <span className="grid grid-cols-4 gap-1 text-center">
                        {[
                          [c.status === 'scheduled' ? 'Expected' : 'Recipients', c.targeted.toLocaleString(), ''],
                          ['Delivered', `${percent(c.delivered, c.processed)}%`, ''],
                          ['Read', `${percent(c.opened, c.delivered)}%`, ''],
                          ['Failed', c.unreached.toLocaleString(), c.unreached > 0 ? 'text-[var(--error)]' : ''],
                        ].map(([label, value, tone]) => (
                          <span key={label} className="rounded-lg bg-[var(--surface-hover)] px-1 py-1.5">
                            <span className={`block text-[14px] font-semibold tabular-nums text-[var(--text-h)] ${tone}`}>{value}</span>
                            <span className="block truncate text-[11px] text-[var(--text-muted)]">{label}</span>
                          </span>
                        ))}
                      </span>
                      {c.error && <span className="line-clamp-2 text-[12px] text-[var(--error)]">{c.error}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  )
}
