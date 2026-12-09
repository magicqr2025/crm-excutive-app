import { useState, type FormEvent } from 'react'
import { KeyRound, Mail, Phone, UserRound } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import type { TeamMember } from '@/api/teamApi'
import { PasswordInput, Section, TeamHeader } from '@/features/team/teamParts'
import { useTeam, useUpdateStaff } from '@/features/team/teamQueries'
import { EMAIL_PATTERN, MIN_PASSWORD, errorText } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'
import { PlanSection } from './PlanSection'

/** Admin: your own name, phone, sign-in email and password. */
export function AccountPage() {
  const userId = useAuthStore((s) => s.user?.id)
  const team = useTeam()
  const self = team.data?.find((m) => m.user_id === userId)

  return (
    <div className="flex h-full flex-col">
      <TeamHeader title="My Account" subtitle="Your details, password and plan." backTo="/admin" />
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
      <div className="mx-auto w-full max-w-3xl space-y-5 px-4 pb-10 pt-5 md:px-6">
        {/* Who is signed in, as saved. */}
        <section aria-label="Profile" className="flex items-center gap-4 rounded-2xl bg-[var(--accent-bg)] p-4 ring-1 ring-[var(--accent-border)]">
          <Avatar name={saved.name || saved.email || '?'} size={56} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-[17px] font-semibold leading-tight text-[var(--text-h)]">{saved.name || 'Your account'}</p>
              {owner ? <Badge tone="accent">Owner</Badge> : self.is_admin && <Badge tone="accent">Admin</Badge>}
              {self.user_role_type_name && <Badge tone="info">{self.user_role_type_name}</Badge>}
            </div>
            {saved.email && (
              <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-[var(--text)]">
                <Mail size={13} aria-hidden className="shrink-0" /> <span className="truncate">{saved.email}</span>
              </p>
            )}
            {saved.phone && (
              <p className="mt-0.5 flex items-center gap-1.5 font-mono-num text-[12.5px] text-[var(--text)]">
                <Phone size={13} aria-hidden className="shrink-0" /> {saved.phone}
              </p>
            )}
          </div>
        </section>
        <form onSubmit={(e) => void save(e)} noValidate autoComplete="off">
          <Section icon={<UserRound size={18} />} title="Details" hint={owner ? 'Your name and number as the CRM shows them.' : 'Your name, number and sign-in email.'}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name *" error={changed.name ? nameError : undefined}>
                <Input value={name} onChange={(e) => setName(e.target.value)} className="h-11" />
              </Field>
              <Field label="Phone">
                <Input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-11" />
              </Field>
            </div>
            <Field
              label="Email *"
              hint={owner ? 'The email of your Business Admin account. It can’t be changed here.' : 'Also the email you sign in with. After changing it, sign in with the new one.'}
              error={changed.email ? emailError : undefined}
            >
              <Input type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} disabled={owner} className="h-11" />
            </Field>
            {owner && <p className="rounded-lg bg-[var(--surface-hover)] px-3 py-2.5 text-[12.5px] text-[var(--text-muted)]">A name or number changed here changes only this CRM, not your Business Admin account.</p>}
            <div className="-mx-4 -mb-4 flex flex-wrap items-center justify-end gap-3 rounded-b-2xl border-t border-[var(--border)] bg-[var(--surface-hover)] px-4 py-3">
              <p className="mr-auto text-[12.5px] text-[var(--text-muted)]" aria-live="polite">
                {changeCount === 0 ? 'No changes yet' : `${changeCount} unsaved change${changeCount === 1 ? '' : 's'}`}
              </p>
              <Button type="submit" disabled={!valid || update.isPending || changeCount === 0}>
                {update.isPending ? 'Saving…' : 'Save details'}
              </Button>
            </div>
          </Section>
        </form>
        {owner ? (
          <Section icon={<KeyRound size={18} />} title="Password" hint="Where to change it.">
            <p className="text-[13px] text-[var(--text-muted)]">You sign in with your Business Admin account, so your password is changed there, not in this app.</p>
          </Section>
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
    <form onSubmit={(e) => void submit(e)} noValidate autoComplete="off">
      <Section icon={<KeyRound size={18} />} title="Password" hint="You stay signed in here. Every other device you are signed in on is signed out.">
        <div className="grid gap-4 sm:grid-cols-2">
        <Field label="New password" hint={`At least ${MIN_PASSWORD} characters.`} error={problem && password.length < MIN_PASSWORD ? problem : undefined}>
          <PasswordInput show={show} onShowChange={setShow} value={password} onChange={(e) => setPassword(e.target.value)} {...mark} placeholder="Type a new password" />
        </Field>
        <Field label="Type it again" error={problem && password.length >= MIN_PASSWORD ? problem : undefined}>
          <PasswordInput show={show} onShowChange={setShow} value={again} onChange={(e) => setAgain(e.target.value)} {...mark} placeholder="Same password" />
        </Field>
        </div>
        <Button type="submit" variant="outline" disabled={!ready || update.isPending}>
          <KeyRound size={14} /> {update.isPending ? 'Changing…' : 'Change password'}
        </Button>
      </Section>
    </form>
  )
}
