export const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:4000'

export class ApiError extends Error {
  status: number
  errors: unknown[]

  constructor(message: string, status: number, errors: unknown[] = []) {
    super(message)
    this.status = status
    this.errors = errors
  }
}

export interface PaginationMeta {
  page: number
  per_page: number
  total: number
  total_pages: number
  /** Per-tab totals, only on endpoints that ask for them (the meetings list with a view). */
  counts?: Record<string, number>
}

interface Envelope<T> {
  success: boolean
  data?: T
  message?: string
  errors?: unknown[]
  meta?: PaginationMeta
}

async function requestEnvelope<T>(path: string, options: RequestInit = {}): Promise<Envelope<T>> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  const body = (await res.json().catch(() => null)) as Envelope<T> | null

  if (!res.ok || !body?.success) {
    throw new ApiError(body?.message ?? `Request failed (${res.status})`, res.status, body?.errors ?? [])
  }

  return body
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const body = await requestEnvelope<T>(path, options)
  return body.data as T
}

// For endpoints that stream raw bytes instead of the { success, data } envelope
// (e.g. a chat attachment through /inbox/messages/:id/media).
export async function apiRequestBlob(path: string, options: RequestInit = {}): Promise<Blob> {
  const res = await fetch(`${BASE_URL}${path}`, { ...options, credentials: 'include' })
  if (!res.ok) throw new ApiError(`Request failed (${res.status})`, res.status)
  return res.blob()
}

// Like apiRequest, but preserves `meta` (pagination) and any other sibling
// top-level fields the backend sent alongside `data` (e.g. Deals' `summary`),
// instead of discarding everything but `data`.
export async function apiRequestWithMeta<T, Extra extends Record<string, unknown> = Record<string, never>>(
  path: string,
  options: RequestInit = {},
): Promise<{ data: T; meta?: PaginationMeta } & Extra> {
  const body = await requestEnvelope<T>(path, options)
  return { ...(body as unknown as Extra), data: body.data as T, meta: body.meta }
}

// For multipart/form-data uploads — skips the default JSON Content-Type so the
// browser can set its own multipart boundary.
export async function apiRequestForm<T>(path: string, form: FormData, headers: HeadersInit = {}): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, { method: 'POST', credentials: 'omit', headers, body: form })
  const body = (await res.json().catch(() => null)) as Envelope<T> | null
  if (!res.ok || !body?.success) {
    throw new ApiError(body?.message ?? `Request failed (${res.status})`, res.status, body?.errors ?? [])
  }
  return body.data as T
}
