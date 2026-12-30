import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { cn } from '@/lib/utils'
import type { PermissionAction, RolePermission, TeamRole } from '@/api/teamApi'
import { ACTIONS, KEY_OF, PRESETS, applyGrant, offered, setAction, signature } from './rolePresets'
import { TeamHeader, ToggleRow } from './teamParts'
import { useRolePermissions, useRoles, useSaveRolePermissions } from './teamQueries'
import { errorText } from './teamUtils'

export function RolePermissionsPage() {
  const { roleId = '' } = useParams<{ roleId: string }>()
  const roles = useRoles()
  const permissions = useRolePermissions(roleId)
  const role = roles.data?.find((r) => r.id === roleId)
  const failed = roles.error ?? permissions.error

  return (
    <div className="flex h-full flex-col bg-[var(--bg)]">
      <TeamHeader title="Role permissions" backTo="/admin/roles" />
      {roles.isLoading || permissions.isLoading ? (
        <PageLoader label="Loading permissions…" />
      ) : role && permissions.data ? (
        <Editor key={role.id} role={role} saved={permissions.data} />
      ) : (
        <div className="space-y-3 px-4 py-10 text-center">
          <p className="text-[13px] text-[var(--text-muted)]">{failed ? errorText(failed) : 'Role not found.'}</p>
          {failed && (
            <Button variant="secondary" size="sm" onClick={() => void Promise.all([roles.refetch(), permissions.refetch()])}>
              Try again
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

const card = 'rounded-3xl bg-[var(--surface)] shadow-sm ring-1 ring-[var(--border)]'

function Editor({ role, saved }: { role: TeamRole; saved: RolePermission[] }) {
  const toast = useToast()
  const save = useSaveRolePermissions(role.id)
  // null = not edited, so the page shows what is saved.
  const [edited, setEdited] = useState<RolePermission[] | null>(null)
  const [scopeEdited, setScopeEdited] = useState<boolean | null>(null)
  const rows = edited ?? saved
  const byName = role.sees_all_by_name === true
  const seesAll = byName || (scopeEdited ?? role.sees_all_data ?? false)
  const scopeDirty = scopeEdited !== null && scopeEdited !== (role.sees_all_data ?? false)
  const dirty = scopeDirty || (edited !== null && signature(edited) !== signature(saved))

  const groups = new Map<string, RolePermission[]>()
  for (const row of rows) groups.set(row.group ?? 'Features', [...(groups.get(row.group ?? 'Features') ?? []), row])

  const total = rows.reduce((n, r) => n + offered(r).length, 0)
  const on = rows.reduce((n, r) => n + offered(r).filter((a) => r[KEY_OF[a]]).length, 0)

  const [quickOpen, setQuickOpen] = useState(false)

  function change(update: (row: RolePermission) => RolePermission, features?: Set<string>) {
    setEdited(rows.map((row) => (!features || features.has(row.feature) ? update(row) : row)))
  }

  function toggle(row: RolePermission, action: PermissionAction) {
    change((r) => setAction(r, action, !r[KEY_OF[action]]), new Set([row.feature]))
  }

  function discard() {
    setEdited(null)
    setScopeEdited(null)
  }

  function submit() {
    save.mutate(
      { permissions: rows, ...(scopeDirty ? { seesAllData: scopeEdited as boolean } : {}) },
      {
        onSuccess: () => {
          discard()
          toast.show({ title: 'Permissions saved', description: 'People in this role get the change when they next open or reload the app.', tone: 'success' })
        },
        onError: (err) => toast.show({ title: errorText(err), tone: 'error' }),
      },
    )
  }

  function quick(update: (row: RolePermission) => RolePermission) {
    change(update)
    setQuickOpen(false)
  }

  return (
    <>
      {quickOpen && (
        <Dialog open variant="sheet" onClose={() => setQuickOpen(false)}>
          <Dialog.Header>
            <Dialog.Title>Quick setup</Dialog.Title>
            <Dialog.CloseButton onClose={() => setQuickOpen(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-2">
            <p className="text-[12.5px] text-[var(--text-muted)]">Sets many switches at once. Nothing changes for staff until you tap Save permissions.</p>
            {[
              ...PRESETS.map((preset) => ({ name: preset.name, hint: preset.hint, run: () => quick((r) => applyGrant(r, preset.grants(r.feature))) })),
            ].map((o) => (
              <button key={o.name} type="button" onClick={o.run} className="block w-full rounded-2xl px-3.5 py-2.5 text-left ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)]">
                <span className="block text-[14px] font-semibold text-[var(--text-h)]">{o.name}</span>
                <span className="block text-[12px] text-[var(--text-muted)]">{o.hint}</span>
              </button>
            ))}
          </Dialog.Body>
        </Dialog>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-3 pb-6 pt-3 sm:px-4">
          <div className="flex items-center gap-3 px-1">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-bg)] text-[var(--accent-strong)]">
              <ShieldCheck size={22} aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 className="break-words text-[18px] font-bold leading-snug text-[var(--text-h)]">{role.role}</h2>
              <p className="text-[12.5px] text-[var(--text-muted)]">What people in this role can see and do.</p>
            </div>
          </div>
          <div className={card}>
            <ToggleRow
              title="Can see everyone’s data"
              text={
                byName
                  ? 'This role is named “manager”, so it always sees everyone’s records.'
                  : 'Off: only records assigned to them. On: everyone’s records, to read only. Changing someone else’s record stays with admins.'
              }
              checked={seesAll}
              disabled={byName}
              onChange={setScopeEdited}
            />
          </div>

          <section className={cn(card, 'space-y-3 p-4')}>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-2xl bg-[var(--accent-bg)] py-2">
                <p className="text-[22px] font-bold tabular-nums leading-tight text-[var(--accent-strong)]">{on}</p>
                <p className="text-[12px] font-medium text-[var(--text-h)]">Allowed</p>
              </div>
              <div className="rounded-2xl bg-[var(--surface-hover)] py-2">
                <p className="text-[22px] font-bold tabular-nums leading-tight text-[var(--text-h)]">{total - on}</p>
                <p className="text-[12px] font-medium text-[var(--text-h)]">Not allowed</p>
              </div>
            </div>
            <button type="button" onClick={() => setQuickOpen(true)} className="w-full py-1 text-[13px] font-semibold text-[var(--accent-strong)]">
              Quick setup
            </button>
          </section>

          {[...groups.entries()].map(([group, groupRows]) => {
            const features = new Set(groupRows.map((r) => r.feature))
            const allOn = groupRows.every((r) => offered(r).every((a) => r[KEY_OF[a]]))
            return (
              <section key={group} className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2 px-1">
                  <h2 className="text-[15px] font-bold text-[var(--text-h)]">{group}</h2>
                  <button type="button" onClick={() => change((r) => applyGrant(r, allOn ? [] : 'all'), features)} className="h-9 shrink-0 px-1 text-[12.5px] font-semibold text-[var(--accent-strong)]">
                    {allOn ? 'Clear section' : 'Select section'}
                  </button>
                </div>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {groupRows.map((row) => (
                    <li key={row.feature} className={cn(card, 'px-4 py-3')}>
                      <p className="text-[14.5px] font-bold text-[var(--text-h)]">{row.label ?? row.feature}</p>
                      {row.description && <p className="mt-0.5 text-[12px] leading-snug text-[var(--text-muted)]">{row.description}</p>}
                      <div className="mt-2 divide-y divide-[var(--border)] border-t border-[var(--border)]">
                        {ACTIONS.filter((a) => offered(row).includes(a.action)).map((a) => {
                          const selected = row[a.key]
                          return (
                            <button
                              key={a.action}
                              type="button"
                              role="switch"
                              aria-checked={selected}
                              aria-label={`${row.label ?? row.feature}: ${a.label}`}
                              onClick={() => toggle(row, a.action)}
                              className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
                            >
                              <span className="text-[13.5px] font-medium text-[var(--text-h)]">{a.label}</span>
                              <span aria-hidden className={cn('flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors', selected ? 'bg-[var(--accent)]' : 'bg-[var(--border)]')}>
                                <span className={cn('h-5 w-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none', selected && 'translate-x-5')} />
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}

          <p className="text-[12px] text-[var(--text-muted)]">
            Admins always have everything. “Leads → Add” doesn’t stop executives adding leads assigned to themselves on pipelines they belong to.
          </p>
        </div>
      </div>

      <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
        <div className="mx-auto w-full max-w-3xl">
          <p className={`mb-1.5 text-center text-[12px] font-medium ${dirty ? 'text-[var(--warning)]' : 'text-[var(--text-muted)]'}`} aria-live="polite">
            {dirty ? 'Unsaved changes' : 'No changes yet'}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" className="h-12 flex-1 justify-center rounded-full" onClick={discard} disabled={!dirty || save.isPending}>
              Discard
            </Button>
            <Button className="h-12 flex-[2] justify-center rounded-full" onClick={submit} disabled={!dirty || save.isPending}>
              {save.isPending ? 'Saving…' : 'Save permissions'}
            </Button>
          </div>
        </div>
      </div>
    </>
  )
}
