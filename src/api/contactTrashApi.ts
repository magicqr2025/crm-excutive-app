// Contact Trash (owner and admin only): delete moves a contact to Trash, restore brings it back, delete forever
// removes it (payments, deals and subscriptions are kept). Same endpoints as orm-whatsapp.
import { apiRequest, apiRequestWithMeta, type PaginationMeta } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'

const post = <T>(path: string, body: unknown) => apiRequest<T>(path, { method: 'POST', headers: crmSessionAuthHeaders(), body: JSON.stringify(body) })

export interface TrashedContact {
  id: string
  name: string
  phone: string | null
  country_code: string | null
  email: string | null
  leads: number
  deleted_at: string
  deleted_by: string | null
  money: { payments: number; payments_total: number; deals: number; subscriptions: number } | null
}

export interface TrashPage {
  items: TrashedContact[]
  total: number
  contactLimit: number | null
  contactsUsed: number | null
}

export async function fetchTrash(params: { search?: string; page: number; perPage: number }): Promise<TrashPage> {
  const query = new URLSearchParams({ page: String(params.page), per_page: String(params.perPage) })
  if (params.search) query.set('search', params.search)
  const res = await apiRequestWithMeta<TrashedContact[]>(`/crm/contact-trash/list?${query}`, { headers: crmSessionAuthHeaders() })
  const meta = res.meta as (PaginationMeta & { contact_limit?: number | null; contacts_used?: number | null }) | undefined
  return { items: res.data, total: meta?.total ?? 0, contactLimit: meta?.contact_limit ?? null, contactsUsed: meta?.contacts_used ?? null }
}

/** Moves contacts to Trash. Pass contact ids, or lead ids from a list. */
export const trashContacts = (input: { contactIds?: string[]; leadIds?: string[] }) =>
  post<{ trashed: number }>('/crm/contact-trash/trash', { contact_ids: input.contactIds, lead_ids: input.leadIds })

export const restoreContacts = (contactIds: string[]) =>
  post<{ restored: number; skipped: { id: string; name: string; reason: string }[] }>('/crm/contact-trash/restore', { contact_ids: contactIds })

export const purgeContacts = (input: { contactIds?: string[]; all?: boolean }) =>
  post<{ deleted: number; failed: { id: string; name: string }[] }>('/crm/contact-trash/purge', { contact_ids: input.contactIds, all: input.all })

export interface DeletionLogRow {
  id: string
  contact_name: string
  contact_phone: string | null
  action: 'trashed' | 'restored' | 'deleted_forever'
  by: string | null
  details: Record<string, number> | null
  created_at: string
}

export async function fetchDeletionLog(params: { page: number; perPage: number }): Promise<{ items: DeletionLogRow[]; total: number }> {
  const query = new URLSearchParams({ page: String(params.page), per_page: String(params.perPage) })
  const res = await apiRequestWithMeta<DeletionLogRow[]>(`/crm/contact-trash/log?${query}`, { headers: crmSessionAuthHeaders() })
  return { items: res.data, total: res.meta?.total ?? 0 }
}

export interface TrashedMoney {
  contact_name: string
  payments: { id: string; amount: number; currency: string; kind: string; mop: string | null; payment_date: string | null; deal_name: string | null }[]
  deals: { id: string; deal_name: string | null; amount: number; status: string; created_at: string }[]
  subscriptions: { id: string; product_name: string | null; amount: number | null; start_date: string; end_date: string; status: string }[]
}

export const fetchTrashedMoney = (contactId: string) =>
  apiRequest<TrashedMoney>(`/crm/contact-trash/money/${encodeURIComponent(contactId)}`, { headers: crmSessionAuthHeaders() })
