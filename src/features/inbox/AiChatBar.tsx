import { useState } from 'react'
import { Bot, Pause, Play, UserRound, X } from 'lucide-react'
import type { Conversation } from '@/api/inboxApi'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { cn } from '@/lib/utils'
import { useCan } from '@/store/useAuthStore'
import { aiView } from './aiChat'
import { useChangeAiAgent, useFreshChat } from './useInboxAi'

/**
 * The strip under a chat's header that says whether an AI agent is working it, and lets staff take over: Stop while it
 * replies, Resume after a stop or a hand-over, Remove to take the agent off. Nothing shows for a chat that never had one.
 */
export function AiChatBar({ conversation }: { conversation: Conversation }) {
  const toast = useToast()
  const canEdit = useCan('inbox', 'edit')
  const change = useChangeAiAgent()
  const fresh = useFreshChat()
  const [asking, setAsking] = useState<'resume' | 'remove' | null>(null)
  const [checking, setChecking] = useState(false)
  const view = aiView(conversation.ai)
  if (!view || !conversation.ai) return null
  const ai = conversation.ai

  async function run(action: 'stop' | 'resume' | 'remove', done: string) {
    try {
      await change.mutateAsync({ conversationId: conversation.id, action })
      toast.show({ title: done, tone: 'success' })
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
    } finally {
      setAsking(null)
    }
  }

  /** Resume and Remove ask first, after the chat is read again, so they are never based on an old screen. */
  async function ask(action: 'resume' | 'remove') {
    setChecking(true)
    try {
      const now = await fresh(conversation.id)
      const current = aiView(now?.ai)
      if (!now || !current) {
        toast.show({ title: 'This chat no longer has an AI agent.', tone: 'error' })
        return
      }
      if (action === 'resume' && !current.canResume) {
        toast.show({ title: 'The AI agent is already replying to this chat.', tone: 'error' })
        return
      }
      setAsking(action)
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
    } finally {
      setChecking(false)
    }
  }

  return (
    <div
      data-slot="ai-chat-bar"
      className={cn(
        'flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b px-3 py-2 text-[12.5px]',
        view.tone === 'live' && 'border-[var(--accent-border)] bg-[var(--accent-bg)] text-[var(--accent-strong)]',
        view.tone === 'warn' && 'border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--text-h)]',
        view.tone === 'neutral' && 'border-[var(--border)] bg-[var(--surface-hover)] text-[var(--text-muted)]',
      )}
    >
      <span className="flex min-w-0 flex-1 items-start gap-2">
        {view.kind === 'handed_over' ? <UserRound size={14} className="mt-0.5 shrink-0" aria-hidden /> : <Bot size={14} className="mt-0.5 shrink-0" aria-hidden />}
        <span className="min-w-0 break-words">{view.message}</span>
      </span>
      {canEdit && (
        <span className="flex shrink-0 flex-wrap items-center gap-2">
          {view.canStop && (
            <Button variant="secondary" size="sm" className="h-10" disabled={change.isPending} onClick={() => void run('stop', 'AI agent stopped. The chat is yours.')}>
              <Pause size={13} /> Stop AI agent
            </Button>
          )}
          {view.canResume && (
            <Button size="sm" className="h-10" disabled={change.isPending || checking} onClick={() => void ask('resume')}>
              <Play size={13} /> Resume AI
            </Button>
          )}
          <Button variant="secondary" size="sm" className="h-10" aria-label="Take the AI agent off this chat" disabled={change.isPending || checking} onClick={() => void ask('remove')}>
            <X size={13} /> Remove
          </Button>
        </span>
      )}

      {asking === 'resume' && (
        <ConfirmDialog title="Start the AI agent again?" confirmLabel="Resume AI" busy={change.isPending} onConfirm={() => void run('resume', 'AI agent is replying again.')} onClose={() => setAsking(null)}>
          <div className="space-y-2">
            <p>
              “{ai.agentName}” writes the replies on this chat again, in your name. If the customer’s last message is waiting, it answers that straight away. Customers see what it says, and your AI account is charged.
            </p>
            <p>You can stop it again at any time.</p>
          </div>
        </ConfirmDialog>
      )}
      {asking === 'remove' && (
        <ConfirmDialog title="Take the AI agent off this chat?" confirmLabel="Remove" busy={change.isPending} onConfirm={() => void run('remove', 'AI agent removed from this chat.')} onClose={() => setAsking(null)}>
          <p>Nobody answers this chat automatically any more. You can give it to an AI agent again later.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
