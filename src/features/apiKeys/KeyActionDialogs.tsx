import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { API_KEYS_KEY, fetchApiKeys, regenerateApiKey, revokeApiKey, type ApiKey } from '@/api/apiKeysApi'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { ApiError } from '@/lib/apiClient'
import { formatDateTime } from '@/lib/dateFormat'

const RECENT_MS = 7 * 24 * 60 * 60 * 1000

/** Read again right now, so the dialog never acts on an old list. */
function useFreshKey(id: string) {
  const query = useQuery({
    queryKey: ['api-key-fresh', id],
    queryFn: fetchApiKeys,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
    retry: false,
  })
  const ready = query.isFetchedAfterMount && !query.isError && query.data !== undefined
  return { query, ready, key: ready ? (query.data!.find((k) => k.id === id) ?? null) : null }
}

function WhoUsesIt({ apiKey }: { apiKey: ApiKey }) {
  const [now] = useState(() => Date.now())
  const last = apiKey.last_used_at ? Date.parse(apiKey.last_used_at) : null
  const recent = last !== null && now - last < RECENT_MS
  return (
    <p className={`rounded-lg px-3 py-2 text-[12.5px] ${recent ? 'bg-[var(--warning-bg)] font-medium text-[var(--text-h)]' : 'bg-[var(--surface-hover)]'}`}>
      {last === null
        ? 'This key has never been used.'
        : recent
          ? `Last used ${formatDateTime(apiKey.last_used_at)}. The other software is probably using it right now.`
          : `Last used ${formatDateTime(apiKey.last_used_at)}.`}
    </p>
  )
}

function TypeName({ name, typed, onTyped }: { name: string; typed: string; onTyped: (value: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12.5px] font-medium text-[var(--text-h)]">Type the key's name to confirm: {name}</span>
      <Input value={typed} onChange={(e) => onTyped(e.target.value)} autoComplete="off" className="h-11" />
    </label>
  )
}

const named = (typed: string, name: string) => typed.trim().toLowerCase() === name.trim().toLowerCase()

/** Replaces the key's secret. The current one stops working at once. */
export function RegenerateKeyDialog({ target, onClose, onIssued }: { target: ApiKey; onClose: () => void; onIssued: (secret: string) => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const fresh = useFreshKey(target.id)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const current = fresh.key
  const blocked = fresh.ready && (!current || !current.is_active) ? 'This key no longer exists or has been revoked.' : null

  async function run() {
    if (!current || blocked) return
    if (!named(typed, current.name)) return toast.show({ title: `Type ${current.name} to confirm`, tone: 'error' })
    setBusy(true)
    try {
      const issued = await regenerateApiKey(current.id)
      void queryClient.invalidateQueries({ queryKey: API_KEYS_KEY })
      onIssued(issued.key)
    } catch (err) {
      const refused = err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 408
      if (!refused) {
        // No clear answer: the key may have been replaced without the new secret reaching this screen.
        const now = await fetchApiKeys().catch(() => null)
        void queryClient.invalidateQueries({ queryKey: API_KEYS_KEY })
        if (now?.find((k) => k.id === current.id)?.key_prefix !== current.key_prefix) {
          toast.show({ title: "The key was replaced, but the new one didn't reach you. Regenerate it again to get a key you can copy.", tone: 'error' })
          return onClose()
        }
      }
      toast.show({ title: errorText(err), tone: 'error' })
      setBusy(false)
    }
  }

  return (
    <ConfirmDialog title={`Regenerate “${target.name}”?`} confirmLabel="Regenerate key" busy={busy} onConfirm={() => void run()} onClose={onClose}>
      {!fresh.ready ? (
        fresh.query.isError ? (
          <p role="alert" className="text-[var(--error)]">
            Couldn't check the key, so nothing was changed: {errorText(fresh.query.error)}
          </p>
        ) : (
          <PageLoader />
        )
      ) : blocked ? (
        <p role="alert" className="text-[var(--error)]">
          {blocked}
        </p>
      ) : (
        <div className="space-y-3">
          <p>
            A new key is made with the same settings. <span className="font-semibold">The current key stops working at once</span>, so the other software gets errors until you put the new key in.
          </p>
          <WhoUsesIt apiKey={current!} />
          <TypeName name={current!.name} typed={typed} onTyped={setTyped} />
        </div>
      )}
    </ConfirmDialog>
  )
}

/** Switches the key off for good. */
export function RevokeKeyDialog({ target, onClose }: { target: ApiKey; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const fresh = useFreshKey(target.id)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const current = fresh.key
  const blocked = fresh.ready && (!current || !current.is_active) ? 'This key no longer exists or has already been revoked.' : null

  async function run() {
    if (!current || blocked) return
    if (!named(typed, current.name)) return toast.show({ title: `Type ${current.name} to confirm`, tone: 'error' })
    setBusy(true)
    try {
      await revokeApiKey(current.id)
      toast.show({ title: 'API key revoked', tone: 'success' })
      void queryClient.invalidateQueries({ queryKey: API_KEYS_KEY })
      onClose()
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      void queryClient.invalidateQueries({ queryKey: API_KEYS_KEY })
      setBusy(false)
    }
  }

  return (
    <ConfirmDialog title={`Revoke “${target.name}”?`} confirmLabel="Revoke key" busy={busy} onConfirm={() => void run()} onClose={onClose}>
      {!fresh.ready ? (
        fresh.query.isError ? (
          <p role="alert" className="text-[var(--error)]">
            Couldn't check the key, so nothing was changed: {errorText(fresh.query.error)}
          </p>
        ) : (
          <PageLoader />
        )
      ) : blocked ? (
        <p role="alert" className="text-[var(--error)]">
          {blocked}
        </p>
      ) : (
        <div className="space-y-3">
          <p>
            <span className="font-semibold">This can't be undone.</span> The other software gets an error from now on. What it already sent stays in the CRM. To connect it again you need a new key.
          </p>
          <WhoUsesIt apiKey={current!} />
          <TypeName name={current!.name} typed={typed} onTyped={setTyped} />
        </div>
      )}
    </ConfirmDialog>
  )
}
