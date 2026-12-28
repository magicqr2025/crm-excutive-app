import { useState, type FormEvent, type ReactNode } from 'react'
import { ChevronDown, KeyRound, Mail, Phone, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/layout/PageHeader'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import type { TeamMember } from '@/api/teamApi'
import { PasswordInput } from '@/features/team/teamParts'
import { useTeam, useUpdateStaff } from '@/features/team/teamQueries'
import { EMAIL_PATTERN, MIN_PASSWORD, errorText } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'
import { cn } from '@/lib/utils'
import { PlanSection } from './PlanSection'

/** Admin: your own name, phone, sign-in email and password. */
export function AccountPage() {
  const userId = useAuthStore((s) => s.user?.id)
  const team = useTeam()
  const self = team.data?.find((m) => m.user_id === userId)

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="My Account" />
      {team.isLoading ? (
        <PageLoader />
      ) : self ? (
        // Keyed so the form starts from the saved values.
        <AccountForm key={self.user_id} self={self} />
      ) : (
        <p role={team.isError ? 'alert' : undefined} className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">
          {team.isError ? errorText(team.error) : "Couldn't find your account in this business."}
        </p>
      )}
    </div>
  )
}

const CARD = 'rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]'
const FIELD = 'h-11 rounded-xl pl-10'

/** An input with its icon inside the box. */
function WithIcon({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="relative">
      <Icon size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
      {children}
    </div>
  )
}

function AccountForm({ self }: { self: TeamMember }) {
  const toast = useToast()
  const update = useUpdateStaff()
  const updateProfile = useAuthStore((s) => s.updateProfile)
  // The owner signs in with the Business Admin account, whose email and password live there, not here.
  const owner = self.is_owner === true

  const [saved, setSaved] = useState(() => ({
    name: [self.first_name, self.last_name].filter(Boolean).join(' '),
    email: self.user_email ?? '',
    phone: self.user_phone ?? '',
  }))
  const [name, setName] = useState(saved.name)
  const [email, setEmail] = useState(saved.email)
  const [phone, setPhone] = useState(saved.phone)

  const nameError = name.trim() ? undefined : 'Enter your name.'
  const emailError = EMAIL_PATTERN.test(email.trim()) ? undefined : 'Enter a valid email address.'
  const changed = { name: name.trim() !== saved.name, email: !owner && email.trim() !== saved.email, phone: phone.trim() !== saved.phone }
  const changeCount = Object.values(changed).filter(Boolean).length
  const valid = !(changed.name && nameError) && !(changed.email && emailError)

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!valid || changeCount === 0 || update.isPending) return
    const patch = {
      ...(changed.name ? { full_name: name.trim() } : {}),
      ...(changed.email ? { email: email.trim() } : {}),
      ...(changed.phone ? { phone: phone.trim() } : {}),
    }
    try {
      await update.mutateAsync({ userId: self.user_id, patch })
      setSaved({ name: name.trim(), email: owner ? saved.email : email.trim(), phone: phone.trim() })
      updateProfile({ ...(changed.name ? { name: name.trim() } : {}), ...(changed.email ? { email: email.trim() } : {}) })
      toast.show({ title: 'Saved', tone: 'success' })
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
    }
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-xl space-y-3 px-3 pb-8 pt-3 md:px-6">
        {/* Who is signed in. The email and number are in the fields below, so they aren't repeated here. */}
        <section aria-label="Profile" className="flex flex-col items-center gap-2 pb-1 pt-2 text-center">
          <Avatar name={saved.name || saved.email || '?'} size={64} />
          <p className="max-w-full truncate text-[18px] font-semibold leading-tight text-[var(--text-h)]">{saved.name || 'Your account'}</p>
          <div className="flex flex-wrap justify-center gap-1.5">
            <Badge tone="accent">{owner ? 'Owner' : self.user_role_type_name || (self.is_admin ? 'Admin' : 'Staff')}</Badge>
          </div>
          {/* Admin access on top of the job, not a second job. */}
          {!owner && self.is_admin && self.user_role_type_name && (
            <p className="flex items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
              <ShieldCheck size={14} aria-hidden className="text-[var(--accent-strong)]" /> You also have admin access
            </p>
          )}
        </section>

        <form onSubmit={(e) => void save(e)} noValidate autoComplete="off" className={cn(CARD, 'space-y-3 p-4')}>
          <Field label="Full name *" htmlFor="account-name" error={changed.name ? nameError : undefined}>
            <WithIcon icon={UserRound}>
              <Input id="account-name" value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
            </WithIcon>
          </Field>
          <Field label="Phone" htmlFor="account-phone">
            <WithIcon icon={Phone}>
              <Input id="account-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={FIELD} />
            </WithIcon>
          </Field>
          <Field
            label="Email *"
            htmlFor="account-email"
            hint={owner ? 'Your Business Admin email. It can’t be changed here.' : 'You sign in with this email.'}
            error={changed.email ? emailError : undefined}
          >
            <WithIcon icon={Mail}>
              <Input id="account-email" type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} disabled={owner} className={FIELD} />
            </WithIcon>
          </Field>
          {owner && <p className="text-[12px] text-[var(--text-muted)]">A name or number changed here changes only this CRM, not your Business Admin account.</p>}
          <Button type="submit" className="h-11 w-full rounded-xl" disabled={!valid || update.isPending || changeCount === 0}>
            {update.isPending ? 'Saving…' : changeCount === 0 ? 'Save details' : `Save details (${changeCount})`}
          </Button>
        </form>

        {owner ? (
          <div className={cn(CARD, 'flex items-start gap-3 p-4')}>
            <KeyRound size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--accent-strong)]" />
            <div>
              <p className="text-[14px] font-semibold text-[var(--text-h)]">Password</p>
              <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">You sign in with your Business Admin account, so your password is changed there, not in this app.</p>
            </div>
          </div>
        ) : (
          <PasswordSection self={self} />
        )}
        <PlanSection />
      </div>
    </div>
  )
}

function PasswordSection({ self }: { self: TeamMember }) {
  const toast = useToast()
  const update = useUpdateStaff()
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [show, setShow] = useState(false)
  // Closed until asked for: most visits are not about the password.
  const [open, setOpen] = useState(false)
  // True only once something is typed or pasted: a password the browser filled in by itself is never sent.
  const [typed, setTyped] = useState(false)

  const problem = !typed || !password ? null : password.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.` : again && again !== password ? 'The two passwords are different.' : null
  const ready = typed && password.length >= MIN_PASSWORD && again === password

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ready || update.isPending) return
    try {
      await update.mutateAsync({ userId: self.user_id, patch: { password } })
      setPassword('')
      setAgain('')
      setTyped(false)
      toast.show({ title: 'Password changed', tone: 'success' })
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
    }
  }

  const mark = { onKeyDown: () => setTyped(true), onPaste: () => setTyped(true), onDrop: () => setTyped(true), onBeforeInput: () => setTyped(true) }
  return (
    <form onSubmit={(e) => void submit(e)} noValidate autoComplete="off" className={CARD}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 p-4 text-left">
        <KeyRound size={18} aria-hidden className="shrink-0 text-[var(--accent-strong)]" />
        <span className="flex-1 text-[14px] font-semibold text-[var(--text-h)]">Change password</span>
        <ChevronDown size={18} aria-hidden className={cn('shrink-0 text-[var(--text-muted)] transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-[var(--border)] p-4">
          <Field label="New password" hint={`At least ${MIN_PASSWORD} characters.`} error={problem && password.length < MIN_PASSWORD ? problem : undefined}>
            <PasswordInput show={show} onShowChange={setShow} value={password} onChange={(e) => setPassword(e.target.value)} {...mark} placeholder="Type a new password" />
          </Field>
          <Field label="Type it again" error={problem && password.length >= MIN_PASSWORD ? problem : undefined}>
            <PasswordInput show={show} onShowChange={setShow} value={again} onChange={(e) => setAgain(e.target.value)} {...mark} placeholder="Same password" />
          </Field>
          <p className="text-[12px] text-[var(--text-muted)]">You stay signed in here. Every other device is signed out.</p>
          <Button type="submit" className="h-11 w-full rounded-xl" disabled={!ready || update.isPending}>
            {update.isPending ? 'Changing…' : 'Change password'}
          </Button>
        </div>
      )}
    </form>
  )
}
