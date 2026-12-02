import { TeamHeader } from '@/features/team/teamParts'
import { GoogleCalendarCard } from './GoogleCalendarCard'
import { McpCard } from './McpCard'

/** Admin: connect Google Calendar, and connect AI assistants. */
export function IntegrationsPage() {
  return (
    <div className="flex h-full flex-col">
      <TeamHeader title="Integrations" subtitle="Google Calendar and AI assistants." backTo="/admin" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          <GoogleCalendarCard />
          <McpCard />
          <p className="px-1 text-[12px] text-[var(--text-muted)]">Email has its own page: Admin → Email (ZeptoMail). The WhatsApp connection is coming next.</p>
        </div>
      </div>
    </div>
  )
}
