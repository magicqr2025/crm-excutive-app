import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Ban, Check, ChevronRight, Mail, Phone, Search, ShieldCheck, SlidersHorizontal, UserPlus } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { cn } from '@/lib/utils'
import type { TeamMember } from '@/api/teamApi'
import { useSetStaffAvailability, useTeam } from './teamQueries'
import { useAuthStore } from '@/store/useAuthStore'
import { availabilityOf, errorText, staffName } from './teamUtils'

type StatusFilter = 'all' | 'active' | 'not_working' | 'inactive'

export function StaffListPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const { data: staff = [], isLoading, isError, error, refetch } = useTeam()
  const setAvailability = useSetStaffAvailability()
  const userId = useAuthStore((s) => s.user?.id)
  const viewerIsOwner = staff.find((m) => m.user_id === userId)?.is_owner === true
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [role, setRole] = useState('')
  const [pickingRole, setPickingRole] = useState(false)

  const active = staff.filter((m) => m.status === '1')
  const counts: { value: StatusFilter; label: string; n: number }[] = [
    { value: 'all', label: 'All staff', n: staff.length },
    { value: 'active', label: 'Active', n: active.length },
    { value: 'not_working', label: 'Not working', n: active.filter((m) => m.on_leave).length },
    { value: 'inactive', label: 'Inactive', n: staff.length - active.length },
  ]

  const roleNames = useMemo(() => [...new Set(staff.map((m) => m.user_role_type_name).filter((r): r is string => !!r))].sort(), [staff])

  // Sorted by name, so rows don't move when someone is updated and the next tap hits the same person.
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase()
    return [...staff]
      .sort((a, b) => staffName(a).localeCompare(staffName(b)) || Number(a.user_id) - Number(b.user_id))
      .filter((m) => {
        const state = availabilityOf(m)
        if (status === 'active' && state === 'inactive') return false
        if ((status === 'inactive' || status === 'not_working') && state !== status) return false
        if (role && m.user_role_type_name !== role) return false
        return !term || [staffName(m), m.user_email, m.user_phone, m.user_role_type_name].some((v) => v?.toLowerCase().includes(term))
      })
  }, [staff, search, status, role])

  // Only changes who gets NEW leads; leads they already have stay with them.
  function changeWorking(member: TeamMember, notWorking: boolean) {
    const name = staffName(member)
    setAvailability.mutate(
      { userId: member.user_id, patch: { on_leave: notWorking } },
      {
        onSuccess: () => toast.show({ title: notWorking ? `${name} is not working — no new leads` : `${name} is working — new leads resume`, tone: 'success' }),
        onError: (err) => toast.show({ title: errorText(err), tone: 'error' }),
      },
    )
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="mx-auto w-full max-w-4xl space-y-3 px-3 pb-8 pt-3 md:px-6">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email or phone…" aria-label="Search staff" className="h-11 rounded-full pl-10" />
          </div>
          {roleNames.length > 1 && (
            <button
              type="button"
              onClick={() => setPickingRole(true)}
              aria-label={`Filter by role: ${role || 'All roles'}`}
              className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full ring-1', role ? 'bg-[var(--accent)] text-white ring-[var(--accent)]' : 'bg-[var(--surface)] text-[var(--text-h)] ring-[var(--border)]')}
            >
              <SlidersHorizontal size={17} aria-hidden />
            </button>
          )}
          <button type="button" onClick={() => navigate('/admin/staff/new')} className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-[13px] font-semibold text-white">
            <UserPlus size={16} aria-hidden />
            Add staff
          </button>
        </div>

        {/* Each count is also a filter. */}
        <div className="grid grid-cols-4 gap-1.5">
          {counts.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-pressed={status === c.value}
              onClick={() => setStatus((current) => (current === c.value ? 'all' : c.value))}
              className={cn('min-w-0 rounded-xl px-1 py-1.5 text-center', status === c.value ? 'bg-[var(--accent-bg)] ring-2 ring-[var(--accent)]' : 'bg-[var(--surface)] ring-1 ring-[var(--border)]')}
            >
              <span className="block font-mono-num text-[19px] font-semibold leading-tight text-[var(--text-h)]">{isLoading ? '–' : c.n}</span>
              <span className="block truncate text-[11.5px] font-medium text-[var(--text-h)]">{c.label}</span>
            </button>
          ))}
        </div>
        {role && (
          <button type="button" onClick={() => setRole('')} className="rounded-full bg-[var(--accent-bg)] px-3 py-1 text-[12px] font-semibold text-[var(--accent-strong)]">
            {role} ✕
          </button>
        )}

        {isLoading ? (
          <PageLoader label="Loading staff…" />
        ) : isError ? (
          <div className="space-y-3 py-10 text-center">
            <p className="text-[13px] text-[var(--error)]">{errorText(error)}</p>
            <Button variant="secondary" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        ) : visible.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">{staff.length === 0 ? 'No staff yet. Add your first staff member.' : 'No staff member matches these filters.'}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {visible.map((member) => {
              const name = staffName(member)
              const state = availabilityOf(member)
              return (
                <li key={member.user_id} className="flex flex-col gap-2 rounded-2xl bg-[var(--surface)] p-3 ring-1 ring-[var(--border)]">
                  <Link to={`/admin/staff/${member.user_id}`} aria-label={`Edit ${name}`} className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]">
                    <Avatar name={name} size={46} className={cn(state === 'inactive' && 'opacity-50 grayscale')} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-[15px] font-semibold text-[var(--text-h)]">{name}</span>
                        {member.is_admin && <ShieldCheck size={14} aria-label="Admin" className="shrink-0 text-[var(--accent-strong)]" />}
                      </span>
                      <span className="flex items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
                        <Mail size={11} aria-hidden className="shrink-0" />
                        <span className="truncate">{member.user_email ?? '—'}</span>
                      </span>
                      {member.user_phone && (
                        <span className="flex items-center gap-1.5 font-mono-num text-[12px] text-[var(--text-muted)]">
                          <Phone size={11} aria-hidden /> {member.user_phone}
                        </span>
                      )}
                    </span>
                    <ChevronRight size={17} aria-hidden className="shrink-0 text-[var(--text-muted)]" />
                  </Link>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border)] pt-2">
                    {member.user_role_type_name && <Badge tone="info">{member.user_role_type_name}</Badge>}
                    {member.is_owner ? <Badge tone="accent">Owner</Badge> : member.is_admin && <Badge tone="neutral">{member.user_role_type_name ? 'Admin access' : 'Admin'}</Badge>}
                    {state !== 'inactive' && member.receives_leads === false && (
                      <Badge tone="error">
                        <Ban size={11} aria-hidden /> Leads off
                      </Badge>
                    )}
                    {state === 'inactive' ? (
                      <span className="ml-auto text-[12px] text-[var(--text-muted)]">Inactive account</span>
                    ) : (
                      <div role="group" aria-label={`${name} availability`} className="ml-auto flex rounded-full bg-[var(--surface-hover)] p-0.5">
                        {[
                          { notWorking: false, label: 'Working', on: 'bg-[var(--success)] text-white' },
                          { notWorking: true, label: 'Not working', on: 'bg-[var(--error)] text-white' },
                        ].map((o) => {
                          const selected = (state === 'not_working') === o.notWorking
                          return (
                            <button
                              key={o.label}
                              type="button"
                              aria-pressed={selected}
                              // Only the owner may change the owner's account.
                              disabled={setAvailability.isPending || (!!member.is_owner && !viewerIsOwner && member.user_id !== userId)}
                              onClick={() => !selected && changeWorking(member, o.notWorking)}
                              className={cn('h-8 whitespace-nowrap rounded-full px-3 text-[12px] font-semibold disabled:opacity-60', selected ? o.on : 'text-[var(--text-muted)]')}
                            >
                              {o.label}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {pickingRole && (
        <Dialog open onClose={() => setPickingRole(false)} variant="sheet" className="sm:max-w-xs">
          <Dialog.Header>
            <Dialog.Title>Filter by role</Dialog.Title>
            <Dialog.CloseButton onClose={() => setPickingRole(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-1 px-2 py-2">
            {['', ...roleNames].map((r) => (
              <button
                key={r || 'all'}
                type="button"
                aria-pressed={role === r}
                onClick={() => {
                  setRole(r)
                  setPickingRole(false)
                }}
                className={cn('flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-[14px]', role === r ? 'bg-[var(--accent-bg)] font-semibold text-[var(--accent-strong)]' : 'text-[var(--text-h)]')}
              >
                <span className="flex-1">{r || 'All roles'}</span>
                {role === r && <Check size={16} aria-hidden />}
              </button>
            ))}
          </Dialog.Body>
        </Dialog>
      )}
    </div>
  )
}
