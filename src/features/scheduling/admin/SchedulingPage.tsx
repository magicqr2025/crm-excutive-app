import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { fetchCalendarStatus } from '@/api/availabilityApi'
import { chipClass } from '@/features/reports/reportStyles'
import { TeamHeader } from '@/features/team/teamParts'
import { useAuthStore } from '@/store/useAuthStore'
import { AvailabilityPanel } from './AvailabilityPanel'
import { SettingsPanel } from './SettingsPanel'

/** Admin: working hours and booking settings. Booking links themselves are under Meetings. */
export function SchedulingPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'settings' ? 'settings' : 'availability'
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const calendar = useQuery({ queryKey: ['google-calendar-status', businessId], queryFn: fetchCalendarStatus })
  const broken = calendar.data && (!calendar.data.connected || calendar.data.needs_reconnect)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <TeamHeader title="Scheduling" subtitle="Working hours and booking settings." backTo="/admin" />
      <div className="shrink-0 space-y-2 px-4 pt-3 md:px-6">
        <div className="mx-auto flex w-full max-w-3xl gap-1.5" role="tablist">
          {(['availability', 'settings'] as const).map((value) => (
            <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setParams(value === 'settings' ? { tab: value } : {}, { replace: true })} className={chipClass(tab === value)}>
              {value === 'availability' ? 'Availability' : 'Settings'}
            </button>
          ))}
        </div>
        {broken && (
          <div role="alert" className="mx-auto flex w-full max-w-3xl items-start gap-2 rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-[var(--warning)]" aria-hidden />
            <p>
              <span className="font-semibold">{calendar.data?.connected ? 'Google Calendar needs to be reconnected.' : 'Google Calendar is not connected.'}</span> New bookings won't get a Google Meet link. Connect it in the admin web app: Control Panel → Integrations.
            </p>
          </div>
        )}
      </div>
      {tab === 'availability' ? <AvailabilityPanel /> : <SettingsPanel calendar={calendar.data} />}
    </div>
  )
}
