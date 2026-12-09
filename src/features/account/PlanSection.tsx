import { useQuery } from '@tanstack/react-query'
import { Crown, Layers, Lock } from 'lucide-react'
import { fetchMySubscription, SUBSCRIPTION_KEY } from '@/api/accountApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { Section } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { formatDate } from '@/lib/dateFormat'
import { useAuthStore } from '@/store/useAuthStore'
import { channelLabel, effectiveStatus, nextRenewal, priceOf, softwareLabel } from './planUi'

const REASON_TEXT = {
  expired: 'Your plan has expired.',
  no_plan: 'There is no active plan.',
  no_crm: "The CRM isn't part of this plan.",
}

/** The plan behind this business, on My Account. Looking only: choosing or paying for a plan isn't here. */
export function PlanSection() {
  const isOwner = useAuthStore((s) => s.isOwner)
  const access = useAuthStore((s) => s.planAccess)
  const subscription = useQuery({ queryKey: SUBSCRIPTION_KEY, queryFn: fetchMySubscription, enabled: isOwner })

  return (
    <div className="space-y-4">
      <h2 className="px-1 pt-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">Plan</h2>
      {access?.limited && (
        <p role="status" className="flex items-start gap-2 rounded-2xl bg-[var(--warning-bg)] px-4 py-3 text-[13px] text-[var(--text-h)]">
          <Lock size={15} aria-hidden className="mt-0.5 shrink-0 text-[var(--warning)]" />
          <span>
            <span className="font-semibold">{REASON_TEXT[access.reason ?? 'no_crm']}</span> You can look around, but nothing can be added or changed until the plan is active again.
          </span>
        </p>
      )}
      {isOwner ? (
        subscription.isLoading ? (
          <PageLoader />
        ) : subscription.isError && !subscription.data ? (
          <div className="space-y-3 py-8 text-center">
            <p role="alert" className="text-[13px] text-[var(--error)]">
              {errorText(subscription.error)}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void subscription.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <CurrentPlan />
        )
      ) : (
        <Section icon={<Crown size={18} />} title="Your plan" hint="Details and billing are with the business owner.">
          <p className="text-[13px] text-[var(--text)]">
            {access?.limited ? 'The plan is limited right now.' : 'The business plan is active.'} The plan name, price and renewal date are shown when the business owner signs in with Business Admin.
          </p>
          {(access?.locked_features?.length ?? 0) > 0 && <p className="text-[12.5px] text-[var(--text-muted)]">Switched off by the plan: {(access?.locked_features ?? []).join(', ')}.</p>}
        </Section>
      )}
      <p className="px-1 text-[12px] text-[var(--text-muted)]">To change or pay for a plan, use the admin web app.</p>
    </div>
  )
}

function CurrentPlan() {
  const { data: sub } = useQuery({ queryKey: SUBSCRIPTION_KEY, queryFn: fetchMySubscription })
  const businessesUsed = useAuthStore((s) => s.businesses.length)

  if (!sub || !sub.plan) {
    return (
      <Section icon={<Crown size={18} />} title="Your plan" hint="Nothing found.">
        <p className="text-[13px] text-[var(--text-muted)]">This account has no subscription yet. Choose one in the admin web app.</p>
      </Section>
    )
  }

  const plan = sub.plan
  const price = priceOf(plan)
  const status = effectiveStatus(sub)
  const trial = Boolean(sub.isTrial)
  const renewal = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : status === 'active' && !trial && !price.isFree ? nextRenewal(sub.startedAt, plan.billingInterval) : null
  const channels = plan.limits?.channelLimits ? Object.keys(plan.limits.channelLimits).map(channelLabel) : []
  const softwares = Array.isArray(plan.limits?.softwares) ? plan.limits.softwares.map(softwareLabel) : []
  const max = plan.limits?.maxBusinesses ?? null
  const used = sub.usage?.businesses ?? businessesUsed

  return (
    <>
      <section className="rounded-2xl bg-[var(--surface)] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-[var(--accent-border)]">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)] text-white">
            <Crown size={22} aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--accent-strong)]">Your plan</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <h2 className="break-words text-[22px] font-bold leading-tight text-[var(--text-h)]">{plan.name}</h2>
              <Badge tone={status === 'expired' ? 'error' : status === 'pending' ? 'warning' : trial ? 'ai' : 'success'}>
                {trial ? `Trial · ${sub.daysRemaining ?? 0} days left` : status === 'active' ? 'Active' : status === 'expired' ? 'Expired' : 'Pending approval'}
              </Badge>
              {sub.autopayEnabled && !price.isFree && <Badge tone="neutral">AutoPay on</Badge>}
            </div>
            <p className="mt-1 text-[13px] text-[var(--text-muted)]">
              {price.isFree ? 'Free, no renewal' : `${price.main} ${price.unit}`}
              {renewal && !Number.isNaN(renewal.getTime()) ? ` · ${trial ? 'first bill' : 'renews'} ${formatDate(renewal)}` : ''}
            </p>
          </div>
        </div>
        {plan.description && <p className="mt-3 text-[13px] text-[var(--text)]">{plan.description}</p>}
      </section>

      <Section icon={<Layers size={18} />} title="What it includes" hint="Set by the plan.">
        <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[13px]">
          <dt className="text-[var(--text-muted)]">Businesses</dt>
          <dd className="text-[var(--text-h)]">
            {used} {max == null ? 'in use, no limit' : `of ${max} used`}
            {max != null && used >= max && <span className="ml-1.5 text-[var(--warning)]">Limit reached</span>}
          </dd>
          {softwares.length > 0 && (
            <>
              <dt className="text-[var(--text-muted)]">Software</dt>
              <dd className="flex flex-wrap gap-1.5">
                {softwares.map((s) => (
                  <Badge key={s} tone="info">
                    {s}
                  </Badge>
                ))}
              </dd>
            </>
          )}
          {channels.length > 0 && (
            <>
              <dt className="text-[var(--text-muted)]">Channels</dt>
              <dd className="flex flex-wrap gap-1.5">
                {channels.map((c) => (
                  <Badge key={c} tone="ai">
                    {c}
                  </Badge>
                ))}
              </dd>
            </>
          )}
        </dl>
      </Section>
    </>
  )
}
