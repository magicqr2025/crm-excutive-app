import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { deletePurpose, fetchPurposes, updatePurpose, VOICE_PURPOSES_KEY, type Purpose } from '@/api/voiceSettingsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { Section, ToggleRow } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { ruleSummary, switchBody } from './voiceUi'

/** Call purposes: which Sarvam agent places a call, and how it is filled in. */
export function PurposesSection() {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const purposes = useQuery({ queryKey: VOICE_PURPOSES_KEY, queryFn: fetchPurposes })
  const [switchingOff, setSwitchingOff] = useState<Purpose | null>(null)
  const [deleting, setDeleting] = useState<Purpose | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = () => queryClient.invalidateQueries({ queryKey: VOICE_PURPOSES_KEY })

  async function setActive(p: Purpose, active: boolean) {
    setBusy(true)
    try {
      // The whole purpose is sent, so the server can't fill in defaults that erase its rules.
      await updatePurpose(p.id, switchBody(p, active))
      await refresh()
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      void refresh()
    } finally {
      setBusy(false)
      setSwitchingOff(null)
    }
  }

  async function remove(p: Purpose) {
    setBusy(true)
    try {
      const r = await deletePurpose(p.id)
      await refresh()
      toast.show({ title: r.deactivated ? `${p.name} was switched off, because it has call history` : `${p.name} deleted`, tone: 'success' })
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      void refresh()
    } finally {
      setBusy(false)
      setDeleting(null)
    }
  }

  const list = purposes.data ?? []
  return (
    <Section title="Call purposes" hint="Each purpose links an agent you built in Sarvam to a job, like a payment reminder, and says how its variables are filled.">
      <Button size="sm" onClick={() => navigate('/admin/voice/purposes/new')} className="self-start">
        <Plus size={14} /> New purpose
      </Button>
      {purposes.isLoading ? (
        <PageLoader />
      ) : purposes.isError && !purposes.data ? (
        <div className="space-y-3 py-4 text-center">
          <p role="alert" className="text-[13px] text-[var(--error)]">
            {errorText(purposes.error)}
          </p>
          <Button variant="secondary" size="sm" onClick={() => void purposes.refetch()}>
            Try again
          </Button>
        </div>
      ) : list.length === 0 ? (
        <p className="text-[13px] text-[var(--text-muted)]">No call purposes yet. Create your agent in Sarvam first, then link it here.</p>
      ) : (
        <ul className="space-y-2.5">
          {list.map((p) => (
            <li key={p.id} className="rounded-xl ring-1 ring-[var(--border)]">
              <div className="flex items-start justify-between gap-2 px-3 pt-2.5">
                <p className="min-w-0 break-words text-[14px] font-semibold text-[var(--text-h)]">{p.name}</p>
                {!p.is_active && <Badge tone="neutral">Off</Badge>}
              </div>
              <p className="break-words px-3 text-[12px] text-[var(--text-muted)]">
                {p.description || `Agent ${p.app_id}, version ${p.app_version}`} · {Object.keys(p.variable_map).length} variable{Object.keys(p.variable_map).length === 1 ? '' : 's'}
                {p.language ? ` · ${p.language}` : ''}
              </p>
              <p className="px-3 text-[12px] text-[var(--text-muted)]">{ruleSummary(p)}</p>
              <ToggleRow title="Available for calls" text={p.is_active ? 'On.' : 'Off. It can’t be chosen for a call.'} checked={p.is_active} disabled={busy} onChange={(on) => (on ? void setActive(p, true) : setSwitchingOff(p))} />
              <div className="flex gap-2 px-3 pb-2.5">
                <Button size="sm" variant="secondary" onClick={() => navigate(`/admin/voice/purposes/${p.id}/edit`)}>
                  <Pencil size={13} /> Edit
                </Button>
                <Button size="sm" variant="secondary" aria-label={`Delete ${p.name}`} onClick={() => setDeleting(p)} disabled={busy}>
                  <Trash2 size={14} />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[12px] text-[var(--text-muted)]">The rules that run after each call (labels, status, follow-ups, meetings and WhatsApp messages) are kept as they are. They are edited in the admin web app.</p>

      {switchingOff && (
        <ConfirmDialog title={`Switch off “${switchingOff.name}”?`} confirmLabel="Switch off" busy={busy} onConfirm={() => void setActive(switchingOff, false)} onClose={() => setSwitchingOff(null)}>
          <p>It can no longer be chosen for a call. Campaigns that use it are affected. You can switch it on again at any time.</p>
        </ConfirmDialog>
      )}
      {deleting && (
        <ConfirmDialog title={`Delete “${deleting.name}”?`} confirmLabel="Delete" busy={busy} onConfirm={() => void remove(deleting)} onClose={() => setDeleting(null)}>
          <p>It is deleted for good, with its variables and after-call rules. A purpose that already has calls or campaigns is only switched off instead, so its history stays.</p>
        </ConfirmDialog>
      )}
    </Section>
  )
}
