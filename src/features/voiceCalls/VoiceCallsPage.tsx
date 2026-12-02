import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronRight, Headphones, Phone, PhoneOff } from 'lucide-react'
import type { VoiceCall, VoiceCallStatus } from '@/api/voiceApi'
import { fetchVoiceCallsPage } from '@/api/voiceReportsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { SearchBox } from '@/components/ui/SearchBox'
import { PageLoader } from '@/components/ui/Spinner'
import { CALL_STATUS, INTENT_LABEL, MAX_INTENTS_SHOWN, formatSeconds, scoreTone } from '@/features/contacts/lead/callUi'
import { TeamHeader } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { usePagedList } from '@/lib/usePagedList'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/useAuthStore'
import { Chips } from './Chips'
import { fromFor, RANGES, STATUS_CHIPS } from './callsUi'

const PER_PAGE = 20
const RANGE_OPTIONS = [...RANGES.map((r) => ({ value: r.days, label: r.label })), { value: 0, label: 'All time' }]

/** Admin: every AI voice call, newest first. */
export function VoiceCallsPage() {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const [params, setParams] = useSearchParams()
  // Opened from a campaign: only that campaign's calls.
  const campaignId = params.get('campaign') ?? ''
  const [status, setStatus] = useState<'' | VoiceCallStatus>('')
  const [search, setSearch] = useState('')
  const [days, setDays] = useState(campaignId ? 0 : 30)
  // The start time is worked out when a period is chosen, so the list isn't asked again on every redraw.
  const [from, setFrom] = useState(() => fromFor(campaignId ? 0 : 30))

  const list = usePagedList<VoiceCall>({
    queryKey: ['voice', 'admin-calls', businessId, status, search, from, campaignId],
    fetchPage: async (page) => {
      const r = await fetchVoiceCallsPage({ page, per_page: PER_PAGE, status: status || undefined, search: search || undefined, campaign_id: campaignId || undefined, from })
      return { items: r.items, page: r.page, totalPages: Math.max(1, Math.ceil(r.total / r.per_page)), total: r.total }
    },
    // Calls still in progress report back on their own.
    refetchInterval: 30_000,
  })

  return (
    <div className="flex h-full flex-col">
      <TeamHeader title="AI calls" subtitle={list.isLoading ? 'Every call your AI agents made.' : `${list.total.toLocaleString()} call${list.total === 1 ? '' : 's'}`} backTo="/admin/voice" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          {campaignId && (
            <p className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--accent-bg)] px-4 py-2.5 text-[12.5px] text-[var(--text-h)]">
              <span>Showing the calls of one campaign.</span>
              <button type="button" onClick={() => setParams({}, { replace: true })} className="h-8 shrink-0 font-semibold text-[var(--accent-strong)] underline">
                Show all calls
              </button>
            </p>
          )}
          <SearchBox value={search} placeholder="Name or number" onSubmit={setSearch} />
          <Chips label="Result" value={status} options={STATUS_CHIPS} onChange={setStatus} />
          <Chips
            label="Period"
            value={days}
            options={RANGE_OPTIONS}
            onChange={(d) => {
              setDays(d)
              setFrom(fromFor(d))
            }}
          />

          {list.isLoading ? (
            <PageLoader />
          ) : list.isError && list.items.length === 0 ? (
            <p role="alert" className="py-10 text-center text-[13px] text-[var(--error)]">
              {errorText(list.error)}
            </p>
          ) : list.items.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">{status || search || days ? 'No calls match this.' : 'No AI calls yet.'}</p>
          ) : (
            <ul className="space-y-2.5">
              {list.items.map((call) => (
                <CallRow key={call.id} call={call} />
              ))}
            </ul>
          )}
          <InfiniteScrollFooter hasNextPage={Boolean(list.hasNextPage)} isFetchingNextPage={list.isFetchingNextPage} onLoadMore={() => void list.fetchNextPage()} />
          {list.isError && list.items.length > 0 && (
            <div className="text-center">
              <Button variant="secondary" size="sm" onClick={() => void list.fetchNextPage()}>
                Could not load more. Try again
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function CallRow({ call }: { call: VoiceCall }) {
  const status = CALL_STATUS[call.status]
  const answered = call.status === 'connected'
  const intents = call.intents.map((i) => INTENT_LABEL[i] ?? i)
  return (
    <li>
      <Link to={`/admin/voice/calls/${call.id}`} className="flex items-start gap-3 rounded-2xl bg-[var(--surface)] p-3 ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)]">
        <span className={cn('mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full', answered ? 'bg-[var(--success-bg)] text-[var(--success)]' : 'bg-[var(--surface-hover)] text-[var(--text-muted)]')}>
          {answered || call.status === 'queued' ? <Phone size={16} /> : <PhoneOff size={16} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-[14px] font-semibold text-[var(--text-h)]">{call.contact_name ?? call.phone_masked}</span>
          <span className="block break-words text-[12px] text-[var(--text-muted)]">
            {[call.agent_name, call.campaign_name, formatDateTime(call.started_at ?? call.created_at)].filter(Boolean).join(' · ')}
          </span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone={status.tone}>{status.label}</Badge>
            {answered && <span className="text-[12px] tabular-nums text-[var(--text-muted)]">{formatSeconds(call.duration_seconds)}</span>}
            {call.score !== null && <Badge tone={scoreTone(call.score)}>Score {call.score}</Badge>}
            {intents.slice(0, MAX_INTENTS_SHOWN).map((label) => (
              <Badge key={label} tone="accent">
                {label}
              </Badge>
            ))}
            {intents.length > MAX_INTENTS_SHOWN && <Badge tone="neutral">+{intents.length - MAX_INTENTS_SHOWN}</Badge>}
            {call.has_recording && <Headphones size={13} className="text-[var(--text-muted)]" aria-label="Has a recording" />}
          </span>
          {(call.summary || call.failure_reason) && <span className="mt-1.5 line-clamp-2 block text-[12.5px] text-[var(--text)]">{call.summary ?? call.failure_reason}</span>}
        </span>
        <ChevronRight size={16} className="mt-3 shrink-0 text-[var(--text-muted)]" aria-hidden />
      </Link>
    </li>
  )
}
