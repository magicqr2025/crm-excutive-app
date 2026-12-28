import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, Copy, RefreshCw, ShieldCheck, User, UserPlus } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { Field, Input } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { AccessChoice, PasswordInput, Section, TeamHeader } from './teamParts'
import { useCreateStaff, useRoles } from './teamQueries'
import { EMAIL_PATTERN, MIN_PASSWORD, errorText, generatePassword } from './teamUtils'

interface Created {
  id: string
  name: string
  email: string
  password: string
}

export function StaffAddPage() {
  const [created, setCreated] = useState<Created | null>(null)
  return (
    <div className="flex h-full flex-col bg-[var(--bg)]">
      <TeamHeader title="Add staff" backTo="/admin/staff" />
      {created ? <CreatedPanel created={created} onAddAnother={() => setCreated(null)} /> : <AddForm onCreated={setCreated} />}
    </div>
  )
}

function AddForm({ onCreated }: { onCreated: (created: Created) => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const { data: roles = [], isLoading: loadingRoles } = useRoles()
  const create = useCreateStaff()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [pickedRoleId, setPickedRoleId] = useState('')
  const [isAdmin, setIsAdmin] = useState(false)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  // True only once the admin types, pastes or generates one: a browser may autofill the admin's own password here.
  const [passwordTyped, setPasswordTyped] = useState(false)
  const [triedSave, setTriedSave] = useState(false)

  const roleId = pickedRoleId || roles[0]?.id || ''
  const entered = passwordTyped ? password.trim() : ''
  const errors = {
    name: fullName.trim() ? undefined : 'Enter their name.',
    email: !email.trim() ? 'Enter the email they will sign in with.' : EMAIL_PATTERN.test(email.trim()) ? undefined : 'This doesn’t look like an email address.',
    role: roleId || loadingRoles ? undefined : 'Create a role first (Admin → Roles & Permissions).',
    password:
      password && !passwordTyped
        ? 'Your browser filled this in. Type or generate a password for them instead.'
        : !entered
          ? 'Set a password, or generate one.'
          : entered.length < MIN_PASSWORD
            ? `Use at least ${MIN_PASSWORD} characters.`
            : undefined,
  }
  const shown = (key: keyof typeof errors) => (triedSave ? errors[key] : undefined)
  const valid = !!roleId && !Object.values(errors).some(Boolean)

  function submit(e: FormEvent) {
    e.preventDefault()
    setTriedSave(true)
    if (!valid || create.isPending) return
    const name = fullName.trim()
    create.mutate(
      { full_name: name, email: email.trim(), phone: phone.trim(), password: entered, role_id: roleId, is_admin: isAdmin },
      {
        onSuccess: (member) => {
          toast.show({ title: `${name} added`, tone: 'success' })
          onCreated({ id: member.user_id, name, email: email.trim(), password: entered })
        },
        onError: (err) => toast.show({ title: errorText(err), tone: 'error' }),
      },
    )
  }

  return (
    <form onSubmit={submit} noValidate autoComplete="off" className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-3 py-3 sm:px-4 [&_input:not([type=checkbox])]:rounded-2xl">
          <Section title="Profile" hint="Their details and sign-in." icon={<User size={18} />}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name *" error={shown('name')}>
                <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Riya Sharma" className="h-11" />
              </Field>
              <Field label="Phone">
                <Input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" className="h-11" />
              </Field>
            </div>
            <Field label="Email *" hint="They sign in with this." error={shown('email')}>
              <Input type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" className="h-11" />
            </Field>
            <Field label="Password *" hint={`At least ${MIN_PASSWORD} characters. You can copy it after adding them.`} error={shown('password')}>
              <div className="flex flex-col gap-2">
                <PasswordInput
                  show={showPassword}
                  onShowChange={setShowPassword}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={() => setPasswordTyped(true)}
                  onPaste={() => setPasswordTyped(true)}
                  onDrop={() => setPasswordTyped(true)}
                  // Phone keyboards don't always send key events; typing into the focused box counts too.
                  onBeforeInput={() => setPasswordTyped(true)}
                  placeholder="Password"
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="h-11 w-full justify-center gap-1.5 rounded-full"
                  onClick={() => {
                    setPassword(generatePassword())
                    setPasswordTyped(true)
                    // A generated password is shown, so it can be checked.
                    setShowPassword(true)
                  }}
                >
                  <RefreshCw size={14} /> Generate
                </Button>
              </div>
            </Field>
          </Section>

          <Section title="Access" hint="What this person can see and do." icon={<ShieldCheck size={18} />}>
            <AccessChoice isAdmin={isAdmin} onChange={setIsAdmin} />
            <div>
              <ChoiceField
                label="Role *"
                value={roleId}
                options={roles.length === 0 ? [{ value: '', label: loadingRoles ? 'Loading roles…' : 'No roles available' }] : roles.map((r) => ({ value: r.id, label: r.role }))}
                onChange={setPickedRoleId}
              />
              {shown('role') && <p className="mt-1 text-[12px] text-[var(--error)]">{shown('role')}</p>}
              {isAdmin && <p className="mt-1.5 text-[12px] text-[var(--text-muted)]">Their job stays this role. Admin access gives them full access on top.</p>}
            </div>
          </Section>
        </div>
      </div>

      <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
        <div className="mx-auto w-full max-w-3xl">
          <p className={`mb-1.5 text-center text-[12px] font-medium ${triedSave && !valid ? 'text-[var(--error)]' : 'text-[var(--text-muted)]'}`} aria-live="polite">
            {triedSave && !valid ? 'Fix the highlighted fields.' : 'They can sign in as soon as they are added.'}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" className="h-12 flex-1 justify-center rounded-full" onClick={() => navigate('/admin/staff')} disabled={create.isPending}>
              Cancel
            </Button>
            <Button type="submit" className="h-12 flex-[2] justify-center gap-1.5 rounded-full" disabled={create.isPending}>
              <UserPlus size={17} aria-hidden />
              {create.isPending ? 'Adding…' : 'Add staff'}
            </Button>
          </div>
        </div>
      </div>
    </form>
  )
}

/** The sign-in details to hand over, shown once. */
function CreatedPanel({ created, onAddAnother }: { created: Created; onAddAnother: () => void }) {
  const toast = useToast()
  const [copied, setCopied] = useState(false)
  const link = window.location.origin
  const details = `Your CRM login\nLink: ${link}\nEmail: ${created.email}\nPassword: ${created.password}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(details)
      setCopied(true)
    } catch {
      toast.show({ title: 'Couldn’t copy. Select the details and copy them by hand.', tone: 'error' })
    }
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-xl px-3 py-4 sm:px-4">
        <div className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm ring-1 ring-[var(--border)]">
          <div className="flex flex-col items-center text-center">
            <Avatar name={created.name} size={56} />
            <h2 className="mt-2 text-[17px] font-bold text-[var(--text-h)]">{created.name} is added</h2>
            <p className="text-[12.5px] text-[var(--text-muted)]">Send them these sign-in details. The password isn’t shown again.</p>
          </div>
          <dl className="mt-4 space-y-2">
            {[
              { label: 'Link', value: link },
              { label: 'Email', value: created.email },
              { label: 'Password', value: created.password },
            ].map((row) => (
              <div key={row.label} className="rounded-2xl bg-[var(--surface-hover)] px-3.5 py-2.5">
                <dt className="text-[11.5px] text-[var(--text-muted)]">{row.label}</dt>
                <dd className="select-all break-all font-mono-num text-[14px] font-semibold text-[var(--text-h)]">{row.value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex flex-col gap-2">
            <Button className="h-12 justify-center gap-1.5 rounded-full" onClick={() => void copy()}>
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? 'Copied' : 'Copy sign-in details'}
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" className="h-11 justify-center rounded-full" onClick={onAddAnother}>
                Add another
              </Button>
              <Link to="/admin/staff" className="flex h-11 items-center justify-center rounded-full border border-[var(--border)] text-sm font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)]">
                Back to staff
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
