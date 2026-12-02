import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { BarChart3, Megaphone, PhoneCall } from 'lucide-react'
import { fetchVoiceStatus, fetchVoiceUsage, VOICE_STATUS_KEY, VOICE_USAGE_KEY } from '@/api/voiceSettingsApi'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { Section, TeamHeader } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'
import { ConnectionCard } from './ConnectionCard'
import { PurposesSection } from './PurposesSection'
import { rupees, SARVAM_DASHBOARD } from './voiceUi'

/** Admin: the Sarvam connection, its usage this month, and the call purposes. */
export function VoiceSettingsPage() {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const status = useQuery({ queryKey: VOICE_STATUS_KEY, queryFn: fetchVoiceStatus })
  const data = status.data
  const usage = useQuery({ queryKey: VOICE_USAGE_KEY, queryFn: fetchVoiceUsage, enabled: Boolean(data?.configured) })

  return (
    <div className="flex h-full flex-col">
      <TeamHeader title="Voice calls" subtitle="AI voice calls through your own Sarvam workspace." backTo="/admin" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          {status.isLoading ? (
            <PageLoader />
          ) : status.isError && !data ? (
            <div className="space-y-3 py-10 text-center">
              <p role="alert" className="text-[13px] text-[var(--error)]">
                {errorText(status.error)}
              </p>
              <Button variant="secondary" size="sm" onClick={() => void status.refetch()}>
                Try again
              </Button>
            </div>
          ) : data ? (
            <>
              {/* Keyed by the business and what is saved, so the form starts from the saved values. */}
              <ConnectionCard key={JSON.stringify([businessId, data.configured, data.org_id, data.workspace_id, data.webhook_url])} status={data} />
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  { to: '/admin/voice/calls', label: 'AI calls', hint: 'Every call, with summary and recording', icon: PhoneCall },
                  { to: '/admin/voice/campaigns', label: 'Campaigns', hint: 'Phone a list of contacts', icon: Megaphone },
                  { to: '/admin/voice/reports', label: 'Reports', hint: 'Answer rate, spend and best times', icon: BarChart3 },
                ].map(({ to, label, hint, icon: Icon }) => (
                  <Link key={to} to={to} className="flex items-start gap-2.5 rounded-2xl bg-[var(--surface)] p-3 ring-1 ring-[var(--accent-border)] hover:bg-[var(--surface-hover)]">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white">
                      <Icon size={17} aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[14px] font-semibold leading-tight text-[var(--text-h)]">{label}</span>
                      <span className="mt-0.5 block text-[12px] leading-snug text-[var(--text-muted)]">{hint}</span>
                    </span>
                  </Link>
                ))}
              </div>
              {data.configured && usage.data && (
                <Section title="This month" hint="An estimate from your call minutes.">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[
                      ['Answered calls', usage.data.connected_calls.toLocaleString()],
                      ['Talk time (min)', usage.data.talk_minutes.toLocaleString()],
                      ['Estimated spend', rupees(usage.data.estimated_spend)],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-xl bg-[var(--surface-hover)] px-2 py-3">
                        <p className="text-[16px] font-semibold tabular-nums text-[var(--text-h)]">{value}</p>
                        <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">{label}</p>
                      </div>
                    ))}
                  </div>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    {usage.data.note} The estimate uses ₹{usage.data.rate_per_minute} per minute.{' '}
                    <a href={SARVAM_DASHBOARD} target="_blank" rel="noreferrer" className="text-[var(--accent-strong)] underline">
                      Check your balance on Sarvam
                    </a>
                    .
                  </p>
                </Section>
              )}
              {data.configured && data.analysis_ready === false && (
                <p className="rounded-2xl bg-[var(--warning-bg)] px-4 py-3 text-[12.5px] text-[var(--text-h)]">
                  After an answered call, the CRM can write a summary, the customer's sentiment and a score, but it needs your AI model for that.{' '}
                  <Link to="/admin/ai" className="font-semibold underline">
                    Connect it in Admin → AI models
                  </Link>
                  .
                </p>
              )}
              {data.configured && <PurposesSection />}
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
