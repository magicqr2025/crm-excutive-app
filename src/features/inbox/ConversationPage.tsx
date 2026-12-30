import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, RotateCcw } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { useRestoreContacts } from '@/features/contactTrash/useContactTrash'
import type { ConversationMessage } from '@/api/inboxApi'
import { useAuthStore } from '@/store/useAuthStore'
import { AiChatBar } from './AiChatBar'
import { AiSendPrompt } from './AiSendPrompt'
import { AssignAiAgentButton } from './AssignAiAgent'
import { isAiAnswering } from './aiChat'
import { ChatMenu } from './ChatMenu'
import { Composer } from './Composer'
import { InboxCallButton } from './InboxCallButton'
import { ConversationInfoSheet } from './ConversationInfoSheet'
import { formatDayLabel, isSessionOpen } from './inboxFormat'
import { MessageBubble } from './MessageBubble'
import {
  useConversation,
  useLoadOlderMessages,
  useMarkConversationRead,
  useMessages,
  useSendContactMessage,
  useSendLocationMessage,
  useSendMediaMessage,
  useSendMessage,
  useSendMessageReaction,
  useSendQuickReply,
  useSendTemplateMessage,
} from './useInbox'
import { useChangeAiAgent } from './useInboxAi'

const NO_MESSAGES: ConversationMessage[] = []

export function ConversationPage() {
  const { conversationId } = useParams<{ conversationId: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const { show } = useToast()
  // Opened from a contact's Inbox button: Back returns to that page (history back keeps its tab, search and scroll).
  const backTo = (location.state as { backTo?: string } | null)?.backTo
  const goBack = () => (backTo ? navigate(-1) : navigate('/inbox'))
  const backLabel = backTo ? 'Back' : 'Back to Inbox'
  const scrollRef = useRef<HTMLDivElement>(null)
  const [infoOpen, setInfoOpen] = useState(false)
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const restoreContact = useRestoreContacts()
  // A send that is waiting for the answer to "the AI agent is still replying".
  const [pendingSend, setPendingSend] = useState<(() => void) | null>(null)
  const changeAi = useChangeAiAgent()

  const { data: conversation, isLoading: isLoadingConversation } = useConversation(conversationId)
  const { data: thread, isLoading: isLoadingMessages } = useMessages(conversationId)
  const messages = thread?.messages ?? NO_MESSAGES
  const loadOlder = useLoadOlderMessages()
  // Where the reader was, taken just before older messages are added above.
  const keepPlace = useRef<{ height: number; top: number } | null>(null)
  const sendMessage = useSendMessage()
  const sendTemplate = useSendTemplateMessage()
  const sendQuickReply = useSendQuickReply()
  const sendMedia = useSendMediaMessage()
  const sendLocation = useSendLocationMessage()
  const sendContact = useSendContactMessage()
  const sendReaction = useSendMessageReaction()
  const markRead = useMarkConversationRead()

  const aiAnswering = isAiAnswering(conversation?.ai)
  /** Sends straight away, unless an AI agent is still answering this chat: then asks first. */
  const guardSend = (run: () => void) => (aiAnswering ? setPendingSend(() => run) : run())
  const unreadCount = conversation?.unreadCount ?? 0

  // Clear the unread badge when the chat is opened, and again if more arrive while it's open.
  useEffect(() => {
    if (conversationId && unreadCount > 0) {
      markRead.mutate(conversationId, {
        onError: (err) => console.error(`[inbox] could not mark conversation ${conversationId} read:`, err),
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, unreadCount])

  const firstId = messages[0]?.id
  const lastId = messages[messages.length - 1]?.id
  useLayoutEffect(() => {
    const box = scrollRef.current
    if (!box || !keepPlace.current) return
    box.scrollTop = box.scrollHeight - keepPlace.current.height + keepPlace.current.top
    keepPlace.current = null
  }, [firstId])

  // To the bottom when the chat opens and when a new message arrives, not when older ones are added.
  // The two loading flags matter: the messages can arrive while the page still shows its loader, so
  // there is nothing to scroll until both are done.
  const stickToBottom = useRef(true)
  useLayoutEffect(() => {
    stickToBottom.current = true
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [lastId, conversationId, isLoadingConversation, isLoadingMessages])

  // Pictures and audio get their height after the text is on screen, which pushes the newest one down.
  function keepAtBottom() {
    const box = scrollRef.current
    if (box && stickToBottom.current) box.scrollTop = box.scrollHeight
  }

  function showOlder() {
    if (!conversationId || !thread?.hasMore || !firstId || loadOlder.isPending) return
    loadOlder.mutate(
      {
        conversationId,
        before: firstId,
        beforeShow: () => {
          const box = scrollRef.current
          if (box) keepPlace.current = { height: box.scrollHeight, top: box.scrollTop }
        },
      },
      { onError: () => show({ title: 'Could not load older messages', tone: 'error' }) },
    )
  }

  function reportFailure(title: string, err: unknown) {
    show({ title, description: err instanceof Error ? err.message : undefined, tone: 'error' })
  }

  if (isLoadingConversation) return <PageLoader />

  // Only chats of leads assigned to this executive are returned, so a missing
  // one is either gone or belongs to someone else.
  if (!conversation) {
    return (
      <div className="mx-auto flex h-full w-full max-w-lg flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-[14px] font-medium text-[var(--text-h)]">This chat isn't available</p>
        <p className="text-[13px] text-[var(--text-muted)]">It may belong to a lead assigned to someone else.</p>
        <button type="button" onClick={goBack} className="text-[13px] font-semibold text-[var(--accent)] hover:underline">
          {backLabel}
        </button>
      </div>
    )
  }

  const sessionOpen = isSessionOpen(conversation.sessionExpiresAt)

  async function confirmSend(stopAi: boolean) {
    const run = pendingSend
    if (!run) return
    if (stopAi) {
      try {
        await changeAi.mutateAsync({ conversationId: conversation!.id, action: 'stop' })
        show({ title: 'AI agent stopped. The chat is yours.', tone: 'success' })
      } catch (err) {
        // If the agent could not be stopped, nothing is sent: the customer could otherwise get two answers.
        setPendingSend(null)
        return show({ title: err instanceof Error ? err.message : 'Could not stop the AI agent, so nothing was sent.', tone: 'error' })
      }
    }
    setPendingSend(null)
    run()
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-lg flex-col bg-[var(--bg)]">
      {/* The only header on this screen: back, who (tap for chat info), then the actions. */}
      <div className="flex shrink-0 items-center gap-1 border-b border-[var(--border)] bg-[var(--surface)] py-2 pl-1 pr-1.5 shadow-[var(--shadow-sm)]">
        <button
          type="button"
          onClick={goBack}
          aria-label={backLabel}
          className="flex h-10 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-h)] hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
        >
          <ArrowLeft size={21} />
        </button>
        <button type="button" onClick={() => setInfoOpen(true)} aria-label={`Chat info for ${conversation.contactName}`} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-0.5 text-left">
          <Avatar name={conversation.contactName} size={40} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[16px] font-semibold leading-tight text-[var(--text-h)]">{conversation.contactName}</span>
            <span className="block truncate text-[12px] tabular-nums text-[var(--text-muted)]">{conversation.contactPhone}</span>
            <span className={`flex items-center gap-1 text-[11.5px] font-semibold leading-tight ${sessionOpen ? 'text-[var(--success)]' : 'text-[var(--warning)]'}`}>
              <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${sessionOpen ? 'bg-[var(--success)]' : 'bg-[var(--warning)]'}`} />
              <span className="truncate">{sessionOpen ? 'Session open' : 'Session closed'}</span>
            </span>
          </span>
        </button>
        <AssignAiAgentButton conversation={conversation} sessionOpen={sessionOpen} />
        <InboxCallButton conversation={conversation} />
        <ChatMenu onInfo={() => setInfoOpen(true)} />
      </div>

      <AiChatBar conversation={conversation} />

      <div
        ref={scrollRef}
        onScroll={(e) => {
          const box = e.currentTarget
          stickToBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80
          if (box.scrollTop < 80) showOlder()
        }}
        onLoadCapture={keepAtBottom}
        onLoadedMetadataCapture={keepAtBottom}
        className="chat-wall min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-2"
      >
        {thread?.hasMore && (
          <div className="flex justify-center py-1">
            <button
              type="button"
              onClick={showOlder}
              disabled={loadOlder.isPending}
              className="h-9 rounded-full bg-[var(--surface)] px-4 text-[12.5px] font-semibold text-[var(--accent-strong)] ring-1 ring-[var(--border)] disabled:opacity-60"
            >
              {loadOlder.isPending ? 'Loading older messages…' : 'Load older messages'}
            </button>
          </div>
        )}
        {isLoadingMessages ? (
          <PageLoader />
        ) : messages.length === 0 ? (
          <p className="mx-auto my-8 w-fit rounded-full bg-[var(--surface)] px-4 py-2 text-center text-[12.5px] text-[var(--text-muted)] ring-1 ring-[var(--border)]">No messages yet. Send a template to start the chat.</p>
        ) : (
          messages.map((m, i) => (
            <Fragment key={m.id}>
            {/* A day divider wherever the date changes. */}
            {(i === 0 || new Date(messages[i - 1].timestamp).toDateString() !== new Date(m.timestamp).toDateString()) && (
              <div className="sticky top-0 z-[1] flex justify-center py-2">
                <span className="rounded-lg bg-[var(--surface)] px-3 py-1 text-[11.5px] font-semibold text-[var(--text-muted)] shadow-[0_1px_2px_rgba(0,0,0,0.05)] ring-1 ring-[var(--border)] backdrop-blur">
                  {formatDayLabel(m.timestamp)}
                </span>
              </div>
            )}
            <MessageBubble
              message={m}
              // Reacting to a customer's message is only allowed while the 24-hour window is open (WhatsApp's rule).
              onReact={
                m.direction === 'in' && sessionOpen && !conversation.blocked
                  ? (emoji) =>
                      sendReaction.mutate(
                        { conversationId: conversation.id, messageId: m.id, emoji },
                        { onError: (err) => reportFailure('Could not send the reaction', err) },
                      )
                  : undefined
              }
            />
            </Fragment>
          ))
        )}
      </div>

      <ConversationInfoSheet conversation={conversation} open={infoOpen} onClose={() => setInfoOpen(false)} />

      {conversation.inTrash ? (
        // The server refuses every send while the contact is in Trash; an admin restores it first.
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-[var(--error)] bg-[var(--surface)] px-4 py-3">
          <p className="min-w-0 flex-1 text-[13px] text-[var(--error)]">This contact is in Trash. Restore it to reply or see its full history.</p>
          {isAdmin && conversation.contactId && (
            <button
              type="button"
              disabled={restoreContact.isPending}
              onClick={() =>
                restoreContact.mutate([conversation.contactId as string], {
                  onSuccess: ({ restored, skipped }) =>
                    skipped.length ? show({ title: `${skipped[0].name}: ${skipped[0].reason}`, tone: 'error' }) : restored > 0 ? show({ title: 'Contact restored', tone: 'success' }) : undefined,
                  onError: (err) => show({ title: err instanceof Error ? err.message : 'Could not restore the contact', tone: 'error' }),
                })
              }
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 text-[13px] font-semibold text-[var(--ink)] disabled:opacity-60"
            >
              <RotateCcw size={14} /> Restore contact
            </button>
          )}
        </div>
      ) : conversation.blocked ? (
        // The server refuses every send to a blocked number, so there is nothing to type into.
        <p className="shrink-0 border-t border-[var(--error)] bg-[var(--surface)] px-4 py-3 text-[13px] text-[var(--error)]">
          This number is blocked. New messages from it are ignored and nobody can send to it. An admin or manager can unblock it from Chat info.
        </p>
      ) : (
      <Composer
        sessionOpen={sessionOpen}
        isSending={sendMessage.isPending || sendTemplate.isPending || sendQuickReply.isPending || sendMedia.isPending}
        onSendMedia={(file, caption) =>
          guardSend(() => sendMedia.mutate({ conversationId: conversation.id, file, caption }, { onError: (err) => reportFailure('Failed to send the file', err) }))
        }
        onSendLocation={(input) =>
          guardSend(() => sendLocation.mutate({ conversationId: conversation.id, input }, { onError: (err) => reportFailure('Failed to send location', err) }))
        }
        onSendContact={(input) =>
          guardSend(() => sendContact.mutate({ conversationId: conversation.id, input }, { onError: (err) => reportFailure('Failed to send contact card', err) }))
        }
        onSend={(text) =>
          guardSend(() => sendMessage.mutate({ conversationId: conversation.id, text }, { onError: (err) => reportFailure('Failed to send message', err) }))
        }
        onSendQuickReply={(quickReplyId) =>
          guardSend(() => sendQuickReply.mutate({ conversationId: conversation.id, quickReplyId }, { onError: (err) => reportFailure('Failed to send quick reply', err) }))
        }
        contact={{ name: conversation.contactName, phone: conversation.contactPhone }}
        onSendTemplate={(templateId, extras) =>
          guardSend(() => sendTemplate.mutate({ conversationId: conversation.id, templateId, extras }, { onError: (err) => reportFailure('Failed to send template', err) }))
        }
      />
      )}

      {pendingSend && (
        <AiSendPrompt agentName={conversation.ai?.agentName ?? null} busy={changeAi.isPending} onStopAndSend={() => void confirmSend(true)} onSendKeep={() => void confirmSend(false)} onCancel={() => setPendingSend(null)} />
      )}
    </div>
  )
}
