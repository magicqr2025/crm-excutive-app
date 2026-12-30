import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { IndianRupee, UserRound } from 'lucide-react'
import { ContactPicker } from '@/components/ui/ContactPicker'
import type { CrmContact } from '@/api/crmApi'
import { FormSection } from '@/features/meetings/MeetingCreateForm'
import { canGoBack } from '@/lib/history'
import { RecordPaymentForm } from './RecordPaymentForm'

interface AddPaymentState {
  prefillContact?: CrmContact
  /** Sent by a pending row: the client is already known, and for a subscription the form opens on it. */
  contactId?: string
  contactName?: string
  subscriptionId?: string
}

/** Logging a payment on its own page. */
export function AddPaymentPage() {
  const state = useLocation().state as AddPaymentState | null
  const navigate = useNavigate()
  const [contact, setContact] = useState<CrmContact | null>(state?.prefillContact ?? null)
  const contactId = state?.contactId ?? contact?.id ?? null
  const done = () => (canGoBack() ? navigate(-1) : navigate('/payments', { replace: true }))

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg)]">
      <div className="mx-auto w-full max-w-xl space-y-2.5 p-3 pb-6 sm:p-4">
        <FormSection icon={UserRound} title="Contact">
          {state?.contactId ? <p className="text-[14px] font-semibold text-[var(--text-h)]">{state.contactName ?? 'This client'}</p> : <ContactPicker value={contact} onChange={setContact} />}
        </FormSection>
        {contactId ? (
          <FormSection icon={IndianRupee} title="Payment">
            <RecordPaymentForm key={contactId + (state?.subscriptionId ?? '')} contactId={contactId} defaultSubscriptionId={state?.subscriptionId} onDone={done} onCancel={done} />
          </FormSection>
        ) : (
          <p className="text-center text-[12.5px] text-[var(--text-muted)]">Choose a contact first.</p>
        )}
      </div>
    </div>
  )
}
