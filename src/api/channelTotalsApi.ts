import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'

// The Email and Voice figures on the Broadcast channel cards, read and added up as orm-whatsapp's ChannelCards does.

const get = <T>(path: string) => apiRequest<T>(path, { headers: crmSessionAuthHeaders() })

export async function fetchEmailTotals() {
  const { configured } = await get<{ configured: boolean }>('/zeptomail/status')
  if (!configured) return { configured, sends: 0, sent: 0 }
  // The latest 30 sends, the same ones the admin web app counts.
  const { items } = await get<{ items: { sent_count: number }[] }>('/zeptomail/batches?per_page=30')
  return { configured, sends: items.length, sent: items.reduce((n, b) => n + b.sent_count, 0) }
}

export async function fetchVoiceTotals() {
  const [connection, list] = await Promise.all([
    get<{ configured: boolean }>('/voice/connection'),
    get<{ total: number; items: { counts: { connected: number } }[] }>('/voice/campaigns?page=1&per_page=50'),
  ])
  return { configured: connection.configured, campaigns: list.total, answered: list.items.reduce((n, c) => n + c.counts.connected, 0) }
}
