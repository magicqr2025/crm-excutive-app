import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCw, UserPlus, UserRound } from 'lucide-react'
import { fetchVoiceCall } from '@/api/voiceApi'
import { reanalyseVoiceCall, saveVoiceCallContact } from '@/api/voiceReportsApi'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { CallBody } from '@/features/contacts/lead/CallBody'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { Section, TeamHeader } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'

const BACK = '/admin/voice/calls'

/** Admin: one AI call in full, with the two things an admin can do to it. */
export function VoiceCallPage() {
  const { callId = '' } = useParams()
  const queryClient = useQueryClient()
  const toast = useToast()
  const call = useQuery({ queryKey: ['voice', 'call', callId], queryFn: () => fetchVoiceCall(callId), enabled: Boolean(callId) })
  const [dialog, setDialog] = useState<'analyse' | 'save' | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const data = call.data

  async function analyse() {
    setBusy(true)
    try {
      const updated = await reanalyseVoiceCall(callId)
      queryClient.setQueryData(['voice', 'call', callId], updated)
      void queryClient.invalidateQueries({ queryKey: ['voice', 'admin-calls'] })
      toast.show({ title: 'The call was read again', tone: 'success' })
      setDialog(null)
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  async function saveContact() {
    setBusy(true)
    try {
      const updated = await saveVoiceCallContact(callId, name.trim() || undefined)
      queryClient.setQueryData(['voice', 'call', callId], updated)
      void queryClient.invalidateQueries({ queryKey: ['voice', 'admin-calls'] })
      toast.show({ title: 'The number was saved as a contact', tone: 'success' })
      setDialog(null)
    } catch (err) {
      // A saved contact is only certain once the call is read back.
      void queryClient.invalidateQueries({ queryKey: ['voice', 'call', callId] })
      toast.show({ title: errorText(err), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <TeamHeader title={data ? (data.contact_name ?? data.phone_masked) : 'AI call'} subtitle={data?.agent_name ?? undefined} backTo={BACK} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl space-y-3 px-4 py-4 md:px-6">
          {call.isLoading ? (
            <PageLoader />
          ) : call.isError || !data ? (
            <div className="space-y-3 py-10 text-center">
              <p role="alert" className="text-[13px] text-[var(--error)]">
                {call.isError ? errorText(call.error) : 'This call could not be found.'}
              </p>
              <Button variant="secondary" size="sm" onClick={() => void call.refetch()}>
                Try again
              </Button>
            </div>
          ) : (
            <>
              <Section title="What you can do" hint="Only admins see these.">
                <div className="flex flex-wrap gap-2">
                  {data.lead_id ? (
                    <Link to={`/contacts/${data.lead_id}`} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[var(--border)] px-3.5 text-[13px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)]">
                      <UserRound size={14} /> Open contact
                    </Link>
                  ) : (
                    <Button variant="secondary" onClick={() => setDialog('save')}>
                      <UserPlus size={14} /> Save number as contact
                    </Button>
                  )}
                  {data.status === 'connected' && (
                    <Button variant="secondary" onClick={() => setDialog('analyse')}>
                      <RefreshCw size={14} /> Read the call again
                    </Button>
                  )}
                </div>
              </Section>
              {/* Keyed by the call so opening another starts clean. */}
              <div className="overflow-hidden rounded-2xl ring-1 ring-[var(--border)]">
                <CallBody key={callId} callId={callId} />
              </div>
            </>
          )}
        </div>
      </div>

      {dialog === 'analyse' && (
        <ConfirmDialog title="Read this call again?" confirmLabel="Read again" busy={busy} onConfirm={() => void analyse()} onClose={() => setDialog(null)}>
          <p>Your AI model reads the transcript again and replaces the summary, score and what the client wanted. It uses AI tokens from your own account. Nothing is done to the contact or sent to anyone.</p>
        </ConfirmDialog>
      )}
      {dialog === 'save' && (
        <ConfirmDialog title="Save this number as a contact?" confirmLabel="Save contact" busy={busy} onConfirm={() => void saveContact()} onClose={() => setDialog(null)}>
          <div className="space-y-3">
            <p>This call was made to a number that is not in your contacts. Saving adds it as a new contact, and this call shows on its page.</p>
            <Field label="Name" hint="Optional.">
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className="h-11" />
            </Field>
          </div>
        </ConfirmDialog>
      )}
    </div>
  )
}
