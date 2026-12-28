import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { FileText, Plug, Send, Zap } from 'lucide-react'
import { EMAIL_CONNECTION_KEY, fetchEmailConnection } from '@/api/emailSetupApi'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { errorText } from '@/features/team/teamUtils'
import { cn } from '@/lib/utils'
import { AutomationsTab } from './AutomationsTab'
import { ConnectionTab } from './ConnectionTab'
import { TemplatesTab } from './TemplatesTab'
import { TestTab } from './TestTab'

const TABS = [
  { value: 'automations', label: 'Automations', icon: Zap },
  { value: 'templates', label: 'Templates', icon: FileText },
  { value: 'test', label: 'Send a test', icon: Send },
  { value: 'connection', label: 'Connection', icon: Plug },
] as const
type Tab = (typeof TABS)[number]['value']

/** Admin: connect ZeptoMail, choose the templates the team may send, and send a test. */
export function EmailSetupPage() {
  const [params, setParams] = useSearchParams()
  const status = useQuery({ queryKey: EMAIL_CONNECTION_KEY, queryFn: fetchEmailConnection })
  const connection = status.data
  const asked = params.get('tab')
  // Until it is connected, setup starts on Connection; after that, on Automations.
  const tab: Tab = TABS.some((t) => t.value === asked) ? (asked as Tab) : connection?.configured ? 'automations' : 'connection'

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Email (ZeptoMail)" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          {status.isLoading ? (
            <PageLoader />
          ) : status.isError && !connection ? (
            <div className="space-y-3 py-10 text-center">
              <p role="alert" className="text-[13px] text-[var(--error)]">
                {errorText(status.error)}
              </p>
              <Button variant="secondary" size="sm" onClick={() => void status.refetch()}>
                Try again
              </Button>
            </div>
          ) : connection ? (
            <>
              <div className="grid grid-cols-4 rounded-2xl bg-[var(--surface)] p-1 ring-1 ring-[var(--border)]" role="tablist" aria-label="Email setup">
                {TABS.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.value}
                    onClick={() => setParams(t.value === tab ? params : { tab: t.value }, { replace: true })}
                    className={cn('flex min-w-0 flex-col items-center gap-0.5 rounded-xl px-0.5 py-1.5 text-[11px] font-semibold', tab === t.value ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-[var(--text-muted)]')}
                  >
                    <t.icon size={16} aria-hidden />
                    <span className="max-w-full truncate">{t.label}</span>
                  </button>
                ))}
              </div>
              <p className="flex items-center justify-center gap-1.5 text-[12px] text-[var(--text-muted)]">
                <span className={cn('h-2 w-2 shrink-0 rounded-full', connection.configured ? 'bg-[var(--success)]' : 'bg-[var(--text-muted)]')} aria-hidden />
                <span className="truncate">{connection.configured ? `Connected · ${connection.from_email ?? ''}` : 'Not connected'}</span>
              </p>
              {tab === 'connection' ? (
                // Keyed by what is saved, so the form starts from the saved values after a save.
                <ConnectionTab key={JSON.stringify([connection.configured, connection.from_email, connection.from_name, connection.region, connection.mail_agent_alias, connection.oauth_client_id])} connection={connection} />
              ) : !connection.configured ? (
                <p className="rounded-2xl bg-[var(--surface)] px-4 py-8 text-center text-[13px] text-[var(--text-muted)] ring-1 ring-[var(--border)]">Connect ZeptoMail on the Connection tab first.</p>
              ) : tab === 'automations' ? (
                <AutomationsTab />
              ) : tab === 'templates' ? (
                <TemplatesTab connection={connection} />
              ) : (
                <TestTab />
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
