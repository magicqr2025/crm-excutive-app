import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Mail } from 'lucide-react'
import { fetchEmailBatches } from '@/api/crmApi'
import { useZeptomailStatus } from '@/api/queries'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { errorText } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { percent } from '../broadcastUi'
import { BATCH_STATUS } from './emailUi'

/** The Email tab of Broadcasts: the latest bulk sends and how they went. */
export function EmailBatches() {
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

  const sent = batches.reduce((n, b) => n + b.sent_count, 0)
  const failedCount = batches.reduce((n, b) => n + b.failed_count, 0)
  // The same four totals, worked out the same way, as the admin web app.
  const totals = [
    { label: 'Bulk sends', value: batches.length.toLocaleString(), note: `${batches.filter((b) => b.status !== 'completed').length} in progress` },
    { label: 'Emails sent', value: sent.toLocaleString() },
    { label: 'Success rate', value: `${percent(sent, sent + failedCount)}%` },
    { label: 'Failed', value: failedCount.toLocaleString(), tone: failedCount > 0 ? 'text-[var(--error)]' : '' },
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
    return <Empty>Email sending isn't set up yet. Connect ZeptoMail in the admin web app: Control Panel → Integrations.</Empty>
  }

  return (
    <>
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
      <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by template or sender…" aria-label="Search email sends" className="h-11" />
      <p className="text-[12px] text-[var(--text-muted)]">
        Showing the 30 most recent bulk sends, and the totals cover only these. To send a new one for now, use Contacts → bulk email.
      </p>
      {visible.length === 0 ? (
        <Empty>{batches.length === 0 ? 'No bulk emails yet.' : 'No sends match.'}</Empty>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visible.map((b) => (
            <li key={b.id}>
              <Link to={`/admin/broadcasts/email/${b.id}`} className="flex h-full flex-col gap-2 rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)]">
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0 break-words text-[14.5px] font-semibold text-[var(--text-h)]">{b.template_label}</span>
                  <Badge tone={BATCH_STATUS[b.status].tone}>{BATCH_STATUS[b.status].label}</Badge>
                </span>
                <span className="text-[12px] text-[var(--text-muted)]">
                  {formatDateTime(b.created_at)}
                  {b.created_by_name ? ` · ${b.created_by_name}` : ''}
                </span>
                <span className="mt-auto grid grid-cols-4 gap-1 text-center">
                  {[
                    ['Recipients', b.total_count, ''],
                    ['Sent', b.sent_count, ''],
                    ['Failed', b.failed_count, b.failed_count > 0 ? 'text-[var(--error)]' : ''],
                    ['Waiting', b.pending_count, ''],
                  ].map(([label, value, tone]) => (
                    <span key={label} className="rounded-lg bg-[var(--surface-hover)] px-1 py-1.5">
                      <span className={`block text-[14px] font-semibold tabular-nums text-[var(--text-h)] ${tone}`}>{value.toLocaleString()}</span>
                      <span className="block truncate text-[11px] text-[var(--text-muted)]">{label}</span>
                    </span>
                  ))}
                </span>
              </Link>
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
