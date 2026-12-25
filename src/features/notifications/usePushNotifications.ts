import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { LocalNotifications } from '@capacitor/local-notifications'
import { registerFcmToken, unregisterFcmToken } from '@/api/crmApi'
import { useToast } from '@/components/ui/useToast'

// The last FCM token this device registered, kept so logout can tell crmbackend
// which token to drop.
const FCM_TOKEN_STORAGE_KEY = 'exec_fcm_token'

function storeFcmToken(token: string | null) {
  try {
    if (token) localStorage.setItem(FCM_TOKEN_STORAGE_KEY, token)
    else localStorage.removeItem(FCM_TOKEN_STORAGE_KEY)
  } catch {
    // Storage unavailable — logout then falls back to unregister() alone.
  }
}

function loadFcmToken(): string | null {
  try {
    return localStorage.getItem(FCM_TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

// Called on logout, before the session token is cleared. Two layers:
// 1. Ask crmbackend to drop this device's token (immediate; needs network).
// 2. unregister() deletes the token in Firebase itself, so even if step 1
//    failed the old token is dead — crmbackend prunes it on its next send.
// Never throws and never takes longer than ~3s, so logout can't get stuck.
export async function teardownPushNotifications(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  const token = loadFcmToken()
  if (token) {
    await unregisterFcmToken(token, AbortSignal.timeout(3000)).catch((err) =>
      console.error('Failed to unregister push token', err),
    )
  }
  await PushNotifications.unregister().catch((err) => console.error('Push unregister failed', err))
  storeFcmToken(null)
}

// Android 8+ ties a notification's sound/vibration/importance to its channel, not to the
// individual notification — so each tone needs its own channel. Android locks a channel's
// settings after first creation, so a changed sound needs a new id. The ids must match
// crmbackend's notifications.service.js, and each file lives in android/app/src/main/res/raw.
const CHANNELS = {
  whatsapp: { id: 'whatsapp_messages', name: 'WhatsApp messages', description: 'New messages in chats assigned to you', sound: 'whatsapp_voice_tone.mp3', visibility: 0 as const }, // text hidden on a locked screen
  task: { id: 'task_alerts', name: 'Tasks', description: 'Task notifications', sound: 'task.mp3', visibility: 1 as const },
  normal: { id: 'normal_updates', name: 'General updates', description: 'Follow-ups, meetings, Team Chat and other updates', sound: 'normal_update.mp3', visibility: 1 as const },
}

const channelFor = (entityType: string | undefined) =>
  entityType === 'whatsapp' ? CHANNELS.whatsapp : entityType === 'task' ? CHANNELS.task : CHANNELS.normal

async function ensureChannels() {
  if (Capacitor.getPlatform() !== 'android') return
  for (const channel of Object.values(CHANNELS)) {
    // importance 4 = IMPORTANCE_HIGH: pops up with sound.
    await PushNotifications.createChannel({ ...channel, importance: 4 }).catch((err) => console.error('Failed to create notification channel', channel.id, err))
  }
}

// Sent by crmbackend's reminder job (see crmbackend src/jobs/followupReminderJob.js):
// data = { entityType: 'followup' | 'meeting', entityId: string }.
function routeFor(data: Record<string, string> | undefined): string | null {
  if (data?.entityType === 'whatsapp') return data.entityId ? `/inbox/${data.entityId}` : '/inbox'
  if (data?.entityType === 'followup' && data.entityId) return `/followups/${data.entityId}`
  if (data?.entityType === 'meeting') return data.entityId ? `/meetings/${data.entityId}` : '/meetings'
  if (data?.entityType === 'task') return data.entityId ? `/tasks/${data.entityId}` : '/tasks'
  // Team booking links: a meeting waiting to be taken, where the Take button is.
  if (data?.entityType === 'booking_unclaimed') return '/meetings'
  if (data?.entityType === 'subscription') return '/subscriptions'
  if (data?.entityType === 'flag_request') return '/contacts?tab=flags'
  if (data?.entityType === 'ticket') return data.entityId ? `/tickets/${data.entityId}` : '/tickets'
  if (data?.entityType === 'chat') return data.entityId ? `/team-chat/${data.entityId}` : '/team-chat'
  return null
}

// Android doesn't show a system notification for an FCM message while the app
// is in the foreground — it's left to the app. We post one ourselves via
// Local Notifications so a reminder looks the same whether the app is open,
// backgrounded, or closed. Capped to int32 (LocalNotifications requires a
// numeric id) and de-duplicated per push by reusing its own id/tag.
function localNotificationId(pushId: string | undefined): number {
  if (!pushId) return Date.now() % 2147483647
  let hash = 0
  for (let i = 0; i < pushId.length; i++) hash = (hash * 31 + pushId.charCodeAt(i)) | 0
  return Math.abs(hash) % 2147483647
}

// Asks for notification permission, gets this device's FCM token and registers
// it with crmbackend. Mounted only inside the authenticated shell, so it runs
// after every login. A no-op outside the native app (browser dev server).
//
// Needs android/app/google-services.json from the Firebase console — without it
// the native push plugin has no Firebase app to register with.
export function usePushNotifications() {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  // Latest navigate/toast for the listeners below. The toast context value is a
  // new object whenever a toast appears, so depending on it directly would tear
  // down and re-register push on every toast.
  const latest = useRef({ navigate, toast, queryClient, pathname })
  useEffect(() => {
    latest.current = { navigate, toast, queryClient, pathname }
  })

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return

    let cancelled = false
    const handles: Promise<{ remove: () => Promise<void> }>[] = []

    // Listeners first, so the token event from register() below can't be missed.
    handles.push(
      PushNotifications.addListener('registration', ({ value }) => {
        storeFcmToken(value)
        registerFcmToken(value).catch((err) => console.error('Failed to register push token', err))
      }),
      PushNotifications.addListener('registrationError', (err) => {
        console.error('Push registration error', err)
      }),
      // Foreground: post a real system notification ourselves (see localNotificationId
      // above) so it's visible the same way as the backgrounded/closed case, plus an
      // in-app toast for whoever is looking at the screen right now.
      PushNotifications.addListener('pushNotificationReceived', (n) => {
        const pushData = (n.data ?? {}) as Record<string, string>
        // A chat message: show it in the thread / list / badge now instead of at the next poll.
        if (pushData.entityType === 'chat') {
          void latest.current.queryClient.invalidateQueries({ queryKey: ['team-chat'] })
          void latest.current.queryClient.invalidateQueries({ queryKey: ['notifications'] })
          // Already reading that conversation: the message appears on screen, no pop-up needed.
          if (pushData.entityId && latest.current.pathname === `/team-chat/${pushData.entityId}`) return
        }
        const isWhatsapp = pushData.entityType === 'whatsapp'
        if (isWhatsapp) {
          void latest.current.queryClient.invalidateQueries({ queryKey: ['conversations'] })
          void latest.current.queryClient.invalidateQueries({ queryKey: ['messages', pushData.entityId] })
          if (latest.current.pathname === `/inbox/${pushData.entityId}`) return
        }
        latest.current.toast.show({ title: n.title ?? 'Reminder', description: n.body })
        const data = (n.data ?? {}) as Record<string, string>
        LocalNotifications.schedule({
          notifications: [
            {
              // One per chat: a newer message replaces the older one.
              id: localNotificationId(isWhatsapp ? `whatsapp_${pushData.entityId}` : n.id),
              title: n.title ?? 'Reminder',
              body: n.body ?? '',
              extra: data,
              channelId: channelFor(pushData.entityType).id,
              largeIcon: 'staffcrm_logo', // res/drawable-nodpi: the full logo, on the right
            },
          ],
        }).catch((err) => console.error('Failed to post local notification', err))
      }),
      // The user tapped a notification (app was backgrounded or closed).
      PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
        const to = routeFor(notification.data as Record<string, string> | undefined)
        if (to) latest.current.navigate(to)
      }),
      // The user tapped the notification we posted ourselves above (foreground case).
      LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
        const to = routeFor(notification.extra as Record<string, string> | undefined)
        if (to) latest.current.navigate(to)
      }),
    )

    void (async () => {
      await ensureChannels()
      let { receive } = await PushNotifications.checkPermissions()
      if (receive === 'prompt' || receive === 'prompt-with-rationale') {
        ;({ receive } = await PushNotifications.requestPermissions())
      }
      // Local Notifications tracks its own permission state even though it's the
      // same OS permission as push on Android — request it too, best-effort.
      await LocalNotifications.requestPermissions().catch(() => {})
      if (receive !== 'granted' || cancelled) return
      await PushNotifications.register()
    })().catch((err) => console.error('Push setup failed', err))

    return () => {
      cancelled = true
      handles.forEach((h) => void h.then((handle) => handle.remove()))
    }
  }, [])
}
