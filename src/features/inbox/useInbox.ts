import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as inboxApi from '@/api/inboxApi'
import { sendQuickReply } from '@/api/quickRepliesApi'
import { staffMe } from '@/lib/staffAuthClient'
import { useAuthStore, useCanAccess } from '@/store/useAuthStore'

// The inbox polls instead of holding a socket open: crmbackend stores inbound
// messages from Meta's webhook, and these intervals pick them up.
const CONVERSATIONS_POLL_MS = 8000
const MESSAGES_POLL_MS = 5000

/** The newest chats. Shared by the message sound and the inbox's "New message" bar. */
export function useRecentChats(enabled: boolean) {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  return useQuery({
    queryKey: ['conversations', 'recent', businessId],
    queryFn: inboxApi.fetchRecentConversations,
    enabled: enabled && Boolean(businessId),
    refetchInterval: CONVERSATIONS_POLL_MS,
    // Keep checking while the tab or app is behind something else: that is when the sound matters most.
    refetchIntervalInBackground: true,
  })
}

/** The number on the Inbox icon and tile; undefined until it is known. */
export function useUnreadChatCount() {
  const canView = useCanAccess('inbox')
  const businessId = useAuthStore((s) => s.activeBusinessId)
  return useQuery({
    queryKey: ['conversations', 'unread-count', businessId],
    queryFn: inboxApi.fetchUnreadChatCount,
    enabled: canView && Boolean(businessId),
    refetchInterval: CONVERSATIONS_POLL_MS,
  }).data
}

export function useConversation(conversationId: string | undefined) {
  return useQuery({
    queryKey: ['conversations', 'one', conversationId],
    queryFn: () => inboxApi.fetchConversation(conversationId as string),
    enabled: !!conversationId,
    refetchInterval: CONVERSATIONS_POLL_MS,
    retry: false,
  })
}

function mergeMessages(have: inboxApi.ConversationMessage[], incoming: inboxApi.ConversationMessage[]) {
  const byId = new Map(have.map((m) => [m.id, m]))
  for (const m of incoming) byId.set(m.id, m)
  return [...byId.values()].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp) || Number(a.id) - Number(b.id))
}

/**
 * A chat's messages. Each refresh asks only for the newest page and adds it to what is loaded, so older
 * messages pulled in by scrolling up stay without being downloaded again.
 */
export function useMessages(conversationId: string | undefined) {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: ['messages', conversationId],
    queryFn: async (): Promise<inboxApi.MessagePage> => {
      const latest = await inboxApi.fetchMessages(conversationId as string)
      // Read after the request, so older messages that arrived meanwhile are kept.
      const have = queryClient.getQueryData<inboxApi.MessagePage>(['messages', conversationId])
      if (!have?.messages.length) return latest
      const known = new Set(have.messages.map((m) => m.id))
      // Nothing in common means more than a page arrived since the last look: start again from the newest.
      if (!latest.messages.some((m) => known.has(m.id))) return latest
      return { messages: mergeMessages(have.messages, latest.messages), hasMore: have.hasMore }
    },
    enabled: !!conversationId,
    refetchInterval: MESSAGES_POLL_MS,
  })
}

/** Loads the page before the oldest message on screen. `beforeShow` runs just before the list grows. */
export function useLoadOlderMessages() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ conversationId, before }: { conversationId: string; before: string; beforeShow: () => void }) => inboxApi.fetchMessages(conversationId, before),
    onSuccess: (older, { conversationId, beforeShow }) => {
      beforeShow()
      queryClient.setQueryData<inboxApi.MessagePage>(['messages', conversationId], (have) =>
        have ? { messages: mergeMessages(older.messages, have.messages), hasMore: older.hasMore } : have,
      )
    },
  })
}

export function useSendMessage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ conversationId, text }: { conversationId: string; text: string }) => inboxApi.sendMessage(conversationId, text),
    onSuccess: (_data, { conversationId }) => {
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] })
      queryClient.invalidateQueries({ queryKey: ['conversations'] })
    },
  })
}

export function useSendTemplateMessage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ conversationId, templateId, extras }: { conversationId: string; templateId: string; extras?: inboxApi.TemplateSendExtras }) =>
      inboxApi.sendTemplateMessage(conversationId, templateId, extras),
    onSuccess: (_data, { conversationId }) => {
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] })
      queryClient.invalidateQueries({ queryKey: ['conversations'] })
    },
  })
}

export function useMarkConversationRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (conversationId: string) => inboxApi.markConversationRead(conversationId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['conversations'] }),
  })
}

export function useStartConversation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (contactId: string) => inboxApi.startConversation(contactId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['conversations'] }),
  })
}

export function useSendableTemplates(enabled: boolean) {
  return useQuery({ queryKey: ['inbox-templates'], queryFn: inboxApi.fetchSendableTemplates, enabled, staleTime: 60 * 1000 })
}

// 'none' = the message has no stored file (e.g. received before inbound media was saved),
// 'failed' = it could not be loaded; both show "not available" instead of an endless "Loading…".
export type MessageMediaState = 'none' | 'loading' | 'ready' | 'failed'

// Fetches a message's attachment through the authenticated proxy and hands back
// an object URL, revoked when it changes or the bubble unmounts.
export function useMessageMediaUrl(message: { id: string; mediaUrl?: string | null }): { url: string | null; state: MessageMediaState } {
  const [url, setUrl] = useState<string | null>(null)
  // The id of the message whose file failed to load (so a different message starts clean).
  const [failedId, setFailedId] = useState<string | null>(null)

  useEffect(() => {
    if (!message.mediaUrl) return
    let objectUrl: string | null = null
    let cancelled = false
    inboxApi
      .fetchMessageMedia(message.id)
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch((err) => {
        console.error(`[inbox] could not load attachment for message ${message.id}:`, err)
        if (!cancelled) setFailedId(message.id)
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [message.id, message.mediaUrl])

  if (!message.mediaUrl) return { url: null, state: 'none' }
  if (failedId === message.id) return { url: null, state: 'failed' }
  return url ? { url, state: 'ready' } : { url: null, state: 'loading' }
}

// What the Company WhatsApp button needs to know: is a number connected, and
// what is the company's logo (saved by crmbackend when an admin signs in).
export function useWhatsappCompanyAccess() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId)
  const { data: connection, isLoading } = useQuery({
    queryKey: ['inbox-connection', activeBusinessId],
    queryFn: inboxApi.fetchConnectionStatus,
    enabled: !!activeBusinessId,
    staleTime: 60 * 1000,
  })
  const { data: logoUrl } = useQuery({
    queryKey: ['company-branding', activeBusinessId],
    queryFn: async () => (await staffMe()).brandFaviconUrl ?? null,
    enabled: !!activeBusinessId,
    staleTime: 5 * 60 * 1000,
  })
  return {
    // The one switch for "bought CRM + WhatsApp"; the boss plan has no field for
    // it yet, so every business is entitled and only a connected number gates it.
    entitled: true,
    connected: connection?.connected ?? false,
    isLoading,
    logoUrl: logoUrl ?? null,
  }
}

export function useSendQuickReply() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ conversationId, quickReplyId }: { conversationId: string; quickReplyId: string }) => sendQuickReply(conversationId, quickReplyId),
    onSuccess: (_data, { conversationId }) => {
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] })
      queryClient.invalidateQueries({ queryKey: ['conversations'] })
    },
  })
}

// Files, locations, contact cards and reactions all refresh the chat the same way once sent.
function useChatMutation<V extends { conversationId: string }>(fn: (v: V) => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (_data, { conversationId }) => {
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] })
      queryClient.invalidateQueries({ queryKey: ['conversations'] })
    },
  })
}

export function useSendMediaMessage() {
  return useChatMutation(({ conversationId, file, caption }: { conversationId: string; file: File; caption?: string }) =>
    inboxApi.sendMediaMessage(conversationId, file, caption),
  )
}

export function useSendLocationMessage() {
  return useChatMutation(({ conversationId, input }: { conversationId: string; input: inboxApi.ShareLocationInput }) =>
    inboxApi.sendLocationMessage(conversationId, input),
  )
}

export function useSendContactMessage() {
  return useChatMutation(({ conversationId, input }: { conversationId: string; input: inboxApi.ShareContactInput }) =>
    inboxApi.sendContactMessage(conversationId, input),
  )
}

export function useSendMessageReaction() {
  return useChatMutation(({ messageId, emoji }: { conversationId: string; messageId: string; emoji: string }) =>
    inboxApi.sendMessageReaction(messageId, emoji),
  )
}
