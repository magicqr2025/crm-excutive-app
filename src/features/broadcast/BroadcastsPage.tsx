import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Megaphone } from 'lucide-react'
import { botLabel, fetchBots } from '@/api/botsApi'
import { fetchCampaigns, type CampaignStatus } from '@/api/broadcastsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { errorText } from '@/features/team/teamUtils'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { formatDateTime } from '@/lib/dateFormat'
import { useAuthStore } from '@/store/useAuthStore'
import { CAMPAIGN_STATUS } from './broadcastUi'
import { ChannelCards } from './ChannelCards'
import { ListToolbar } from './ListToolbar'
import { SendCard } from './SendCard'
import { EmailBatches } from './email/EmailBatches'
import { StatStrip } from './StatStrip'
import { VoiceTotals } from './VoiceTotals'

const FILTERS: (CampaignStatus | '')[] = ['', 'scheduled', 'sending', 'completed', 'failed']

/** Admin: the WhatsApp campaigns of a number, and the bulk emails, with how they went. */
export function BroadcastsPage() {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const bots = useQuery({ queryKey: ['bots', businessId], queryFn: fetchBots })
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  // Kept in the address, so a report can lead back to the same tab.
  const channelParam = params.get('channel')
  const channel = channelParam === 'email' || channelParam === 'voice' ? channelParam : 'whatsapp'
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
  // Both cover every campaign, whatever is filtered.
  const totals = [
    { label: 'Messages sent', value: campaigns.reduce((n, c) => n + c.processed, 0).toLocaleString() },
    { label: 'Campaigns', value: campaigns.length.toLocaleString(), note: `${campaigns.filter((c) => c.status === 'completed').length} completed` },
  ]

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl space-y-2.5 px-3 pb-8 pt-3 md:px-6">
        <ChannelCards
          bot={bot}
          botsLoaded={Boolean(bots.data)}
          channel={channel}
          // The chosen WhatsApp number is kept while looking at the other tab.
          onChannel={(next) => {
            const nextParams = new URLSearchParams(params)
            if (next !== 'whatsapp') nextParams.set('channel', next)
            else nextParams.delete('channel')
            setParams(nextParams, { replace: true })
          }}
        />
        {channel === 'email' ? (
          <EmailBatches />
        ) : channel === 'voice' ? (
          <VoiceTotals />
        ) : (
          <>
            {bots.data && bots.data.length > 1 && (
              <ChoiceField label="WhatsApp number" value={bot?.id ?? ''} options={bots.data.map((b) => ({ value: b.id, label: botLabel(b) }))} onChange={(id) => setParams({ bot: id }, { replace: true })} />
            )}
            {/* Only once the list has loaded: zeros before that would read as real figures. */}
            {query.data && <StatStrip channel="whatsapp" totals={totals} />}
            <ListToolbar
              search={search}
              onSearch={setSearch}
              placeholder="Search campaigns…"
              filter={{
                value: status,
                onChange: (value) => setStatus(value as CampaignStatus | ''),
                options: FILTERS.map((value) => ({
                  value,
                  label: value ? CAMPAIGN_STATUS[value].label : 'All',
                  count: value ? campaigns.filter((c) => c.status === value).length : campaigns.length,
                })),
              }}
              onNew={bot?.meta ? () => navigate(`/admin/broadcasts/new?bot=${bot.id}`) : undefined}
              newLabel="New WhatsApp campaign"
              summary={`${visible.length} campaign${visible.length === 1 ? '' : 's'}`}
            />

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
              <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {visible.map((c) => (
                  <li key={c.id}>
                    <SendCard
                      to={`/admin/broadcasts/${c.id}`}
                      title={c.name}
                      badge={<Badge tone={CAMPAIGN_STATUS[c.status].tone}>{CAMPAIGN_STATUS[c.status].label}</Badge>}
                      line={`${c.status === 'scheduled' ? 'Sends ' : ''}${formatDateTime(c.status === 'scheduled' ? c.scheduledAt : (c.startedAt ?? c.scheduledAt))} · ${c.targeted.toLocaleString()} ${c.status === 'scheduled' ? 'expected' : 'people'}${c.config?.audienceType === 'session' && (c.config.sessionWindowHours ?? 24) === 24 ? ' · 24 hours' : ''}`}
                      parts={
                        c.status === 'scheduled'
                          ? []
                          : [
                              { label: 'Delivered', count: c.delivered, of: c.processed, color: 'var(--success)' },
                              { label: 'Read', count: c.opened, of: c.delivered, color: '#0ea5e9' },
                              { label: 'Failed', count: c.unreached, of: c.targeted, color: 'var(--error)' },
                            ]
                      }
                      error={c.error ?? undefined}
                    />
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
