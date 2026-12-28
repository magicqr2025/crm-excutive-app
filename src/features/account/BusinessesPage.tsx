import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Building2, Check, Plus } from 'lucide-react'
import { fetchMySubscription, SUBSCRIPTION_KEY } from '@/api/accountApi'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/useToast'
import { PageHeader } from '@/components/layout/PageHeader'
import { errorText } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'

/** Admin: the businesses on this account. The owner can switch between them and add one. */
export function BusinessesPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const businesses = useAuthStore((s) => s.businesses)
  const activeId = useAuthStore((s) => s.activeBusinessId)
  const isOwner = useAuthStore((s) => s.isOwner)
  const switchBusiness = useAuthStore((s) => s.switchBusiness)
  const [switchingTo, setSwitchingTo] = useState<string | null>(null)
  const subscription = useQuery({ queryKey: SUBSCRIPTION_KEY, queryFn: fetchMySubscription, enabled: isOwner })
  const max = subscription.data?.plan?.limits?.maxBusinesses ?? null
  const full = max != null && businesses.length >= max

  async function choose(id: string) {
    setSwitchingTo(id)
    try {
      await switchBusiness(id)
    } catch (err) {
      setSwitchingTo(null)
      toast.show({ title: errorText(err), tone: 'error' })
    }
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Businesses" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-xl space-y-3 px-3 py-3 md:px-6">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[12.5px] text-[var(--text-muted)]">
              {max != null ? `${businesses.length} of ${max} used` : `${businesses.length} ${businesses.length === 1 ? 'business' : 'businesses'}`}
            </p>
            {/* Shown to every admin; someone who isn't the owner is told on the next page how to do it. */}
            <Button className="h-10 rounded-xl" onClick={() => navigate('/admin/businesses/new')} disabled={full}>
              <Plus size={16} /> Add business
            </Button>
          </div>
          {isOwner && full && (
            <p role="status" className="rounded-2xl bg-[var(--warning-bg)] px-4 py-3 text-[13px] text-[var(--text-h)]">
              Your plan allows up to {max} {max === 1 ? 'business' : 'businesses'}, and you have {businesses.length}. To add more, upgrade the plan in the admin web app.
            </p>
          )}
          {!isOwner && <p className="px-1 text-[12.5px] text-[var(--text-muted)]">Only the business owner can switch between businesses or add one.</p>}
          {businesses.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">No businesses found.</p>
          ) : (
            <ul className="space-y-2">
              {businesses.map((b) => {
                const active = b.id === activeId
                return (
                  <li key={b.id} className={`flex min-h-14 items-center gap-3 rounded-2xl bg-[var(--surface)] px-3.5 py-3 ring-1 ${active ? 'ring-[var(--accent)]' : 'ring-[var(--border)]'}`}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-bg)] text-[var(--accent-strong)]">
                      <Building2 size={18} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[14.5px] font-semibold text-[var(--text-h)]">{b.name}</span>
                      {active && (
                        <span className="mt-0.5 inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent-strong)]">
                          <Check size={12} aria-hidden /> You are in this business
                        </span>
                      )}
                    </span>
                    {isOwner && !active && (
                      <Button size="sm" variant="secondary" onClick={() => void choose(b.id)} disabled={switchingTo !== null}>
                        {switchingTo === b.id ? 'Switching…' : 'Switch'}
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
