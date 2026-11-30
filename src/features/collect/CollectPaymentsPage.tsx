import { useSearchParams } from 'react-router-dom'
import type { PaymentLinkStatus } from '@/api/collectApi'
import { chipClass } from '@/features/reports/reportStyles'
import { TeamHeader } from '@/features/team/teamParts'
import { PaymentLinksPanel } from './PaymentLinksPanel'
import { PaymentSetupPanel } from './PaymentSetupPanel'

const STATUSES: PaymentLinkStatus[] = ['open', 'submitted', 'approved', 'rejected']

/** Admin: payment links and approvals, and the bank / UPI details clients pay to. */
export function CollectPaymentsPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'setup' ? 'setup' : 'links'
  const asked = params.get('filter') as PaymentLinkStatus
  const filter = STATUSES.includes(asked) ? asked : ''

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <TeamHeader title="Collect Payments" subtitle="Clients pay by UPI or bank; you check and approve" backTo="/admin" />
      <div className="mx-auto flex w-full max-w-3xl shrink-0 gap-1.5 px-4 pt-3 md:px-6">
        <button type="button" aria-pressed={tab === 'links'} onClick={() => setParams({}, { replace: true })} className={chipClass(tab === 'links')}>
          Payment links
        </button>
        <button type="button" aria-pressed={tab === 'setup'} onClick={() => setParams({ tab: 'setup' }, { replace: true })} className={chipClass(tab === 'setup')}>
          Payment details
        </button>
      </div>
      {tab === 'setup' ? (
        <PaymentSetupPanel />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-5xl px-4 pb-10 pt-3 md:px-6">
            <PaymentLinksPanel filter={filter} onFilter={(next) => setParams(next ? { filter: next } : {}, { replace: true })} />
          </div>
        </div>
      )}
    </div>
  )
}
