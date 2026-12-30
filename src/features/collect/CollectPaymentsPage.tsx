import { useSearchParams } from 'react-router-dom'
import { Landmark, Link2 } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import type { PaymentLinkStatus } from '@/api/collectApi'
import { cn } from '@/lib/utils'
import { PaymentLinksPanel } from './PaymentLinksPanel'
import { PaymentSetupPanel } from './PaymentSetupPanel'

const STATUSES: PaymentLinkStatus[] = ['open', 'submitted', 'approved', 'rejected']

const TABS = [
  { value: 'links', label: 'Payment links', icon: Link2 },
  { value: 'setup', label: 'Payment details', icon: Landmark },
] as const

/** Admin: payment links and approvals, and the bank / UPI details clients pay to. */
export function CollectPaymentsPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'setup' ? 'setup' : 'links'
  const asked = params.get('filter') as PaymentLinkStatus
  const filter = STATUSES.includes(asked) ? asked : ''

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <PageHeader title="Collect Payments" />
      <div role="tablist" className="flex shrink-0 border-b border-[var(--border)] bg-[var(--surface)]">
        {TABS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setParams(value === 'setup' ? { tab: 'setup' } : {}, { replace: true })}
            className={cn('flex h-11 flex-1 items-center justify-center gap-2 border-b-2 text-[13.5px] font-semibold', tab === value ? 'border-[var(--accent)] text-[var(--accent-strong)]' : 'border-transparent text-[var(--text-muted)]')}
          >
            <Icon size={16} aria-hidden /> {label}
          </button>
        ))}
      </div>
      {tab === 'setup' ? (
        <PaymentSetupPanel />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-5xl px-3 pb-10 pt-3 md:px-6">
            <PaymentLinksPanel filter={filter} onFilter={(next) => setParams(next ? { filter: next } : {}, { replace: true })} />
          </div>
        </div>
      )}
    </div>
  )
}
