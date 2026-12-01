import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { previewRule } from '@/api/sequenceRulesApi'
import { fetchSequence } from '@/api/sequencesApi'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { formatDateTime } from '@/lib/dateFormat'
import { matchInput, needsTyping, type JoinRisk, type RuleForm } from './ruleDraft'

interface RuleConfirmDialogProps {
  sequenceId: string
  rule: RuleForm
  risk: JoinRisk
  /** The start date a running rule keeps. */
  activeFrom?: string
  confirmLabel: string
  busy: boolean
  onConfirm: () => void
  onClose: () => void
}

/**
 * Before a rule can add anyone: how many contacts match, counted now, and what happens to them. Where they could
 * join soon, their number has to be typed.
 */
export function RuleConfirmDialog({ sequenceId, rule, risk, activeFrom, confirmLabel, busy, onConfirm, onClose }: RuleConfirmDialogProps) {
  const { show } = useToast()
  const [typed, setTyped] = useState('')
  const [accepted, setAccepted] = useState(false)
  const now = useQuery({
    queryKey: ['sequence-rule-check', sequenceId, matchInput(rule)],
    queryFn: async () => {
      const [match, sequence] = await Promise.all([previewRule(sequenceId, matchInput(rule)), fetchSequence(sequenceId)])
      return { match, sequence }
    },
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
    retry: false,
  })
  const ready = now.isFetchedAfterMount && !now.isError && now.data !== undefined
  const count = ready ? now.data!.match.count : 0
  const more = ready && now.data!.match.more
  const mustType = ready && count > 0 && needsTyping(risk, rule.event)
  const shown = `${count.toLocaleString()}${more ? '+' : ''}`

  return (
    <ConfirmDialog
      title="This rule can add contacts"
      confirmLabel={confirmLabel}
      busy={busy}
      onConfirm={() => {
        if (!ready) return show({ title: 'Wait until the contacts have been counted', tone: 'error' })
        if (mustType && typed.trim() !== String(count)) return show({ title: `Type ${count} to confirm`, tone: 'error' })
        if (more && !accepted) return show({ title: 'Tick the box to confirm', tone: 'error' })
        onConfirm()
      }}
      onClose={onClose}
    >
      {!ready ? (
        now.isError ? (
          <p role="alert" className="text-[var(--error)]">
            Couldn't count the matching contacts, so the rule can't be switched on here: {errorText(now.error)}
          </p>
        ) : (
          <PageLoader />
        )
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl bg-[var(--accent-bg)] px-4 py-3 text-center">
            <p className="text-[30px] font-semibold leading-none tabular-nums text-[var(--text-h)]">{shown}</p>
            <p className="mt-1 text-[13px]">contact{count === 1 ? '' : 's'} match today and aren't in the sequence</p>
            {now.data!.match.sample.length > 0 && <p className="mt-1 break-words text-[12px] text-[var(--text-muted)]">For example: {now.data!.match.sample.join(', ')}</p>}
          </div>

          <p>
            {risk === 'existing' ? (
              <>
                <span className="font-semibold">They all join</span>, up to 100 at each check, a check about every 5 minutes. Others who match later join too.
              </>
            ) : risk === 'since' ? (
              <>
                This rule is already on and keeps its start date{activeFrom ? `, ${formatDateTime(activeFrom)}` : ''}. <span className="font-semibold">Anyone it happened to since then can join within minutes</span>, even though “include existing” is
                off. The number above is everyone who matches today, so fewer may join.
              </>
            ) : (
              <>Only what happens from now counts. People can join at the next check, a few minutes later.</>
            )}
          </p>
          {rule.event === 'status_set' && !rule.includeExisting && (
            <p className="rounded-lg bg-[var(--error-bg)] px-3 py-2 text-[12.5px] text-[var(--error)]">
              A lead that <span className="font-semibold">already has this status</span> also joins as soon as anything about that lead is updated, not only when the status is newly set.
            </p>
          )}
          <ul className="list-disc space-y-1 pl-5 text-[12.5px] text-[var(--text-muted)]">
            <li>
              Everyone who joins gets this sequence's {now.data!.sequence.steps.length} message{now.data!.sequence.steps.length === 1 ? '' : 's'}. WhatsApp may charge for them.
            </li>
            {now.data!.sequence.status === 'paused' && <li>The sequence is paused: nobody joins until it is resumed.</li>}
            <li>Each check looks at up to 5,000 possible contacts, so with very large lists this count can miss some.</li>
            <li>Switching the rule off later doesn't remove anyone who has joined.</li>
          </ul>

          {mustType && (
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-[var(--text-h)]">Type {count} to confirm</span>
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="numeric" className="h-11" />
            </label>
          )}
          {more && (
            <label className="flex cursor-pointer items-start gap-2.5">
              <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]" />
              <span className="text-[12.5px] font-medium text-[var(--text-h)]">I understand that more than {count.toLocaleString()} contacts match.</span>
            </label>
          )}
        </div>
      )}
    </ConfirmDialog>
  )
}
