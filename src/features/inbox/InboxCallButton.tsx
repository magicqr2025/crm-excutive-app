import { useState } from 'react'
import { Phone } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { useLeadForContact } from '@/api/queries'
import type { Conversation } from '@/api/inboxApi'
import { DispositionForm } from '@/features/calling/DispositionForm'
import { useCallLead } from '@/features/calling/useCallLead'

/**
 * Calls the chat's contact from the chat header: opens the phone's dialer, and — when the contact has a lead —
 * the Call Status popup beside it, so the result is logged the same way as everywhere else.
 * An unassigned lead is claimed first (the same rule as the Call buttons on the contact and follow-up pages).
 */
export function InboxCallButton({ conversation }: { conversation: Conversation }) {
  const { startCall, isClaiming } = useCallLead()
  const { data: lead } = useLeadForContact(conversation.contactId, conversation.contactPhone)
  const [dialedLeadId, setDialedLeadId] = useState<string | null>(null)

  if (!conversation.contactPhone) return null

  function call() {
    startCall({
      leadId: lead?.id ?? null,
      phone: conversation.contactPhone,
      countryCode: lead?.contact_country_code,
      assignToStaffId: lead?.assign_to_staff_id,
      onDial: () => {
        if (lead) setDialedLeadId(lead.id)
      },
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={call}
        disabled={isClaiming}
        aria-label={`Call ${conversation.contactName}`}
        title="Call"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-strong)] hover:bg-[var(--accent)] hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:opacity-60"
      >
        <Phone size={18} />
      </button>
      <Dialog open={dialedLeadId !== null && lead?.id === dialedLeadId} onClose={() => setDialedLeadId(null)} variant="sheet">
        <Dialog.Header>
          <Dialog.Title>Call status · {conversation.contactName}</Dialog.Title>
          <Dialog.CloseButton onClose={() => setDialedLeadId(null)} />
        </Dialog.Header>
        <Dialog.Body>{lead && <DispositionForm key={lead.id} lead={lead} onSubmitted={() => setDialedLeadId(null)} />}</Dialog.Body>
      </Dialog>
    </>
  )
}
