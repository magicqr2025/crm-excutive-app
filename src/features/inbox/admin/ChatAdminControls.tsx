import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Ban, CheckCircle2, RotateCcw, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Field, Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import type { CrmLead } from '@/api/crmApi'
import { assignConversationAgent, setConversationBlocked, setConversationStatus, transferLead, type Conversation } from '@/api/inboxApi'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { useTeam } from '@/features/team/teamQueries'
import { errorText, SELECT_CLASSES, staffName } from '@/features/team/teamUtils'
import { useAuthStore, useCan, useIsAdminOrManager } from '@/store/useAuthStore'

/** One change to a chat. A transfer moves follow-ups, meetings and tasks too, so everything is read again. */
function useChatAction<T>(fn: (vars: T) => Promise<unknown>, done: (vars: T) => string, close?: () => void) {
  const queryClient = useQueryClient()
  const { show } = useToast()
  return useMutation({
    mutationFn: fn,
    onSuccess: (_data, vars) => {
      show({ title: done(vars), tone: 'success' })
      close?.()
    },
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
    // A refusal can mean someone else changed it first, so refresh either way.
    onSettled: () => queryClient.invalidateQueries(),
  })
}

interface AssignProps {
  conversation: Conversation
  lead: CrmLead | null | undefined
  /** The lead lookup hasn't answered (still loading, or it failed). */
  leadUnknown: boolean
}

/**
 * Who handles the chat. With a lead, picking someone transfers the lead (that is what lets them open the chat),
 * so it asks for a reason. Without one, only the chat's assigned name changes.
 */
function AssignStaff({ conversation, lead, leadUnknown }: AssignProps) {
  const { data: team = [] } = useTeam()
  const { show } = useToast()
  const [target, setTarget] = useState<{ id: string; name: string } | null>(null)
  const [reason, setReason] = useState('')
  const current = (lead ? lead.assign_to_staff_id : conversation.assignedAgentId) ?? ''
  const options = team.filter((m) => m.status === '1' || m.user_id === current)

  const assign = useChatAction(
    (agentId: string | null) => assignConversationAgent(conversation.id, agentId),
    () => 'Chat assignment saved',
  )
  const transfer = useChatAction(
    (vars: { leadId: string; toStaffId: string; reason: string }) => transferLead(vars.leadId, vars.toStaffId, vars.reason),
    () => 'Lead transferred',
    () => setTarget(null),
  )

  function pick(id: string) {
    if (id === current) return
    if (!lead) return assign.mutate(id || null)
    const member = team.find((m) => m.user_id === id)
    if (!member) return
    setReason('')
    setTarget({ id, name: staffName(member) })
  }

  return (
    <div className="space-y-1.5">
      <label className="block">
        <span className="mb-1 block text-[12.5px] text-[var(--text-muted)]">Assigned staff</span>
        <select value={current} onChange={(e) => pick(e.target.value)} disabled={leadUnknown || assign.isPending || transfer.isPending} className={`${SELECT_CLASSES} h-11 w-full`}>
          {(!lead || !current) && <option value="">Unassigned</option>}
          {options.map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {staffName(m)}
            </option>
          ))}
        </select>
      </label>
      {!leadUnknown && !lead && (
        <p className="text-[12px] text-[var(--text-muted)]">No lead was found for this chat. Assigning only sets the name here: staff can open a chat once they own the contact's lead.</p>
      )}

      {target && lead && (
        <ConfirmDialog
          title="Transfer this lead?"
          confirmLabel="Transfer"
          busy={transfer.isPending}
          onConfirm={() => {
            if (!reason.trim()) return show({ title: 'Add a reason for the transfer', tone: 'error' })
            transfer.mutate({ leadId: lead.id, toStaffId: target.id, reason: reason.trim() })
          }}
          onClose={() => setTarget(null)}
        >
          <p className="mb-3">
            <span className="font-semibold">{conversation.contactName}</span> will go to <span className="font-semibold">{target.name}</span>, together with the chat, follow-ups, meetings, payments and open tasks on this lead.
          </p>
          <Field label="Reason *" hint="Needed to transfer. It shows in the lead's activity log.">
            <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Needs a Hindi speaker" />
          </Field>
        </ConfirmDialog>
      )}
    </div>
  )
}

function BlockButton({ conversation }: { conversation: Conversation }) {
  const [confirming, setConfirming] = useState(false)
  const block = useChatAction(
    (blocked: boolean) => setConversationBlocked(conversation.id, blocked),
    (blocked) => (blocked ? 'Number blocked' : 'Number unblocked'),
    () => setConfirming(false),
  )
  if (!conversation.contactId) return null

  return (
    <>
      <Button
        variant="secondary"
        className={`h-11 justify-center gap-1.5 ${conversation.blocked ? '' : 'text-[var(--error)]'}`}
        onClick={() => (conversation.blocked ? block.mutate(false) : setConfirming(true))}
        disabled={block.isPending}
      >
        {conversation.blocked ? <ShieldCheck size={15} /> : <Ban size={15} />}
        {conversation.blocked ? 'Unblock number' : 'Block number'}
      </Button>
      {confirming && (
        <ConfirmDialog title="Block this number?" confirmLabel="Block number" busy={block.isPending} onConfirm={() => block.mutate(true)} onClose={() => setConfirming(false)}>
          <p>
            {conversation.contactName} ({conversation.contactPhone}) will no longer reach you: new messages are ignored (no alert, no automation, no AI reply, no new lead) and nobody can send to this number. You can unblock it at any time.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}

/** Actions on a chat. Anyone who may edit the inbox can resolve / reopen it; assigning is the admin's; managers also get block / unblock. */
export function ChatAdminControls(props: AssignProps) {
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const canBlock = useIsAdminOrManager()
  const canResolve = useCan('inbox', 'edit')
  const { conversation } = props
  const resolved = conversation.status === 'resolved'
  const status = useChatAction(
    (next: 'open' | 'resolved') => setConversationStatus(conversation.id, next),
    (next) => (next === 'resolved' ? 'Chat marked resolved' : 'Chat reopened'),
  )
  if (!isAdmin && !canBlock && !canResolve) return null

  return (
    <div className="mt-3 space-y-3 border-t border-[var(--border)] pt-3">
      {isAdmin && <AssignStaff {...props} />}
      <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
        {canResolve && (
          <Button variant="secondary" className="h-11 justify-center gap-1.5" onClick={() => status.mutate(resolved ? 'open' : 'resolved')} disabled={status.isPending}>
            {resolved ? <RotateCcw size={15} /> : <CheckCircle2 size={15} />}
            {resolved ? 'Reopen chat' : 'Mark resolved'}
          </Button>
        )}
        {canBlock && <BlockButton conversation={conversation} />}
      </div>
    </div>
  )
}
