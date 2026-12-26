import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Mail } from 'lucide-react'
import { fetchEmailBatches } from '@/api/crmApi'
import { useZeptomailStatus } from '@/api/queries'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { errorText } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { ListToolbar } from '../ListToolbar'
import { SendCard } from '../SendCard'
import { StatStrip } from '../StatStrip'
import { BATCH_STATUS } from './emailUi'

/** The Email tab of Broadcasts: the latest bulk sends and how they went. */
export function EmailBatches() {
  const navigate = useNavigate()
  const status = useZeptomailStatus()
  const configured = status.data?.configured ?? false
  const [search, setSearch] = useState('')
  const query = useQuery({
    queryKey: ['email-batches', 'list'],
    queryFn: () => fetchEmailBatches(),
    enabled: configured,
    refetchInterval: (q) => (q.state.data?.items.some((b) => b.status !== 'completed') ? 5000 : false),
  })
  const batches = query.data?.items ?? []
  const term = search.trim().toLowerCase()
  const visible = batches.filter((b) => !term || b.template_label.toLowerCase().includes(term) || (b.created_by_name ?? '').toLowerCase().includes(term))

  const totals = [
    { label: 'Emails sent', value: batches.reduce((n, b) => n + b.sent_count, 0).toLocaleString() },
    { label: 'Bulk sends', value: batches.length.toLocaleString(), note: `${batches.filter((b) => b.status !== 'completed').length} in progress` },
  ]

  const failed = status.isError ? status : query.isError && !query.data ? query : null
  if (failed) {
    return (
      <div className="space-y-3 py-10 text-center">
        <p role="alert" className="text-[13px] text-[var(--error)]">
          {errorText(failed.error)}
        </p>
        <Button variant="secondary" size="sm" onClick={() => void failed.refetch()}>
          Try again
        </Button>
      </div>
    )
  }
  if (status.isLoading || (configured && query.isLoading)) return <PageLoader />
  if (!configured) {
    return <Empty>Email sending isn't set up yet. Connect it in Admin → Email (ZeptoMail).</Empty>
  }

  return (
    <>
      <StatStrip channel="email" totals={totals} />
      <ListToolbar
        search={search}
        onSearch={setSearch}
        placeholder="Search by template or sender…"
        onNew={() => navigate('/admin/broadcasts/email/new')}
        newLabel="New email campaign"
        summary="Latest 30 bulk sends; the totals cover only these."
      />
      {visible.length === 0 ? (
        <Empty>{batches.length === 0 ? 'No bulk emails yet.' : 'No sends match.'}</Empty>
      ) : (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {visible.map((b) => (
            <li key={b.id}>
              <SendCard
                to={`/admin/broadcasts/email/${b.id}`}
                title={b.template_label}
                badge={<Badge tone={BATCH_STATUS[b.status].tone}>{BATCH_STATUS[b.status].label}</Badge>}
                line={`${formatDateTime(b.created_at)} · ${b.total_count.toLocaleString()} people${b.created_by_name ? ` · ${b.created_by_name}` : ''}`}
                parts={[
                  { label: 'Sent', count: b.sent_count, of: b.total_count, color: 'var(--success)' },
                  { label: 'Failed', count: b.failed_count, of: b.total_count, color: 'var(--error)' },
                  { label: 'Waiting', count: b.pending_count, of: b.total_count, color: '#d97706' },
                ]}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center text-[13px] text-[var(--text-muted)]">
      <Mail size={24} aria-hidden />
      <p>{children}</p>
    </div>
  )
}
