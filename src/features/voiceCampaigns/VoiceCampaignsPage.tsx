import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Megaphone, Plus } from 'lucide-react'
import { fetchCampaignsPage, type CampaignStatus, type VoiceCampaign } from '@/api/voiceCampaignsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { PageLoader } from '@/components/ui/Spinner'
import { Chips } from '@/features/voiceCalls/Chips'
import { percent } from '@/features/voiceCalls/callsUi'
import { TeamHeader } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { usePagedList } from '@/lib/usePagedList'
import { useAuthStore } from '@/store/useAuthStore'
import { IST, STATUS, STATUS_CHIPS } from './campaignUi'

const PER_PAGE = 20

/** Admin: every AI voice campaign, newest first. */
export function VoiceCampaignsPage() {
  const navigate = useNavigate()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const [status, setStatus] = useState<'' | CampaignStatus>('')
  const list = usePagedList<VoiceCampaign>({
    queryKey: ['voice-campaigns', businessId, status],
    fetchPage: async (page) => {
      const r = await fetchCampaignsPage({ page, per_page: PER_PAGE, status: status || undefined })
      return { items: r.items, page: r.page, totalPages: Math.max(1, Math.ceil(r.total / r.per_page)), total: r.total }
    },
    // A running campaign's numbers change by themselves.
    refetchInterval: 30_000,
  })

  return (
    <div className="flex h-full flex-col">
      <TeamHeader title="Voice campaigns" subtitle="An AI agent phones a list of contacts." backTo="/admin/voice" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          <Button size="sm" onClick={() => navigate('/admin/voice/campaigns/new')}>
            <Plus size={14} /> New campaign
          </Button>
          <Chips label="Status" value={status} options={STATUS_CHIPS} onChange={setStatus} />

          {list.isLoading ? (
            <PageLoader />
          ) : list.isError && list.items.length === 0 ? (
            <p role="alert" className="py-10 text-center text-[13px] text-[var(--error)]">
              {errorText(list.error)}
            </p>
          ) : list.items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[var(--border)] px-4 py-10 text-center">
              <Megaphone size={22} className="text-[var(--text-muted)]" />
              <p className="text-[14px] font-semibold text-[var(--text-h)]">{status ? 'No campaigns with this status' : 'No voice campaigns yet'}</p>
              {!status && <p className="max-w-sm text-[12.5px] text-[var(--text-muted)]">A campaign phones a group of your contacts with one of your call purposes. You check everything before it starts.</p>}
            </div>
          ) : (
            <ul className="space-y-2.5">
              {list.items.map((c) => (
                <li key={c.id}>
                  <Link to={`/admin/voice/campaigns/${c.id}`} className="flex items-start gap-3 rounded-2xl bg-[var(--surface)] p-3 ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)]">
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="break-words text-[14px] font-semibold text-[var(--text-h)]">{c.name}</span>
                        <Badge tone={STATUS[c.status].tone}>{STATUS[c.status].label}</Badge>
                      </span>
                      <span className="block break-words text-[12px] text-[var(--text-muted)]">
                        {[c.agent_name, `${formatDateTime(c.start_at, IST)} to ${formatDateTime(c.end_at, IST)}`].filter(Boolean).join(' · ')}
                      </span>
                      <span className="mt-1 block text-[12.5px] text-[var(--text)]">
                        {c.estimated_count.toLocaleString()} contacts · {c.counts.attempts.toLocaleString()} calls made · {percent(c.answer_rate)} answered
                      </span>
                    </span>
                    <ChevronRight size={16} className="mt-2 shrink-0 text-[var(--text-muted)]" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <InfiniteScrollFooter hasNextPage={Boolean(list.hasNextPage)} isFetchingNextPage={list.isFetchingNextPage} onLoadMore={() => void list.fetchNextPage()} />
        </div>
      </div>
    </div>
  )
}
