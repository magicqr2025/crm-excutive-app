import { useQuery } from '@tanstack/react-query'
import { Sparkles } from 'lucide-react'
import { AI_CONNECTION_KEY, fetchAiConnection, type AiConnection } from '@/api/aiSettingsApi'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { Section, TeamHeader } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'
import { FEATURE_LABELS, usagePercent } from './aiUi'
import { ConnectionForm } from './ConnectionForm'

/** Admin: connect your own AI model. AI features use your key, and you pay the provider directly. */
export function AiSettingsPage() {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const status = useQuery({ queryKey: AI_CONNECTION_KEY, queryFn: fetchAiConnection })
  const data = status.data

  return (
    <div className="flex h-full flex-col">
      <TeamHeader title="AI models" subtitle="Your own AI key. You pay the provider directly." backTo="/admin" />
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
              <ConnectionForm key={JSON.stringify([businessId, data.configured, data.provider, data.model, data.monthly_token_limit, data.feature_models])} status={data} />
              {data.configured && data.usage && <UsageSection status={data} />}
              <WhatUsesAi configured={data.configured} />
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function UsageSection({ status }: { status: AiConnection }) {
  const usage = status.usage!
  const limit = status.monthly_token_limit
  const pct = usagePercent(usage, limit)
  return (
    <Section title="This month" hint="Token counts only. What it costs depends on your provider.">
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          ['AI requests', usage.calls],
          ['Tokens read', usage.input_tokens],
          ['Tokens written', usage.output_tokens],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-[var(--surface-hover)] px-2 py-3">
            <p className="text-[17px] font-semibold tabular-nums text-[var(--text-h)]">{(value as number).toLocaleString()}</p>
            <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">{label}</p>
          </div>
        ))}
      </div>
      {pct !== null && limit && (
        <div>
          <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
            <span>
              {usage.total_tokens.toLocaleString()} of {limit.toLocaleString()} tokens
            </span>
            <span>{pct}%</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--surface-hover)]">
            <div className={`h-full rounded-full ${pct >= 90 ? 'bg-[var(--error)]' : 'bg-[var(--accent)]'}`} style={{ width: `${pct}%` }} />
          </div>
          {pct >= 100 && <p className="mt-1.5 text-[12px] text-[var(--error)]">The limit is reached, so AI features are paused until next month. Raise the limit above to continue.</p>}
        </div>
      )}
      {usage.by_feature.length > 0 && (
        <ul className="divide-y divide-[var(--border)] text-[12.5px]">
          {usage.by_feature.map((f) => (
            <li key={f.feature} className="flex items-center justify-between gap-3 py-1.5">
              <span className="text-[var(--text)]">{FEATURE_LABELS[f.feature] ?? f.feature}</span>
              <span className="text-right text-[var(--text-muted)]">
                {f.calls.toLocaleString()} requests · {(f.input_tokens + f.output_tokens).toLocaleString()} tokens
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[12px] text-[var(--text-muted)]">Check the usage and billing page in your {status.provider_label} account for the real amount.</p>
    </Section>
  )
}

function WhatUsesAi({ configured }: { configured: boolean }) {
  return (
    <section className="rounded-2xl bg-[var(--surface)] p-4 ring-1 ring-[var(--border)]">
      <div className="flex items-center gap-2">
        <Sparkles size={15} aria-hidden className="text-[var(--accent-strong)]" />
        <h2 className="text-[14px] font-semibold text-[var(--text-h)]">What uses your AI</h2>
      </div>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-[12.5px] text-[var(--text-muted)]">
        <li>
          <span className="font-medium text-[var(--text)]">Voice call analysis:</span> after an answered call, a summary, the customer's sentiment, a 0 to 100 score and what they wanted. {configured ? 'On.' : 'Off until you connect.'}
        </li>
        <li>
          <span className="font-medium text-[var(--text)]">Customer insight:</span> the score and summary when someone presses Analyse customer on a contact.
        </li>
        <li>
          <span className="font-medium text-[var(--text)]">AI agents:</span> answer a WhatsApp chat's new messages in your business's name, with your key.
        </li>
      </ul>
      <p className="mt-3 text-[12px] text-[var(--text-muted)]">Conversation text is sent to the provider you choose here. Mention this in your privacy notice. With no connection, AI features stay off.</p>
    </section>
  )
}
