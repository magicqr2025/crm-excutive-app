import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, ChevronRight, Clock, Flag, PhoneOff, User } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { timeAgo } from '@/features/notifications/notificationUi'
import { formatDateTime } from '@/lib/dateFormat'
import { cn } from '@/lib/utils'
import type { FlagRequest } from '@/api/flagRequestsApi'
import { ReplyFlagDialog } from './FlagDialogs'
import { openCard } from './openCard'
import { REASON_LABEL, STATUS_LABEL, STATUS_TONE, isOverdue } from './flagRequestText'

/**
 * One flag: who sent what to whom, the answer, and the two answer buttons while it is waiting for you.
 * `onLeadPage` drops the customer's name and link, since the page already is that customer.
 */
export function FlagRequestCard({ request, onLeadPage = false }: { request: FlagRequest; onLeadPage?: boolean }) {
  const [answering, setAnswering] = useState<'talked' | 'not_talked' | null>(null)
  const overdue = isOverdue(request)
  const navigate = useNavigate()
  const detail = `/contacts/${request.lead_id}?tab=flags`

  return (
    <article
      onClick={onLeadPage ? undefined : (e) => openCard(e, () => navigate(detail))}
      className={cn('space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)]', !onLeadPage && 'cursor-pointer hover:bg-[var(--surface-hover)]')}
    >
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white" style={{ background: request.flag_color }}>
          <Flag size={17} />
        </span>
        <div className="min-w-0 flex-1">
          {!onLeadPage && (
            <Link to={detail} className="flex items-center gap-1">
              <span className="truncate text-[15px] font-semibold text-[var(--text-h)]">{request.contact_name ?? 'Unknown contact'}</span>
              <ChevronRight size={15} className="shrink-0 text-[var(--text-muted)]" />
            </Link>
          )}
          <span className="block truncate text-[12px] font-medium text-[var(--text)]">{request.flag_name}</span>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Badge tone={STATUS_TONE[request.status]}>{STATUS_LABEL[request.status]}</Badge>
          {overdue && <Badge tone="error">Overdue</Badge>}
        </div>
      </div>
      <p className="break-words rounded-xl bg-[var(--surface-hover)] px-3 py-2 text-[13.5px] text-[var(--text-h)]">{request.message}</p>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--text-muted)]">
        <span className="flex items-center gap-1">
          <User size={12} aria-hidden />
          <span className="font-medium text-[var(--text-h)]">{request.sent_by_name}</span> → {request.assignee_name ?? 'Unassigned'}
        </span>
        <span className="flex items-center gap-1">
          <Clock size={12} aria-hidden /> {timeAgo(request.created_at)}
        </span>
        {request.due_at && <span className={overdue ? 'font-semibold text-[var(--error)]' : undefined}>Reply by {formatDateTime(request.due_at)}</span>}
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
