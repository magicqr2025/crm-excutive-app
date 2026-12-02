import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Bot, GraduationCap, RotateCcw, Send, UserRound } from 'lucide-react'
import { addAiCorrection, aiAgentKey, testAiAgent, AI_AGENTS_KEY, type AgentTestMessage, type AiAgentInput } from '@/api/aiAgentsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { errorText } from '@/features/team/teamUtils'
import { cn } from '@/lib/utils'
import { MAX_TEST_MESSAGES, MAX_TEST_TEXT } from './agentUi'

interface ChatMessage extends AgentTestMessage {
  id: number
  handoff?: boolean
  handoffReason?: string | null
  /** The customer message this reply answered, kept so a correction can quote it. */
  answeredQuestion?: string
  taught?: boolean
}

/**
 * Talk to the agent as a customer, using the editor's current (even unsaved) values. Nothing is sent to a customer
 * and nothing is stored, but each reply is a real call to your AI account and uses its tokens.
 */
export function AgentTestChat({ agentId, config, ready }: { agentId?: string; config: AiAgentInput; ready: boolean }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [teaching, setTeaching] = useState<number | null>(null)
  const [lesson, setLesson] = useState('')
  const nextId = useRef(1)
  const bottomRef = useRef<HTMLDivElement>(null)

  const test = useMutation({ mutationFn: testAiAgent })
  const teach = useMutation({ mutationFn: (input: { question: string; wrong_answer: string; correction: string }) => addAiCorrection(agentId!, input) })

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages, test.isPending])

  const full = messages.length >= MAX_TEST_MESSAGES

  function send() {
    const text = draft.trim()
    if (!text || test.isPending || full || !ready) return
    const history: ChatMessage[] = [...messages, { id: nextId.current++, role: 'customer', text }]
    setMessages(history)
    setDraft('')
    test.mutate(
      { ...(agentId ? { agent_id: agentId } : {}), config, messages: history.map((m) => ({ role: m.role, text: m.text })) },
      {
        onSuccess: (r) => {
          if (!r.reply) return
          setMessages((prev) => [...prev, { id: nextId.current++, role: 'agent', text: r.reply!, handoff: r.handoff, handoffReason: r.handoff_reason, answeredQuestion: text }])
        },
        onError: (e) => toast.show({ title: errorText(e), tone: 'error' }),
      },
    )
  }

  function saveLesson(m: ChatMessage) {
    const correction = lesson.trim()
    if (!correction || !agentId) return
    teach.mutate(
      { question: (m.answeredQuestion ?? '').slice(0, 1000), wrong_answer: m.text.slice(0, 2000), correction },
      {
        onSuccess: () => {
          setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, taught: true } : x)))
          setTeaching(null)
          setLesson('')
          void queryClient.invalidateQueries({ queryKey: aiAgentKey(agentId) })
          void queryClient.invalidateQueries({ queryKey: AI_AGENTS_KEY })
          toast.show({ title: 'Saved. The agent follows this from now on.', tone: 'success' })
        },
        onError: (e) => toast.show({ title: errorText(e), tone: 'error' }),
      },
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]">
      <div className="flex items-start justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-[var(--text-h)]">Test chat</h2>
          <p className="text-[12px] text-[var(--text-muted)]">Write as a customer. Nothing is sent to anyone, but each reply uses your AI account’s tokens. Unsaved changes above are used straight away.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setMessages([])} disabled={messages.length === 0} className="shrink-0">
          <RotateCcw size={13} /> Start over
        </Button>
      </div>

      <div className="max-h-[26rem] min-h-40 space-y-3 overflow-y-auto bg-[var(--bg)] px-3 py-3">
        {messages.length === 0 && <p className="mx-auto max-w-xs py-8 text-center text-[12.5px] text-[var(--text-muted)]">Ask what a customer would: a price, a timing, something it should not know, or ask for a person.</p>}
        {messages.map((m) => (
          <div key={m.id} className={cn('flex gap-2', m.role === 'customer' ? 'justify-end' : 'justify-start')}>
            {m.role === 'agent' && (
              <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                <Bot size={13} />
              </span>
            )}
            <div className="max-w-[85%] min-w-0">
              <div className={cn('whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-[13px] leading-snug', m.role === 'customer' ? 'rounded-br-sm bg-[var(--accent)] text-white' : 'rounded-bl-sm bg-[var(--surface)] text-[var(--text)] ring-1 ring-[var(--border)]')}>{m.text}</div>
              {m.role === 'agent' && (
                <div className="mt-1 space-y-1.5">
                  {m.handoff && (
                    <p className="flex items-start gap-1.5 text-[11.5px] text-[var(--warning)]">
                      <UserRound size={12} className="mt-0.5 shrink-0" />
                      <span>Would hand over to a person{m.handoffReason ? `: ${m.handoffReason}` : ''}</span>
                    </p>
                  )}
                  {m.taught ? (
                    <Badge tone="success">Taught</Badge>
                  ) : teaching === m.id ? (
                    <div className="space-y-1.5 rounded-xl bg-[var(--surface)] p-2 ring-1 ring-[var(--border)]">
                      {agentId ? (
                        <>
                          <p className="text-[11.5px] text-[var(--text-muted)]">What should it have said, or done? This applies to real chats right away if the agent is on.</p>
                          <Textarea rows={3} value={lesson} onChange={(e) => setLesson(e.target.value)} maxLength={2000} placeholder="e.g. Tell them the course is ₹4,999 and offer the free demo." autoFocus />
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => saveLesson(m)} disabled={!lesson.trim() || teach.isPending}>
                              Save correction
                            </Button>
                            <Button variant="secondary" size="sm" onClick={() => setTeaching(null)}>
                              Cancel
                            </Button>
                          </div>
                        </>
                      ) : (
                        <p className="text-[11.5px] text-[var(--text-muted)]">Save the agent first, then you can teach it from here.</p>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setTeaching(m.id)
                        setLesson('')
                      }}
                      className="flex h-8 items-center gap-1 text-[12px] text-[var(--text-muted)] hover:text-[var(--accent-strong)]"
                    >
                      <GraduationCap size={13} /> Wrong answer? Teach it
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
        {test.isPending && <p className="pl-8 text-[12px] text-[var(--text-muted)]">Typing…</p>}
        <div ref={bottomRef} />
      </div>

      <form
        className="flex items-end gap-2 border-t border-[var(--border)] p-3"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <Textarea
          rows={1}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={MAX_TEST_TEXT}
          disabled={!ready || full}
          placeholder={!ready ? 'Add a name and instructions first' : full ? 'Start over to keep testing' : 'Write as the customer…'}
          className="max-h-28 min-h-11"
        />
        <Button type="submit" disabled={!draft.trim() || test.isPending || full || !ready} aria-label="Send" className="h-11">
          <Send size={15} />
        </Button>
      </form>
    </div>
  )
}
