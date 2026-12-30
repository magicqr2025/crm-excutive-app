import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { MoreVertical, Pause, Pencil, Play, Reply, Search, Trash2, Zap } from 'lucide-react'
import { fetchSequence, fetchSequenceMessages, fetchSequenceReport, type Sequence, type SequenceMessage, type SequenceReport } from '@/api/sequencesApi'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { ruleText } from '@/features/conditions/conditionCatalog'
import { errorText } from '@/features/team/teamUtils'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { formatDateTime } from '@/lib/dateFormat'
import { usePagedList } from '@/lib/usePagedList'
import { cn } from '@/lib/utils'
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
      <PageHeader title="Sequence report" />
      <div className="mx-auto w-full max-w-4xl space-y-3 px-3 pb-10 pt-3 md:px-6">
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
  const [tab, setTab] = useState<'steps' | 'messages'>('steps')
  const [menu, setMenu] = useState(false)
  const pick = (next: 'pause' | 'resume' | 'delete') => {
    setMenu(false)
    setDialog(next)
  }

  const row = 'flex h-12 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)]'
  const running = sequence.status === 'active'

  return (
    <>
      <section className="rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 break-words text-[16px] font-bold leading-snug text-[var(--text-h)]">{sequence.name}</h2>
          <button type="button" onClick={() => navigate(`/admin/sequences/${sequence.id}/edit`)} className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-bg)] px-3 text-[12.5px] font-semibold text-[var(--accent-strong)] transition-transform active:scale-95">
            <Pencil size={14} aria-hidden /> Edit
          </button>
          <button type="button" onClick={() => setMenu(true)} aria-label="More actions" aria-haspopup="dialog" className="-mr-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
            <MoreVertical size={18} />
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Badge tone={SEQUENCE_STATUS[sequence.status].tone}>{SEQUENCE_STATUS[sequence.status].label}</Badge>
          {contactGroups(sequence.counts).map((g) => (
            <span key={g.label} className="rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-[11.5px] text-[var(--text-muted)]">
              {g.label}: <span className="font-semibold text-[var(--text-h)]">{g.value.toLocaleString()}</span>
            </span>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
        <div className="flex items-center gap-3">
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-strong)]">
            <Reply size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[13.5px] font-semibold text-[var(--text-h)]">If a contact replies</h3>
            <p className="text-[12px] text-[var(--text-muted)]">{sequence.stopOnReply ? 'No more messages are sent to that contact.' : 'The messages keep going to that contact.'}</p>
          </div>
        </div>
        {sequence.exitFilters && sequence.exitFilters.rules.length > 0 && (
          <p className="mt-2.5 break-words border-t border-[var(--border)] pt-2.5 text-[12px] text-[var(--text-muted)]">
            Also stops when{sequence.exitFilters.rules.length > 1 ? (sequence.exitFilters.match === 'any' ? ' any of these is true' : ' all of these are true') : ''}: {sequence.exitFilters.rules.map(ruleText).join('; ')}.
          </p>
        )}
      </section>

      <dl className="grid grid-cols-4 gap-2">
        {(
          [
            ['Targeted', report.totals.targeted],
            ['Sent', report.totals.sent],
            ['Delivered', report.totals.delivered],
            ['Opened', report.totals.opened],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="flex min-w-0 flex-col items-center rounded-2xl bg-[var(--surface)] px-1 py-2.5 text-center ring-1 ring-[var(--border)]">
            <dd className="text-[19px] font-bold leading-tight tabular-nums text-[var(--text-h)]">{value.toLocaleString()}</dd>
            <dt className="w-full truncate text-[11.5px] font-medium text-[var(--text-muted)]">{label}</dt>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-2 border-b border-[var(--border)]" role="group" aria-label="Steps or messages">
        {(['steps', 'messages'] as const).map((value) => (
          <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)} className={cn('-mb-px h-11 border-b-[3px] text-[13.5px] font-semibold', tab === value ? 'border-[var(--accent)] text-[var(--accent-strong)]' : 'border-transparent text-[var(--text-muted)]')}>
            {value === 'steps' ? `Steps (${sequence.steps.length})` : 'Messages'}
          </button>
        ))}
      </div>

      {/* Both stay mounted, so a search is still there after looking at the steps. */}
      <ol className={cn('space-y-3', tab !== 'steps' && 'hidden')}>
        {sequence.steps.map((step) => {
          const numbers = report.steps.find((s) => s.position === step.position)
          return (
            <li key={step.id} className="overflow-hidden rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--accent-border)] bg-[var(--accent-bg)] px-3.5 py-2.5">
                <h4 className="text-[15px] font-bold text-[var(--accent-strong)]">Step {step.position}</h4>
                <span className="text-[11.5px] font-semibold text-[var(--text-muted)]">
                  {step.position} of {sequence.steps.length}
                </span>
              </div>
              <div className="p-3.5">
                <p className="text-[13.5px] font-semibold text-[var(--text-h)]">{waitText(step.delayMinutes)}</p>
                <p className="text-[11.5px] text-[var(--text-muted)]">{STEP_TYPE[step.messageType]}</p>
                <p className="mt-2 line-clamp-3 whitespace-pre-wrap break-words rounded-xl bg-[var(--surface-hover)] px-3 py-2 text-[13px] text-[var(--text)]">{stepContent(step)}</p>
                {numbers && (
                  <p className="mt-2 grid grid-cols-4 text-center text-[11px] text-[var(--text-muted)]">
                    {(
                      [
                        ['Sent', numbers.sent],
                        ['Delivered', numbers.delivered],
                        ['Opened', numbers.opened],
                        ['Failed', numbers.failed],
                      ] as const
                    ).map(([label, value]) => (
                      <span key={label}>
                        <span className={cn('block text-[14px] font-bold tabular-nums', label === 'Failed' && value > 0 ? 'text-[var(--error)]' : 'text-[var(--text-h)]')}>{value}</span>
                        {label}
                      </span>
                    ))}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      <div className={cn('space-y-3', tab !== 'messages' && 'hidden')}>
        <Messages sequence={sequence} />
      </div>

      {menu && (
        <Dialog open variant="sheet" onClose={() => setMenu(false)} className="sm:max-w-sm">
          <Dialog.Header>
            <Dialog.Title>{sequence.name}</Dialog.Title>
            <Dialog.CloseButton onClose={() => setMenu(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-1">
            <button type="button" className={row} onClick={() => pick(running ? 'pause' : 'resume')}>
              {running ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />} {running ? 'Pause' : 'Resume'}
            </button>
            <button type="button" className={row} onClick={() => navigate(`/admin/sequences/${sequence.id}/rules`)}>
              <Zap size={17} aria-hidden /> Automatic rules
            </button>
            <button type="button" className={cn(row, 'text-[var(--error)] hover:bg-[var(--error-bg)]')} onClick={() => pick('delete')}>
              <Trash2 size={17} aria-hidden /> Delete
            </button>
          </Dialog.Body>
        </Dialog>
      )}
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
          maxLength={100}
          placeholder="Name, number or message ID"
          aria-label="Search messages"
          className="h-11 rounded-full px-4"
        />
        <Button type="submit" variant="secondary" className="h-11 w-11 shrink-0 justify-center rounded-full p-0" aria-label="Search">
          <Search size={17} />
        </Button>
      </form>
      {sequence.steps.length > 1 && (
        <ChoiceField
          label="Show messages of"
          value={step === null ? '' : String(step)}
          onChange={(value) => setStep(value ? Number(value) : null)}
          options={[{ value: '', label: 'All steps' }, ...sequence.steps.map((s) => ({ value: String(s.position), label: `Step ${s.position}` }))]}
        />
      )}
      {!list.isLoading && !list.isError && (
        <p className="px-1 text-[12px] text-[var(--text-muted)]">
          {list.total.toLocaleString()} message{list.total === 1 ? '' : 's'}
        </p>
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
        <Button variant="secondary" className="h-11 w-full justify-center rounded-full" onClick={() => void list.fetchNextPage()} disabled={list.isFetchingNextPage}>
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
    <li className="flex gap-3 rounded-2xl bg-[var(--surface)] p-3 ring-1 ring-[var(--border)]">
      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[14px] font-bold text-[var(--accent-strong)]">
        {(message.name || '?').charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-[14px] font-semibold text-[var(--text-h)]">{message.name || 'No name'}</p>
          <Badge tone={MESSAGE_STATUS[message.status]?.tone ?? 'info'}>{MESSAGE_STATUS[message.status]?.label ?? message.status}</Badge>
        </div>
        <p className="text-[12px] text-[var(--text-muted)]">
          +{message.phone.replace(/^\+/, '')}
          {message.step ? ` · step ${message.step}` : ''}
        </p>
        <p className="mt-1 text-[11.5px] text-[var(--text-muted)]">{times.map(([label, at]) => `${label} ${formatDateTime(at)}`).join(' · ')}</p>
        {message.failureReason && <p className="mt-1 break-words text-[12.5px] text-[var(--error)]">{message.failureReason}</p>}
      </div>
    </li>
  )
}
