import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronRight, PhoneOff } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { timeAgo } from '@/features/notifications/notificationUi'
import { formatDateTime } from '@/lib/dateFormat'
import type { FlagRequest } from '@/api/flagRequestsApi'
import { ReplyFlagDialog } from './FlagDialogs'
import { REASON_LABEL, STATUS_LABEL, STATUS_TONE, isOverdue } from './flagRequestText'

/**
 * One flag: who sent what to whom, the answer, and the two answer buttons while it is waiting for you.
 * `onLeadPage` drops the customer's name and link, since the page already is that customer.
 */
export function FlagRequestCard({ request, onLeadPage = false }: { request: FlagRequest; onLeadPage?: boolean }) {
  const [answering, setAnswering] = useState<'talked' | 'not_talked' | null>(null)
  const overdue = isOverdue(request)

  return (
    <article className="space-y-2 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-3.5">
      {!onLeadPage && (
        <Link to={`/contacts/${request.lead_id}?tab=flags`} className="flex items-center justify-between gap-2">
          <span className="min-w-0 break-words text-[15px] font-semibold text-[var(--text-h)]">{request.contact_name ?? 'Unknown contact'}</span>
          <ChevronRight size={17} className="shrink-0 text-[var(--text-muted)]" />
        </Link>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge>
          <span className="h-2 w-2 rounded-full" style={{ background: request.flag_color }} />
          {request.flag_name}
        </Badge>
        <Badge tone={STATUS_TONE[request.status]}>{STATUS_LABEL[request.status]}</Badge>
        {overdue && <Badge tone="error">Overdue</Badge>}
      </div>
      <p className="break-words rounded-lg bg-[var(--surface-hover)] px-3 py-2 text-[13px] text-[var(--text)]">“{request.message}”</p>
      <p className="text-[12px] text-[var(--text-muted)]">
        <span className="font-medium text-[var(--text-h)]">{request.sent_by_name}</span> → {request.assignee_name ?? 'Unassigned'} · {timeAgo(request.created_at)}
        {request.due_at && <span className={overdue ? 'text-[var(--error)]' : undefined}> · reply by {formatDateTime(request.due_at)}</span>}
      </p>
      {request.replies.map((reply) => (
        <p key={reply.id} className="border-l-2 border-[var(--border)] pl-2.5 text-[13px] text-[var(--text)]">
          <span className="font-semibold text-[var(--text-h)]">{reply.result === 'talked' ? 'Talked' : 'Not talked'}:</span>{' '}
          {reply.result === 'talked' ? reply.note : [reply.reason ? REASON_LABEL[reply.reason] : null, reply.note].filter(Boolean).join(' — ')}
          <span className="block text-[11.5px] text-[var(--text-muted)]">
            {reply.by_name} · {timeAgo(reply.at)}
          </span>
        </p>
      ))}
      {request.can_reply && (
        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button className="h-11" onClick={() => setAnswering('talked')}>
            <Check size={15} /> Talked
          </Button>
          <Button className="h-11" variant="secondary" onClick={() => setAnswering('not_talked')}>
            <PhoneOff size={15} /> Not talked
          </Button>
        </div>
      )}
      {answering && <ReplyFlagDialog request={request} result={answering} onClose={() => setAnswering(null)} />}
    </article>
  )
}
