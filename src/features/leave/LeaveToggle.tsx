import { useState } from 'react'
import { Briefcase } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { staffMe } from '@/lib/staffAuthClient'
import { setMyLeaveStatus } from '@/api/crmApi'
import { useAuthStore } from '@/store/useAuthStore'
import { useToast } from '@/components/ui/useToast'
import { cn } from '@/lib/utils'

/**
 * Side menu switch for "On leave" (a full row in the phone menu, an icon in the narrow rail). While on, the executive gets no new leads (automatic distribution
 * and Start Calling skip them); leads they already have stay with them. It never turns off by
 * itself, so the menu keeps showing it until they (or an admin) switch it off.
 */
export function LeaveToggle({ variant }: { variant: 'menu' | 'rail' }) {
  const user = useAuthStore((s) => s.user)
  const isOwner = useAuthStore((s) => s.isOwner)
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId)
  const queryClient = useQueryClient()
  const { show } = useToast()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const { data: onLeave, isSuccess } = useQuery({
    queryKey: ['my-leave-status', activeBusinessId, user?.id ?? null],
    queryFn: async () => (await staffMe()).on_leave === true,
    enabled: !!user && !!activeBusinessId,
    staleTime: 60_000,
  })
  const setLeave = useMutation({
    mutationFn: setMyLeaveStatus,
    onSuccess: (res) => {
      queryClient.setQueryData(['my-leave-status', activeBusinessId, user?.id ?? null], res.on_leave)
      setConfirmOpen(false)
      show({
        title: res.on_leave ? "You are not working — you won't get new leads" : 'You are working — new leads will come to you again',
        tone: 'success',
      })
    },
    onError: (err) => show({ title: err instanceof Error ? err.message : 'Something went wrong', tone: 'error' }),
  })

  // The owner doesn't take calling shifts: shown to them only while "on leave" is on, so they can switch back.
  if (!isSuccess || (isOwner && !onLeave)) return null
  return (
    <>
    <button
      type="button"
      role="switch"
      aria-checked={!onLeave}
      aria-label={onLeave ? 'Not working' : 'Working'}
      disabled={setLeave.isPending}
      onClick={() => (onLeave ? setLeave.mutate(false) : setConfirmOpen(true))}
      title={onLeave ? 'You are not working and not getting new leads. Tap to switch to Working.' : 'Switch off when you are on leave: you will get no new leads.'}
      className={cn(
        'flex rounded-lg font-medium transition-colors disabled:opacity-60',
        variant === 'menu' ? 'w-full items-center gap-3 px-3 py-2.5 text-[13.5px]' : 'w-full flex-col items-center gap-1 py-2 text-[9.5px] leading-tight',
        onLeave
          ? 'bg-[color-mix(in_srgb,var(--warning)_15%,transparent)] text-[var(--warning)]'
          : 'text-[var(--text)] hover:bg-[var(--surface-hover)]',
      )}
    >
      {variant === 'menu' && <Briefcase size={17} aria-hidden className={onLeave ? undefined : 'text-[var(--text-muted)]'} />}
      <span className={variant === 'menu' ? 'flex-1 text-left' : 'order-last text-center'}>{onLeave ? 'Not working' : 'Working'}</span>
      <span
        aria-hidden
        className={cn('relative inline-flex h-4 w-7 items-center rounded-full transition-colors', onLeave ? 'bg-[var(--border)]' : 'bg-[var(--success)]')}
      >
        <span className={cn('inline-block h-3 w-3 rounded-full bg-white transition-transform', onLeave ? 'translate-x-0.5' : 'translate-x-3.5')} />
      </span>
    </button>

    <Dialog
      open={confirmOpen}
      onClose={() => setConfirmOpen(false)}
      className="max-w-xs self-center !h-auto rounded-[var(--radius-card)] border border-[var(--border)]"
    >
      <div className="flex flex-col items-center px-6 pb-5 pt-6 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--warning)_15%,transparent)] text-[var(--warning)]">
          <Briefcase size={22} />
        </span>
        <p className="mt-3 text-[16px] font-semibold text-[var(--text-h)]">Switch to Not working?</p>
        <p className="mt-1.5 text-[13px] text-[var(--error)]">Remember to switch back to Working when you are back.</p>
        <div className="mt-5 grid w-full grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => setConfirmOpen(false)}>
            Cancel
          </Button>
          <Button onClick={() => setLeave.mutate(true)} disabled={setLeave.isPending}>
            {setLeave.isPending ? 'Saving…' : 'Yes'}
          </Button>
        </div>
      </div>
    </Dialog>
    </>
  )
}
