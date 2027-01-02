import { useQuery } from '@tanstack/react-query'
import { checkContactUpload } from '@/api/crmApi'
import { useAuthStore } from '@/store/useAuthStore'
import { cn } from '@/lib/utils'

/**
 * Whether a file about to be uploaded fits the plan's contact limit. A failed check does not block:
 * the server refuses an upload that does not fit anyway.
 */
export function useContactUploadCheck(rows: { phone: string; countryCode?: string }[]) {
  const query = useQuery({
    queryKey: ['contact-upload-check', rows.map((r) => `${r.countryCode ?? ''}${r.phone}`).join()],
    queryFn: () => checkContactUpload(rows),
    enabled: rows.length > 0,
    // The contact count changes with every upload, so never reuse an old answer.
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })
  return { check: query.data, checking: query.isLoading, blocked: query.data?.allowed === false }
}

/** How a file fits the plan. Nothing at all when the plan has no limit. */
export function ContactUploadLimitNotice({ check }: { check: ReturnType<typeof useContactUploadCheck>['check'] }) {
  if (!check || check.limit == null) return null
  return (
    <p
      className={cn(
        'rounded-xl border px-3 py-2 text-[12.5px]',
        check.allowed ? 'border-[var(--border)] text-[var(--text-muted)]' : 'border-[var(--error)] text-[var(--error)]',
      )}
    >
      {check.allowed
        ? `Your plan: ${check.used} of ${check.limit} contacts used. This file adds ${check.new_count} new.`
        : `Contact limit reached: this file adds ${check.new_count} new contacts, but your plan (${check.limit} contacts) has room for ${check.remaining}. Ask the owner to upgrade the plan.`}
    </p>
  )
}

/** "450 / 500 contacts used", only when the plan sets a limit. */
export function ContactUsageLine() {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const { data } = useQuery({ queryKey: ['contact-usage', businessId], queryFn: () => checkContactUpload([]), enabled: Boolean(businessId), staleTime: 30_000, retry: false })
  if (data?.limit == null) return null
  const used = data.used ?? 0
  const share = data.limit > 0 ? used / data.limit : 1
  return (
    <div className="space-y-1">
      <p className={cn('text-[12.5px] font-medium', share >= 1 ? 'text-[var(--error)]' : 'text-[var(--text-muted)]')}>
        {used.toLocaleString()} / {data.limit.toLocaleString()} contacts used{share >= 1 ? ' · limit reached, bulk upload is blocked' : ''}
      </p>
      <div className="h-1 overflow-hidden rounded-full bg-[var(--border)]">
        <div
          className="h-full rounded-full"
          style={{ width: `${Math.min(100, share * 100)}%`, background: share >= 1 ? 'var(--error)' : share >= 0.9 ? 'var(--warning)' : 'var(--accent)' }}
        />
      </div>
    </div>
  )
}
