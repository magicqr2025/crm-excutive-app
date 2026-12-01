import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Pause, Pencil, Play, Search, Trash2, Zap } from 'lucide-react'
import { fetchSequence, fetchSequenceMessages, fetchSequenceReport, type Sequence, type SequenceMessage, type SequenceReport } from '@/api/sequencesApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { ruleText } from '@/features/conditions/conditionCatalog'
import { chipClass } from '@/features/reports/reportStyles'
import { TeamHeader } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { usePagedList } from '@/lib/usePagedList'
import { DeleteSequenceDialog, PauseDialog, ResumeDialog } from './SequenceActions'
import { contactGroups, MESSAGE_STATUS, SEQUENCE_STATUS, STEP_TYPE, stepContent, waitText } from './sequenceUi'

/** One sequence: its steps, how they went, and every message it sent. */
export function SequenceReportPage() {
  const { sequenceId = '' } = useParams()
  const sequence = useQuery({ queryKey: ['sequence', sequenceId, 'detail'], queryFn: () => fetchSequence(sequenceId), refetchInterval: 60_000 })
  const report = useQuery({ queryKey: ['sequence', sequenceId, 'report'], queryFn: () => fetchSequenceReport(sequenceId), refetchInterval: 60_000 })
  const failed = [sequence, report].find((q) => q.isError && !q.data)

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <TeamHeader title="Sequence report" subtitle={sequence.data?.name} backTo={sequence.data ? `/admin/sequences?bot=${sequence.data.botId}` : '/admin/sequences'} />
      <div className="mx-auto w-full max-w-4xl space-y-3 px-4 pb-10 pt-3 md:px-6">
        {sequence.data && report.data ? (
          <Report sequence={sequence.data} report={report.data} />
        ) : failed ? (
          <div className="space-y-3 py-10 text-center">
            <p role="alert" className="text-[13px] text-[var(--error)]">
              {errorText(failed.error)}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void failed.refetch()}>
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

function Report({ sequence, report }: { sequence: Sequence; report: SequenceReport }) {
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<'pause' | 'resume' | 'delete' | null>(null)
  const close = () => setDialog(null)

  return (
    <>
      <section className="space-y-2 rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="min-w-0 break-words text-[15px] font-semibold text-[var(--text-h)]">{sequence.name}</h2>
          <Badge tone={SEQUENCE_STATUS[sequence.status].tone}>{SEQUENCE_STATUS[sequence.status].label}</Badge>
        </div>
        <p className="text-[13px] text-[var(--text-muted)]">{contactGroups(sequence.counts).map((g) => `${g.label}: ${g.value.toLocaleString()}`).join(' · ')}</p>
        <p className="text-[12.5px] text-[var(--text-muted)]">{sequence.stopOnReply ? 'Stops for a contact who replies.' : 'Carries on even if the contact replies.'}</p>
        {sequence.exitFilters && sequence.exitFilters.rules.length > 0 && (
          <p className="break-words text-[12.5px] text-[var(--text-muted)]">
            Also stops when{sequence.exitFilters.rules.length > 1 ? (sequence.exitFilters.match === 'any' ? ' any of these is true' : ' all of these are true') : ''}: {sequence.exitFilters.rules.map(ruleText).join('; ')}.
          </p>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        {sequence.status === 'active' ? (
          <Button className="h-11 gap-1.5" onClick={() => setDialog('pause')}>
            <Pause size={15} /> Pause
          </Button>
        ) : (
          <Button className="h-11 gap-1.5" onClick={() => setDialog('resume')}>
            <Play size={15} /> Resume
          </Button>
        )}
        <Button variant="secondary" className="h-11 gap-1.5" onClick={() => navigate(`/admin/sequences/${sequence.id}/edit`)}>
          <Pencil size={15} /> Edit
        </Button>
        <Button variant="secondary" className="h-11 gap-1.5" onClick={() => navigate(`/admin/sequences/${sequence.id}/rules`)}>
          <Zap size={15} /> Automatic rules
        </Button>
        <Button variant="secondary" className="h-11 gap-1.5 text-[var(--error)]" onClick={() => setDialog('delete')}>
          <Trash2 size={15} /> Delete
        </Button>
      </div>

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['Targeted', report.totals.targeted, 'Messages planned'],
          ['Sent', report.totals.sent, 'Processed messages'],
          ['Delivered', report.totals.delivered, 'Confirmed deliveries'],
          ['Opened', report.totals.opened, 'Read receipts'],
        ].map(([label, value, note]) => (
          <div key={label} className="flex flex-col rounded-xl bg-[var(--surface)] px-3 py-2.5 ring-1 ring-[var(--border)]">
            <dt className="text-[12px] text-[var(--text-muted)]">{label}</dt>
            <dd className="text-[20px] font-semibold tabular-nums text-[var(--text-h)]">{value.toLocaleString()}</dd>
            <dd className="text-[11px] text-[var(--text-muted)]">{note}</dd>
          </div>
        ))}
      </dl>

      <h3 className="pt-1 text-[14px] font-semibold text-[var(--text-h)]">Steps</h3>
      <ol className="space-y-2">
        {sequence.steps.map((step) => {
          const numbers = report.steps.find((s) => s.position === step.position)
          return (
            <li key={step.id} className="space-y-1.5 rounded-xl bg-[var(--surface)] px-3.5 py-3 ring-1 ring-[var(--border)]">
              <p className="text-[13px] font-semibold text-[var(--text-h)]">
                Step {step.position} <span className="font-normal text-[var(--text-muted)]">· {STEP_TYPE[step.messageType]} · {waitText(step.delayMinutes)}</span>
              </p>
              <p className="line-clamp-3 whitespace-pre-wrap break-words text-[13px] text-[var(--text)]">{stepContent(step)}</p>
              {numbers && (
                <p className="text-[12px] tabular-nums text-[var(--text-muted)]">
                  Sent {numbers.sent} · Delivered {numbers.delivered} · Opened {numbers.opened} ·{' '}
                  <span className={numbers.failed > 0 ? 'text-[var(--error)]' : ''}>Failed {numbers.failed}</span>
                </p>
              )}
            </li>
          )
        })}
      </ol>

      <Messages sequence={sequence} />

      {dialog === 'pause' && <PauseDialog sequence={sequence} onClose={close} />}
      {dialog === 'resume' && <ResumeDialog sequence={sequence} onClose={close} />}
      {dialog === 'delete' && <DeleteSequenceDialog sequence={sequence} onClose={close} onDeleted={() => navigate(`/admin/sequences?bot=${sequence.botId}`, { replace: true })} />}
    </>
  )
}

/** Every message sent, newest first. The server is asked only when Search is pressed. */
function Messages({ sequence }: { sequence: Sequence }) {
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const [step, setStep] = useState<number | null>(null)
  const list = usePagedList({
    queryKey: ['sequence', sequence.id, 'messages', step, search],
    fetchPage: (page) => fetchSequenceMessages(sequence.id, { step, search, page }),
    refetchInterval: 60_000,
  })

  return (
    <>
      <h3 className="pt-1 text-[14px] font-semibold text-[var(--text-h)]">Messages {list.isLoading || list.isError ? '' : `(${list.total.toLocaleString()})`}</h3>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setSearch(typed.trim())
        }}
      >
        <Input
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value)
            // An emptied box shows everything again, without pressing Search.
            if (!e.target.value.trim()) setSearch('')
          }}
          maxLength={100} placeholder="Name, number or message ID" aria-label="Search messages" className="h-11" />
        <Button type="submit" variant="secondary" className="h-11 w-11 shrink-0 justify-center p-0" aria-label="Search">
          <Search size={17} />
        </Button>
      </form>
      {sequence.steps.length > 1 && (
        <div className="scrollbar-thin flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Filter by step">
          {[null, ...sequence.steps.map((s) => s.position)].map((position) => (
            <button key={position ?? 'all'} type="button" aria-pressed={step === position} onClick={() => setStep(position)} className={chipClass(step === position)}>
              {position ? `Step ${position}` : 'All steps'}
            </button>
          ))}
        </div>
      )}
      {list.isLoading ? (
        <PageLoader />
      ) : list.isError && list.items.length === 0 ? (
        <p role="alert" className="py-6 text-center text-[13px] text-[var(--error)]">
          {errorText(list.error)}
        </p>
      ) : list.items.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">{search || step ? 'No message matches.' : 'Nothing has been sent for this sequence yet.'}</p>
      ) : (
        <ul className="space-y-2">
          {list.items.map((message) => (
            <MessageRow key={message.id} message={message} />
          ))}
        </ul>
      )}
      {list.hasNextPage && (
        <Button variant="secondary" className="h-11 w-full justify-center" onClick={() => void list.fetchNextPage()} disabled={list.isFetchingNextPage}>
          {list.isFetchingNextPage ? 'Loading…' : 'Show more'}
        </Button>
      )}
    </>
  )
}

function MessageRow({ message }: { message: SequenceMessage }) {
  const times = [
    ['sent', message.sentAt],
    ['delivered', message.deliveredAt],
    ['opened', message.openedAt],
    ['failed', message.failedAt],
  ].filter(([, at]) => at)
  return (
    <li className="space-y-1 rounded-xl bg-[var(--surface)] px-3.5 py-2.5 ring-1 ring-[var(--border)]">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-[13.5px] font-medium text-[var(--text-h)]">{message.name || 'No name'}</p>
        <Badge tone={MESSAGE_STATUS[message.status]?.tone ?? 'info'}>{MESSAGE_STATUS[message.status]?.label ?? message.status}</Badge>
      </div>
      <p className="text-[12px] text-[var(--text-muted)]">
        +{message.phone.replace(/^\+/, '')}
        {message.step ? ` · step ${message.step}` : ''}
      </p>
      <p className="text-[12px] text-[var(--text-muted)]">{times.map(([label, at]) => `${label} ${formatDateTime(at)}`).join(' · ')}</p>
      {message.failureReason && <p className="break-words text-[12.5px] text-[var(--error)]">{message.failureReason}</p>}
    </li>
  )
}
