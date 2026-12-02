import type { ApiKeyPurpose } from '@/api/apiKeysApi'

export const PURPOSES: { value: ApiKeyPurpose; label: string; badge: string; tone: 'accent' | 'info' | 'success'; text: string; nameExample: string }[] = [
  { value: 'leads', label: 'Leads: push leads into the CRM', badge: 'Leads', tone: 'accent', text: 'Another system sends leads in.', nameExample: 'Website form' },
  { value: 'tickets', label: 'Tickets: create, list and view tickets', badge: 'Tickets', tone: 'info', text: 'Another system creates and reads tickets.', nameExample: 'Customer portal' },
  { value: 'workflows', label: 'Workflows and events: start workflows', badge: 'Workflows', tone: 'success', text: 'Another system reports events and starts workflows.', nameExample: 'Payment system' },
  { value: 'bots', label: 'WhatsApp bots: start a bot for a contact', badge: 'WhatsApp bots', tone: 'success', text: 'Another system starts a bot automation for a contact.', nameExample: 'Shop checkout' },
]

export const purposeOf = (value: ApiKeyPurpose) => PURPOSES.find((p) => p.value === value)!

/** In plain words, what a lead sent with this key does. Same rules as the server. */
export function describeRouting(pipeline: boolean, staff: boolean): string {
  if (pipeline && staff) return 'Leads go into the pipeline and are assigned to the chosen staff member.'
  if (pipeline) return "Leads go into the pipeline and are shared out by the pipeline's rule."
  if (staff) return 'Leads are assigned to the chosen staff member, with no pipeline.'
  return 'Leads stay unassigned. Everyone sees them, and the first person to call one becomes its owner.'
}

/** Same rule as the server: "example.com" and "https://example.com/page" both become "https://example.com". */
export function normalizeOrigin(input: string): string | null | undefined {
  const raw = input.trim()
  if (!raw) return null
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`)
    return ['http:', 'https:'].includes(url.protocol) && url.hostname ? url.origin : undefined
  } catch {
    return undefined
  }
}

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'https://your-crm-backend').replace(/\/$/, '')

/** What the other software sends, with a ready request to copy. The key itself is never put in. */
export function usageExample(purpose: ApiKeyPurpose): { text: string; payload: string; curl: string } {
  const key = 'wcrm_live_…'
  const call = (path: string, body: object) =>
    [`curl -X POST ${API_BASE}${path} \\`, `  -H "X-API-Key: ${key}" \\`, `  -H "Content-Type: application/json" \\`, `  -d '${JSON.stringify(body)}'`].join('\n')
  if (purpose === 'tickets') {
    const body = { subject: 'Cannot send messages', description: 'The send button does nothing', ticket_type: 'issue', category_id: '3', requester_type: 'business', requester_id: 'biz-1042', external_id: 'CRM-8841' }
    return {
      text: 'Call /public/v1/tickets/meta first for the category and product ids. Priority and assignee are set by your team, never by the sender. Reusing external_id on a retry returns the same ticket.',
      payload: JSON.stringify(body, null, 2),
      curl: [`curl ${API_BASE}/public/v1/tickets/meta \\`, `  -H "X-API-Key: ${key}"`, '', call('/public/v1/tickets', body)].join('\n'),
    }
  }
  if (purpose === 'workflows') {
    const body = { phone: '9876543210', name: 'Ravi Kumar', external_id: 'payment-8841', data: { plan: 'Pro' } }
    return {
      text: 'Call GET /public/v1/workflows to see the workflows that are switched on, then POST to /public/v1/workflows/<id>/trigger. An unknown number becomes a new lead. The workflow keeps its own conditions, so a contact who already went through it is skipped. Reusing external_id on a retry returns the same run.',
      payload: JSON.stringify(body, null, 2),
      curl: [`curl ${API_BASE}/public/v1/workflows \\`, `  -H "X-API-Key: ${key}"`, '', call('/public/v1/workflows/<workflow id>/trigger', body)].join('\n'),
    }
  }
  if (purpose === 'bots') {
    const body = { phone: '9876543210', name: 'Ravi Kumar', external_id: 'order-1042' }
    return {
      text: 'Call GET /public/v1/bots to see the bot automations, then POST to /public/v1/bots/<id>/trigger. It runs that automation for the contact as if they had typed its keyword. An unknown number becomes a new lead. Start with a template message: a normal message only reaches someone who wrote to you in the last 24 hours.',
      payload: JSON.stringify(body, null, 2),
      curl: [`curl ${API_BASE}/public/v1/bots \\`, `  -H "X-API-Key: ${key}"`, '', call('/public/v1/bots/<automation id>/trigger', body)].join('\n'),
    }
  }
  const body = { name: 'Ravi Kumar', phone: '9876543210', email: 'ravi@example.com', external_id: 'order-1042' }
  return {
    text: 'It never sends pipeline, status or staff ids: they come from this key. Reusing external_id on a retry returns the same lead instead of making a duplicate.',
    payload: JSON.stringify(body, null, 2),
    curl: call('/public/v1/leads', body),
  }
}
