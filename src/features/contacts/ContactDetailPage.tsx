import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { PageLoader } from '@/components/ui/Spinner'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLead } from '@/api/queries'
import { CONTACT_DETAIL_TABS, ContactDetailView, type ContactDetailTab } from '@/features/contacts/ContactDetailView'

export function ContactDetailPage() {
  const { leadId = '' } = useParams<{ leadId: string }>()
  const navigate = useNavigate()
  // ?tab=deal|meeting|payment opens that tab directly (e.g. from a Deals card).
  const tabParam = useSearchParams()[0].get('tab') as ContactDetailTab | null
  const initialTab = tabParam && CONTACT_DETAIL_TABS.includes(tabParam) ? tabParam : undefined
  const { data: lead, isLoading } = useLead(leadId)
  const { search, state } = useLocation()
  const queryClient = useQueryClient()

  // Show the unguessable id in the address, whichever link brought us here.
  useEffect(() => {
    if (!lead?.ref || lead.id !== leadId) return
    queryClient.setQueryData(['my-leads', 'one', lead.ref], lead)
    navigate(`/contacts/${lead.ref}${search}`, { replace: true, state })
  }, [lead, leadId, search, state, navigate, queryClient])

  if (isLoading) {
    return <PageLoader fullPage />
  }

  if (!lead) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <p className="text-[13px] text-[var(--text-muted)]">Contact not found.</p>
        <button onClick={() => navigate('/contacts')} className="text-[13px] text-[var(--accent)]">
          Back to contacts
        </button>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col bg-[var(--surface)]">
      <ContactDetailView
        contactId={lead.contact_id}
        leadId={lead.id}
        contactName={lead.contact_name}
        contactPhone={lead.contact_phone}
        followupDate={lead.followup_date}
        followupTime={lead.followup_time}
        followupStatus={lead.followup_status}
        assignToStaffId={lead.assign_to_staff_id ?? null}
        initialTab={initialTab}
        lead={lead}
      />
    </div>
  )
}
