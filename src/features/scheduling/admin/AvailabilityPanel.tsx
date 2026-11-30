import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarOff, Globe, Pencil, Plus, Trash2 } from 'lucide-react'
import { deleteSchedule, fetchSchedules, type Schedule } from '@/api/availabilityApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'
import { ScheduleDialog } from './ScheduleDialog'
import { hoursSummary } from './availabilityForm'

/** The saved working hours that booking links can use. */
export function AvailabilityPanel() {
  const { show } = useToast()
  const queryClient = useQueryClient()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const queryKey = ['scheduling-schedules', businessId]
  const query = useQuery({ queryKey, queryFn: fetchSchedules })
  /** 'new' = adding; an id = editing it; null = closed. */
  const [editing, setEditing] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Schedule | null>(null)
  const remove = useMutation({
    mutationFn: (id: string) => deleteSchedule(id),
    onSuccess: () => show({ title: 'Availability deleted', tone: 'success' }),
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
    onSettled: () => {
      setDeleting(null)
      return queryClient.invalidateQueries({ queryKey })
    },
  })
  const schedules = query.data ?? []

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl space-y-3 px-4 pb-10 pt-3 md:px-6">
        <p className="text-[12.5px] text-[var(--text-muted)]">Booking links offer times from these hours. Changing hours changes what customers can book on every link that uses them.</p>
        <Button className="h-11 w-full justify-center gap-1.5 sm:w-auto" onClick={() => setEditing('new')}>
          <Plus size={16} /> New availability
        </Button>

        {query.isLoading ? (
          <PageLoader />
        ) : query.isError && !query.data ? (
          <div className="space-y-3 py-10 text-center">
            <p role="alert" className="text-[13px] text-[var(--error)]">
              {errorText(query.error)}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        ) : schedules.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">No availability yet. Add working hours so people can book.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {schedules.map((s) => (
              <li key={s.id} className="flex min-w-0 flex-col rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]">
                <div className="flex items-start gap-1 py-2 pl-3.5 pr-1.5">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-[14.5px] font-semibold text-[var(--text-h)]">{s.name}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
                      <Globe size={12} aria-hidden /> {s.timezone}
                      {s.is_default && <Badge tone="accent">Default</Badge>}
                    </p>
                  </div>
                  <Button variant="ghost" className="h-11 w-11 shrink-0 justify-center p-0" onClick={() => setEditing(s.id)} aria-label={`Edit ${s.name}`}>
                    <Pencil size={15} />
                  </Button>
                  <Button variant="ghost" className="h-11 w-11 shrink-0 justify-center p-0 text-[var(--error)]" onClick={() => setDeleting(s)} aria-label={`Delete ${s.name}`}>
                    <Trash2 size={15} />
                  </Button>
                </div>
                <dl className="border-t border-[var(--border)] px-3.5 py-2">
                  {hoursSummary(s.rules).map((line) => (
                    <div key={line.day} className="flex gap-3 py-0.5 text-[12.5px]">
                      <dt className="w-9 shrink-0 font-medium text-[var(--text-h)]">{line.day}</dt>
                      <dd className="min-w-0 tabular-nums text-[var(--text-muted)]">{line.text}</dd>
                    </div>
                  ))}
                </dl>
                {s.overrides.length > 0 && (
                  <p className="flex items-center gap-1.5 border-t border-[var(--border)] px-3.5 py-2 text-[12px] text-[var(--text-muted)]">
                    <CalendarOff size={12} aria-hidden /> {s.overrides.length} special date{s.overrides.length === 1 ? '' : 's'}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {editing !== null && <ScheduleDialog id={editing === 'new' ? null : editing} queryKey={queryKey} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog title={`Delete “${deleting.name}”?`} confirmLabel="Delete" busy={remove.isPending} onConfirm={() => remove.mutate(deleting.id)} onClose={() => setDeleting(null)}>
          <p>This can't be undone. Availability that a booking link uses can't be deleted: change the link first.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
