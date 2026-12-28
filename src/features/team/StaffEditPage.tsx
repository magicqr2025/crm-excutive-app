import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Check, KeyRound, ShieldCheck, ToggleRight, User } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ApiError } from '@/lib/apiClient'
import { useAuthStore } from '@/store/useAuthStore'
import type { TeamMember, TeamRole } from '@/api/teamApi'
import { ReassignLeadsDialog } from './ReassignLeadsDialog'
import { StaffPipelines } from './StaffPipelines'
import { AccessChoice, PasswordInput, Section, TeamHeader, ToggleRow } from './teamParts'
import { useRoles, useSetStaffAvailability, useTeam, useUpdateStaff } from './teamQueries'
import { EMAIL_PATTERN, MIN_PASSWORD, errorText, staffName } from './teamUtils'

export function StaffEditPage() {
  const { staffId = '' } = useParams<{ staffId: string }>()
  const team = useTeam()
  const roles = useRoles()
  const member = team.data?.find((m) => m.user_id === staffId)
  const userId = useAuthStore((s) => s.user?.id)
  // Only the owner may change the owner's account.
  const ownerLocked = !!member?.is_owner && member.user_id !== userId && team.data?.find((m) => m.user_id === userId)?.is_owner !== true

  return (
    <div className="flex h-full flex-col bg-[var(--bg)]">
      <TeamHeader title="Edit staff" backTo="/admin/staff" />
      {team.isLoading || roles.isLoading ? (
        <PageLoader label="Loading staff…" />
      ) : ownerLocked ? (
        <p className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">This is the business owner. Only the owner can change the owner’s account.</p>
      ) : member && roles.data ? (
        // Keyed so the form starts from this person's saved values.
        <EditForm key={member.user_id} member={member} team={team.data ?? []} roles={roles.data} colleagues={(team.data ?? []).filter((m) => m.status === '1' && m.user_id !== member.user_id)} />
      ) : (
        <p className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">
          {team.isError || roles.isError ? errorText(team.error ?? roles.error) : 'Staff member not found.'}
        </p>
      )}
    </div>
  )
}

function EditForm({ member, team, roles, colleagues }: { member: TeamMember; team: TeamMember[]; roles: TeamRole[]; colleagues: TeamMember[] }) {
  const navigate = useNavigate()
  const toast = useToast()
  const userId = useAuthStore((s) => s.user?.id)
  const update = useUpdateStaff()
  const availability = useSetStaffAvailability()
  const isSelf = member.user_id === userId
  const isOwner = member.is_owner === true
  const viewerIsOwner = team.find((m) => m.user_id === userId)?.is_owner === true
  // Mirrors the server: only the owner may touch another admin's password, email, account status or admin access.
  const protectedAdmin = member.is_admin === true && !isSelf && !viewerIsOwner
  const canSetPassword = isSelf || (!isOwner && (!member.is_admin || viewerIsOwner))

  // What the form started from. Kept as it was, so a background refresh of the list doesn't mark fields as changed.
  const [saved] = useState(() => ({
    name: [member.first_name, member.last_name].filter(Boolean).join(' '),
    email: member.user_email ?? '',
    phone: member.user_phone ?? '',
    roleId: roles.find((r) => r.role === member.user_role_type_name)?.id ?? '',
    isAdmin: member.is_admin === true,
    active: member.status === '1',
    leads: member.receives_leads !== false,
  }))
  const [fullName, setFullName] = useState(saved.name)
  const [email, setEmail] = useState(saved.email)
  const [phone, setPhone] = useState(saved.phone)
  const [roleId, setRoleId] = useState(saved.roleId)
  const [isAdmin, setIsAdmin] = useState(saved.isAdmin)
  const [active, setActive] = useState(saved.active)
  const [receivesLeads, setReceivesLeads] = useState(saved.leads)
  const [changingPassword, setChangingPassword] = useState(false)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  // True only once the admin types or pastes: an autofilled password is never sent.
  const [passwordTyped, setPasswordTyped] = useState(false)
  const [saving, setSaving] = useState(false)
  const [leadsMessage, setLeadsMessage] = useState<string | null>(null)

  const newPassword = changingPassword && passwordTyped ? password.trim() : ''
  const passwordError = newPassword && newPassword.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.` : undefined
  const nameError = fullName.trim() ? undefined : 'Enter their name.'
  const emailError = EMAIL_PATTERN.test(email.trim()) ? undefined : 'Enter a valid email address.'

  const changed = {
    name: fullName.trim() !== saved.name,
    email: email.trim() !== saved.email,
    phone: phone.trim() !== saved.phone,
    role: roleId !== saved.roleId,
    admin: isAdmin !== saved.isAdmin,
    active: active !== saved.active,
    leads: receivesLeads !== saved.leads,
    password: newPassword.length > 0,
  }
  const changeCount = Object.values(changed).filter(Boolean).length
  const valid = !passwordError && !(changed.name && nameError) && !(changed.email && emailError)
  const done = () => navigate('/admin/staff')
  // Why no pipeline can send them a lead right now, judged on what is saved.
  const pipelinesBlocked = !saved.active
    ? 'This account is inactive, so no pipeline sends new leads.'
    : !saved.leads
      ? receivesLeads
        ? 'Tap Save changes first, then choose pipelines.'
        : 'Turn on “Gets new leads” to choose pipelines.'
      : member.on_leave
        ? 'On leave, so no pipeline sends new leads.'
        : null

  // Saved in order: profile, then "Gets new leads" (its own endpoint), then the account status last:
  // deactivating someone with open leads is refused until the leads are moved, and that mustn't lose the rest.
  async function save(e: FormEvent) {
    e.preventDefault()
    if (!valid || saving || changeCount === 0) return
    setSaving(true)
    try {
      // Only what changed is sent.
      const patch = {
        ...(changed.name ? { full_name: fullName.trim() } : {}),
        ...(changed.email ? { email: email.trim() } : {}),
        ...(changed.phone ? { phone: phone.trim() } : {}),
        ...(changed.role && roleId ? { role_id: roleId } : {}),
        ...(changed.admin ? { is_admin: isAdmin } : {}),
        ...(changed.password ? { password: newPassword } : {}),
      }
      if (Object.keys(patch).length > 0) await update.mutateAsync({ userId: member.user_id, patch })
      if (changed.leads) await availability.mutateAsync({ userId: member.user_id, patch: { receives_leads: receivesLeads } })
      if (changed.active) {
        try {
          await update.mutateAsync({ userId: member.user_id, patch: { status: active } })
        } catch (err) {
          // Open leads: ask where they should go. Everything else is already saved.
          if (!active && err instanceof ApiError && err.status === 400) {
            setLeadsMessage(err.message)
            return
          }
          throw err
        }
      }
      toast.show({ title: 'Changes saved', tone: 'success' })
      done()
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <form onSubmit={(e) => void save(e)} noValidate autoComplete="off" className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-3xl space-y-3 px-3 py-3 sm:px-4 [&_input:not([type=checkbox])]:rounded-2xl">
            {/* Who is being edited, as saved. */}
            <div className="flex items-center gap-3 rounded-3xl bg-[var(--surface)] p-4 shadow-sm ring-1 ring-[var(--border)]">
              <Avatar name={staffName(member)} size={52} />
              <div className="min-w-0 flex-1">
                <p className="break-words text-[17px] font-bold leading-snug text-[var(--text-h)]">{staffName(member)}</p>
                <p className="truncate text-[12.5px] text-[var(--text-muted)]">{saved.email}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <Badge tone={saved.active ? 'success' : 'error'}>{saved.active ? 'Active' : 'Inactive'}</Badge>
                  <Badge tone="neutral">{isOwner ? 'Owner' : member.user_role_type_name || (saved.isAdmin ? 'Admin' : 'No role')}</Badge>
                  {!isOwner && saved.isAdmin && member.user_role_type_name && <Badge tone="neutral">Admin access</Badge>}
                </div>
              </div>
            </div>

            <Section title="Profile" hint="Their details and sign-in." icon={<User size={18} />}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name *" error={changed.name ? nameError : undefined}>
                  <Input value={fullName} onChange={(e) => setFullName(e.target.value)} className="h-11" />
                </Field>
                <Field label="Phone">
                  <Input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-11" />
                </Field>
              </div>
              <Field
                label="Email *"
                hint={protectedAdmin ? 'Only the business owner can change another admin’s email.' : 'Also their sign-in email.'}
                error={changed.email ? emailError : undefined}
              >
                <Input type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} disabled={protectedAdmin} className="h-11" />
              </Field>
              {!canSetPassword ? (
                <p className="rounded-lg bg-[var(--surface-hover)] px-3 py-2.5 text-[12.5px] text-[var(--text-muted)]">{isOwner ? 'The owner’s password can’t be changed here.' : 'Only the business owner can change another admin’s password.'}</p>
              ) : changingPassword ? (
                <Field label="New password" hint={`At least ${MIN_PASSWORD} characters. Share it with them yourself.`} error={passwordError}>
                  <div className="flex gap-2">
                    <PasswordInput
                      show={showPassword}
                      onShowChange={setShowPassword}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyDown={() => setPasswordTyped(true)}
                      onPaste={() => setPasswordTyped(true)}
                      onDrop={() => setPasswordTyped(true)}
                      onBeforeInput={() => setPasswordTyped(true)}
                      placeholder="Type a new password"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-11 shrink-0"
                      onClick={() => {
                        setChangingPassword(false)
                        setPassword('')
                        setPasswordTyped(false)
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </Field>
              ) : (
                <Button type="button" variant="outline" className="h-11 w-full justify-center gap-1.5 rounded-full" onClick={() => setChangingPassword(true)}>
                  <KeyRound size={14} /> Set new password
                </Button>
              )}
            </Section>

            <Section title="Access" hint="What this person can see and do." icon={<ShieldCheck size={18} />}>
              {isOwner ? (
                <p className="rounded-lg bg-[var(--surface-hover)] px-3 py-2.5 text-[12.5px] text-[var(--text-muted)]">Business owner: always has full access.</p>
              ) : (
                <>
                  <AccessChoice isAdmin={isAdmin} onChange={setIsAdmin} disabled={saved.isAdmin && !viewerIsOwner} />
                  {saved.isAdmin && !viewerIsOwner && (
                    <p className="text-[12px] text-[var(--text-muted)]">
                      {isSelf ? 'You can’t remove your own admin access.' : 'Only the business owner can remove another admin’s access.'}
                    </p>
                  )}
                </>
              )}
              {/* The owner has no job role. Everyone else does, admin access or not. */}
              {!isOwner && (
                <div>
                  <ChoiceField
                    label="Role"
                    value={roleId}
                    options={[...(!saved.roleId ? [{ value: '', label: 'No role' }] : []), ...roles.map((r) => ({ value: r.id, label: r.role }))]}
                    onChange={setRoleId}
                  />
                  {isAdmin && <p className="mt-1.5 text-[12px] text-[var(--text-muted)]">Their job stays this role. Admin access gives them full access on top.</p>}
                </div>
              )}
            </Section>

            <Section title="Account" hint="Sign-in and new leads." icon={<ToggleRight size={18} />}>
              <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                <ToggleRow
                  title="Active account"
                  text={
                    protectedAdmin
                      ? 'Only the business owner can activate or deactivate another admin.'
                      : isOwner || isSelf
                      ? isOwner
                        ? 'The owner’s account stays active.'
                        : 'You can’t deactivate your own account.'
                      : active
                        ? 'Can sign in and get leads.'
                        : 'Can’t sign in or get leads. Open leads must be moved first.'
                  }
                  checked={active}
                  onChange={setActive}
                  // Switching an account back on stays possible; only switching off is locked.
                  disabled={protectedAdmin || ((isOwner || isSelf) && saved.active)}
                />
                <ToggleRow title="Gets new leads" text="Off = no new leads in any pipeline. The person isn’t told." checked={receivesLeads} onChange={setReceivesLeads} />
              </div>
              <StaffPipelines staffId={member.user_id} blocked={pipelinesBlocked} />
            </Section>
          </div>
        </div>

        <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
          <div className="mx-auto w-full max-w-3xl">
            <p className={`mb-1.5 text-center text-[12px] font-medium ${changeCount ? 'text-[var(--accent-strong)]' : 'text-[var(--text-muted)]'}`}>
              {changeCount === 0 ? 'No changes yet' : `${changeCount} unsaved change${changeCount === 1 ? '' : 's'}`}
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" className="h-12 flex-1 justify-center rounded-full" onClick={done} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" className="h-12 flex-[2] justify-center gap-1.5 rounded-full" disabled={!valid || saving || changeCount === 0}>
                <Check size={17} aria-hidden />
                {saving ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </div>
        </div>
      </form>

      {leadsMessage !== null && (
        // Either way the other changes are saved, so both lead back to the list.
        <ReassignLeadsDialog member={member} colleagues={colleagues} message={leadsMessage} onCancel={done} onDone={done} />
      )}
    </>
  )
}
