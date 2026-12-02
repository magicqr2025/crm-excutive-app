import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { EMAIL_CONNECTION_KEY, fetchEmailConnection } from '@/api/emailSetupApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { chipClass } from '@/features/reports/reportStyles'
import { TeamHeader } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { AutomationsTab } from './AutomationsTab'
import { ConnectionTab } from './ConnectionTab'
import { TemplatesTab } from './TemplatesTab'
import { TestTab } from './TestTab'

const TABS = [
  { value: 'automations', label: 'Automations' },
  { value: 'templates', label: 'Templates' },
  { value: 'test', label: 'Send a test' },
  { value: 'connection', label: 'Connection' },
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
      <TeamHeader
        title="Email (ZeptoMail)"
        subtitle="Send template emails from your own verified domain."
        backTo="/admin"
        action={connection && <Badge tone={connection.configured ? 'success' : 'neutral'}>{connection.configured ? 'Connected' : 'Not connected'}</Badge>}
      />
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
              <div className="flex gap-1.5 overflow-x-auto" role="tablist" aria-label="Email setup">
                {TABS.map((t) => (
                  <button key={t.value} type="button" role="tab" aria-selected={tab === t.value} onClick={() => setParams(t.value === tab ? params : { tab: t.value }, { replace: true })} className={chipClass(tab === t.value)}>
                    {t.label}
                  </button>
                ))}
              </div>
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
