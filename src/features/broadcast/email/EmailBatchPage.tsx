import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { RotateCcw } from 'lucide-react'
import type { EmailBatchDetail, EmailBatchRecipient } from '@/api/crmApi'
import { useEmailBatch } from '@/api/queries'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { chipClass } from '@/features/reports/reportStyles'
import { TeamHeader } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { percent } from '../broadcastUi'
import { BATCH_STATUS, canRetryBatch, EMAIL_STATUS } from './emailUi'
import { RetryEmailsDialog } from './RetryEmailsDialog'

const SHOWN_AT_ONCE = 50
const FILTERS: (EmailBatchRecipient['status'] | '')[] = ['', 'sent', 'failed', 'sending']

/** One bulk email: its progress, who got it, who didn't and why. */
export function EmailBatchPage() {
  const { batchId = '' } = useParams()
  // Re-read every 2 seconds until it finishes.
  const query = useEmailBatch(batchId)
  const batch = query.data

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <TeamHeader title="Email report" subtitle={batch?.template_label} backTo="/admin/broadcasts?channel=email" />
      <div className="mx-auto w-full max-w-4xl space-y-3 px-4 pb-10 pt-3 md:px-6">
        {batch ? (
          <Report batch={batch} />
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

function Report({ batch }: { batch: EmailBatchDetail }) {
  const [retrying, setRetrying] = useState(false)
  const [status, setStatus] = useState<EmailBatchRecipient['status'] | ''>('')
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(SHOWN_AT_ONCE)

  const term = search.trim().toLowerCase()
  const matching = batch.recipients.filter((r) => !term || r.to_email.toLowerCase().includes(term) || (r.to_name ?? '').toLowerCase().includes(term))
  const visible = matching.filter((r) => !status || r.status === status)
  const processed = percent(batch.sent_count + batch.failed_count, batch.total_count)

  return (
    <>
      <section className="space-y-2 rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="min-w-0 break-words text-[15px] font-semibold text-[var(--text-h)]">{batch.template_label}</h2>
          <Badge tone={BATCH_STATUS[batch.status].tone}>{BATCH_STATUS[batch.status].label}</Badge>
        </div>
        <p className="text-[12.5px] text-[var(--text-muted)]">
          Started {formatDateTime(batch.created_at)}
          {batch.created_by_name ? ` by ${batch.created_by_name}` : ''}
          {batch.completed_at ? ` · finished ${formatDateTime(batch.completed_at)}` : ''}
        </p>
        <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-hover)]" role="progressbar" aria-valuenow={processed} aria-valuemin={0} aria-valuemax={100} aria-label="Processed">
          <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${processed}%` }} />
        </div>
        <p className="text-[12.5px] text-[var(--text-muted)]">{processed}% processed</p>
      </section>

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['Total', batch.total_count, ''],
          ['Sent', batch.sent_count, 'text-[var(--success)]'],
          ['Failed', batch.failed_count, batch.failed_count > 0 ? 'text-[var(--error)]' : ''],
          ['Waiting', batch.pending_count, ''],
        ].map(([label, value, tone]) => (
          <div key={label} className="flex flex-col rounded-xl bg-[var(--surface)] px-3 py-2.5 ring-1 ring-[var(--border)]">
            <dt className="order-2 text-[12px] text-[var(--text-muted)]">{label}</dt>
            <dd className={`text-[20px] font-semibold tabular-nums text-[var(--text-h)] ${tone}`}>{value.toLocaleString()}</dd>
          </div>
        ))}
      </dl>
      <p className="text-[12px] text-[var(--text-muted)]">“Sent” means ZeptoMail accepted the email. This report doesn't show whether it was opened.</p>

      {canRetryBatch(batch) && (
        <Button className="h-11 gap-1.5" onClick={() => setRetrying(true)}>
          <RotateCcw size={15} /> Retry {batch.failed_count.toLocaleString()} failed
        </Button>
      )}

      <h3 className="pt-1 text-[14px] font-semibold text-[var(--text-h)]">Recipients</h3>
      <Input
        value={search}
        onChange={(e) => {
          setSearch(e.target.value)
          setLimit(SHOWN_AT_ONCE)
        }}
        placeholder="Search by name or email…"
        aria-label="Search recipients"
        className="h-11"
      />
      <div className="scrollbar-thin flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Filter recipients">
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
            {value ? EMAIL_STATUS[value].label : 'All'} ({value ? matching.filter((r) => r.status === value).length : matching.length})
          </button>
        ))}
      </div>
      <ul className="space-y-2">
        {visible.slice(0, limit).map((r) => (
          <li key={r.id} className="space-y-1 rounded-xl bg-[var(--surface)] px-3.5 py-2.5 ring-1 ring-[var(--border)]">
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-[13.5px] font-medium text-[var(--text-h)]">{r.to_name || r.to_email}</p>
              <Badge tone={EMAIL_STATUS[r.status].tone}>{EMAIL_STATUS[r.status].label}</Badge>
            </div>
            {r.to_name && <p className="break-all text-[12px] text-[var(--text-muted)]">{r.to_email}</p>}
            {r.status === 'failed' && <p className="break-words text-[12.5px] text-[var(--error)]">{r.error ?? 'Failed'}</p>}
          </li>
        ))}
      </ul>
      {visible.length === 0 && <p className="py-4 text-center text-[13px] text-[var(--text-muted)]">Nobody matches.</p>}
      {visible.length > limit && (
        <Button variant="secondary" className="h-11 w-full justify-center" onClick={() => setLimit((n) => n + SHOWN_AT_ONCE)}>
          Show more ({(visible.length - limit).toLocaleString()} left)
        </Button>
      )}

      {batch.skipped.length > 0 && (
        <section className="space-y-1.5 rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
          <h3 className="text-[14px] font-semibold text-[var(--text-h)]">Skipped, never queued ({batch.skipped.length})</h3>
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {batch.skipped.map((s, i) => (
              <li key={i} className="break-words text-[12.5px] text-[var(--text-muted)]">
                {s.email ?? (s.lead_id ? `Lead #${s.lead_id}` : 'Unknown')} — {s.reason}
              </li>
            ))}
          </ul>
        </section>
      )}

      {retrying && <RetryEmailsDialog batch={batch} onClose={() => setRetrying(false)} />}
    </>
  )
}
