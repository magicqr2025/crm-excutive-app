import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { UserRound } from 'lucide-react'
import { ContactPicker } from '@/components/ui/ContactPicker'
import type { CrmContact } from '@/api/crmApi'
import { canGoBack } from '@/lib/history'
import { FormSection, MeetingCreateForm } from './MeetingCreateForm'

/** Scheduling a meeting on its own page. A contact's page sends the client along, and where to return to. */
export function AddMeetingPage() {
  const state = useLocation().state as { prefillContact?: CrmContact; back?: string } | null
  const navigate = useNavigate()
  const [contact, setContact] = useState<CrmContact | null>(state?.prefillContact ?? null)

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg)]">
      <div className="mx-auto w-full max-w-xl space-y-2.5 p-3 sm:p-4">
        <FormSection icon={UserRound} title="Contact">
          <ContactPicker value={contact} onChange={setContact} />
        </FormSection>
        <MeetingCreateForm contactId={contact?.id ?? null} onDone={() => (canGoBack() ? navigate(-1) : navigate(state?.back ?? '/meetings', { replace: true }))} />
      </div>
    </div>
  )
}
