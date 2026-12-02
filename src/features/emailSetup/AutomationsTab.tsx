import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Send, Trash2 } from 'lucide-react'
import { EMAIL_AUTOMATIONS_KEY, EMAIL_EVENTS_KEY, fetchEmailAutomations, fetchEmailEvents, setEmailAutomationActive, type EmailAutomation, type EmailEvent } from '@/api/emailSetupApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ToggleRow } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { RemoveAutomationDialog, TestAutomationDialog, TurnOnDialog } from './AutomationDialogs'
import { describeRecipients } from './automationUi'
import { useStaffNames } from './useStaffNames'

/** Admin: "when this happens, send this email" for tickets, meetings, payments and subscriptions. */
export function AutomationsTab() {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const events = useQuery({ queryKey: EMAIL_EVENTS_KEY, queryFn: fetchEmailEvents, staleTime: 10 * 60_000 })
  const automations = useQuery({ queryKey: EMAIL_AUTOMATIONS_KEY, queryFn: fetchEmailAutomations })
  const staffNameOf = useStaffNames()
  const [turningOn, setTurningOn] = useState<EmailAutomation | null>(null)
  const [removing, setRemoving] = useState<EmailAutomation | null>(null)
  const [testing, setTesting] = useState<EmailAutomation | null>(null)
  const [testTo, setTestTo] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const groups = useMemo(() => {
    const map = new Map<string, EmailEvent[]>()
    for (const e of events.data ?? []) map.set(e.group, [...(map.get(e.group) ?? []), e])
    return [...map.entries()]
  }, [events.data])
  const eventOf = (key: string) => events.data?.find((e) => e.key === key)

  async function switchOff(a: EmailAutomation) {
    setBusyId(a.id)
    try {
      await setEmailAutomationActive(a.id, false)
      await queryClient.invalidateQueries({ queryKey: EMAIL_AUTOMATIONS_KEY })
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
    } finally {
      setBusyId(null)
    }
  }

  const failed = [events, automations].find((q) => q.isError && !q.data)
  if (events.isLoading || automations.isLoading) return <PageLoader />
  if (failed) {
    return (
      <div className="space-y-3 py-10 text-center">
        <p role="alert" className="text-[13px] text-[var(--error)]">
          {errorText(failed.error)}
        </p>
        <Button variant="secondary" size="sm" onClick={() => void failed.refetch()}>
          Try again
        </Button>
      </div>
    )
  }

  const all = automations.data ?? []
  return (
    <div className="space-y-5">
      <p className="px-1 text-[12.5px] text-[var(--text-muted)]">
        Pick an event, choose a template and say who gets it. Once an automation is switched on, the email goes out by itself every time the event happens. New ones are saved switched off, so you can test first.
      </p>
      {groups.map(([group, items]) => (
        <div key={group} className="space-y-2">
          <h2 className="px-1 text-[12px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{group}</h2>
          {items.map((event) => {
            const mine = all.filter((a) => a.event_key === event.key)
            return (
              <section key={event.key} className="rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-semibold text-[var(--text-h)]">{event.label}</p>
                    <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">{event.description}</p>
                  </div>
                  <Button size="sm" variant="secondary" className="shrink-0" onClick={() => navigate(`/admin/email/automations/new?event=${encodeURIComponent(event.key)}`)}>
                    <Plus size={13} /> Set up
                  </Button>
                </div>
                {mine.length > 1 && <p className="mt-2 rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12px] text-[var(--text-h)]">This event has {mine.length} emails set up. Every one that is switched on is sent.</p>}
                {mine.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {mine.map((a) => (
                      <li key={a.id} className="rounded-xl bg-[var(--surface-hover)]">
                        <div className="flex items-start justify-between gap-2 px-3 pt-2.5">
                          <p className="min-w-0 break-words text-[13.5px] font-medium text-[var(--text-h)]">{a.template_name || a.template_key}</p>
                          <Badge tone={a.is_active ? 'success' : 'neutral'}>{a.is_active ? 'On' : 'Off'}</Badge>
                        </div>
                        <p className="break-words px-3 text-[12px] text-[var(--text-muted)]">To: {describeRecipients(event, a.recipients, staffNameOf)}</p>
                        <ToggleRow
                          title="Sends automatically"
                          text={a.is_active ? 'On. It goes out every time.' : 'Off. Nothing is sent.'}
                          checked={a.is_active}
                          disabled={busyId === a.id}
                          onChange={(on) => (on ? setTurningOn(a) : void switchOff(a))}
                        />
                        <div className="flex flex-wrap gap-2 px-3 pb-2.5">
                          <Button size="sm" variant="secondary" onClick={() => setTesting(a)}>
                            <Send size={13} /> Test
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => navigate(`/admin/email/automations/${a.id}/edit`)}>
                            <Pencil size={13} /> Edit
                          </Button>
                          <Button size="sm" variant="secondary" aria-label="Remove" onClick={() => setRemoving(a)}>
                            <Trash2 size={13} />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
        </div>
      ))}

      {turningOn && <TurnOnDialog key={turningOn.id} target={turningOn} event={eventOf(turningOn.event_key)} staffNameOf={staffNameOf} onClose={() => setTurningOn(null)} />}
      {removing && <RemoveAutomationDialog key={removing.id} target={removing} event={eventOf(removing.event_key)} onClose={() => setRemoving(null)} />}
      {testing && <TestAutomationDialog key={testing.id} target={testing.id} templateName={testing.template_name || testing.template_key} email={testTo} onEmail={setTestTo} onClose={() => setTesting(null)} />}
    </div>
  )
}
