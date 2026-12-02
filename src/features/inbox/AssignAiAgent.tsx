import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Sparkles } from 'lucide-react'
import type { AiAgentChoice, Conversation } from '@/api/inboxApi'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { errorText } from '@/features/team/teamUtils'
import { cn } from '@/lib/utils'
import { useAuthStore, useCan } from '@/store/useAuthStore'
import { useAiAgentChoices, useAssignAiAgent, useFreshChat } from './useInboxAi'

/** Header button: give this chat to an AI agent, or switch it to another. Shown to anyone who may edit chats. */
export function AssignAiAgentButton({ conversation, sessionOpen }: { conversation: Conversation; sessionOpen: boolean }) {
  const canEdit = useCan('inbox', 'edit')
  const [open, setOpen] = useState(false)
  if (!canEdit || conversation.blocked) return null
  const has = Boolean(conversation.ai)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={has ? 'AI agent on this chat' : 'Give this chat to an AI agent'}
        title="AI agent"
        className={cn(
          'flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]',
          has ? 'bg-[var(--accent-bg)] text-[var(--accent-strong)]' : 'text-[var(--text-muted)]',
        )}
      >
        <Sparkles size={18} />
      </button>
      {open && <AgentSheet conversation={conversation} sessionOpen={sessionOpen} onClose={() => setOpen(false)} />}
    </>
  )
}

function AgentSheet({ conversation, sessionOpen, onClose }: { conversation: Conversation; sessionOpen: boolean; onClose: () => void }) {
  const toast = useToast()
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const choices = useAiAgentChoices(true)
  const assign = useAssignAiAgent()
  const fresh = useFreshChat()
  const [picked, setPicked] = useState<AiAgentChoice | null>(null)
  const [checking, setChecking] = useState(false)
  const current = conversation.ai
  const agents = choices.data ?? []

  /** The chat is read again first: if it was blocked or taken by an agent meanwhile, nothing is sent. */
  async function pick(agent: AiAgentChoice) {
    setChecking(true)
    try {
      const now = await fresh(conversation.id)
      if (!now) return void toast.show({ title: 'This chat is not available any more.', tone: 'error' })
      if (now.blocked) return void toast.show({ title: 'This number is blocked.', tone: 'error' })
      if (now.ai?.agentId === agent.id && now.ai.status === 'active' && now.ai.agentActive) return void toast.show({ title: `${agent.name} is already replying to this chat.`, tone: 'error' })
      setPicked(agent)
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
    } finally {
      setChecking(false)
    }
  }

  async function confirm() {
    if (!picked) return
    try {
      await assign.mutateAsync({ conversationId: conversation.id, agentId: picked.id })
      toast.show({ title: `${picked.name} is now handling this chat`, tone: 'success' })
      onClose()
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      setPicked(null)
    }
  }

  const close = () => !assign.isPending && onClose()
  return (
    <Dialog open onClose={close} variant="sheet" className="sm:max-w-sm">
      <Dialog.Header>
        <Dialog.Title>{picked ? `Give this chat to “${picked.name}”?` : 'AI agent'}</Dialog.Title>
        <Dialog.CloseButton onClose={close} />
      </Dialog.Header>
      <Dialog.Body className="space-y-3 text-[13.5px] text-[var(--text)]">
        {picked ? (
          <div className="space-y-2">
            <p>
              From now on “{picked.name}” writes the replies on this chat, in your name. If {conversation.contactName}’s last message is waiting, it answers that straight away. They see what it writes, and your AI account is charged.
            </p>
            {!sessionOpen && <p className="rounded-xl bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text-h)]">The 24-hour window is closed, so it can’t message them until they write to you.</p>}
            <p>You can stop it at any time. If you type a reply yourself while it is on, you are asked first.</p>
          </div>
        ) : choices.isLoading ? (
          <PageLoader />
        ) : choices.isError ? (
          <div className="space-y-3 text-center">
            <p role="alert" className="text-[var(--error)]">
              {errorText(choices.error)}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void choices.refetch()}>
              Try again
            </Button>
          </div>
        ) : agents.length === 0 ? (
          <p className="text-[var(--text-muted)]">
            No AI agents are switched on yet.{' '}
            {isAdmin ? (
              <Link to="/admin/ai/agents" className="font-semibold text-[var(--accent-strong)] underline">
                Open AI agents
              </Link>
            ) : (
              'Ask an admin to create and switch one on.'
            )}
          </p>
        ) : (
          <>
            <p className="text-[12.5px] text-[var(--text-muted)]">{current ? 'Choose another agent for this chat.' : 'Choose an agent. You confirm before it starts.'}</p>
            <ul className="space-y-2">
              {agents.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    disabled={checking}
                    onClick={() => void pick(a)}
                    className="flex min-h-12 w-full items-start gap-3 rounded-xl bg-[var(--surface)] px-3.5 py-2.5 text-left ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)] disabled:opacity-60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[14px] font-semibold text-[var(--text-h)]">{a.name}</span>
                      {a.description && <span className="block break-words text-[12px] text-[var(--text-muted)]">{a.description}</span>}
                    </span>
                    {current?.agentId === a.id && <Check size={16} className="mt-0.5 shrink-0 text-[var(--accent-strong)]" aria-label="Already on this chat" />}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Dialog.Body>
      {picked && (
        <Dialog.Footer>
          <Button variant="secondary" onClick={() => setPicked(null)} disabled={assign.isPending}>
            Back
          </Button>
          <Button onClick={() => void confirm()} disabled={assign.isPending}>
            {assign.isPending ? 'Starting…' : 'Give this chat'}
          </Button>
        </Dialog.Footer>
      )}
    </Dialog>
  )
}
