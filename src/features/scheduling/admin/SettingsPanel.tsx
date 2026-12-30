import { useState } from 'react'
import { AtSign, CalendarCheck, Link2 } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { updateSchedulingProfile, type CalendarStatus } from '@/api/availabilityApi'
import type { SchedulingProfile } from '@/api/schedulingApi'
import { useSchedulingProfile } from '@/api/queries'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { SaveBar, Section } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'
import { toAddress } from './linkForm'

export function SettingsPanel({ calendar }: { calendar: CalendarStatus | undefined }) {
  const query = useSchedulingProfile()
  if (query.data) return <SettingsForm profile={query.data} calendar={calendar} />
  if (query.isError) {
    return (
      <div className="space-y-3 py-10 text-center">
        <p role="alert" className="text-[13px] text-[var(--error)]">
          {errorText(query.error)}
        </p>
        <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    )
  }
  return <PageLoader />
}

function SettingsForm({ profile, calendar }: { profile: SchedulingProfile; calendar: CalendarStatus | undefined }) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  const userName = useAuthStore((s) => s.user?.name ?? '')
  const saved = { slug: profile.slug ?? '', username: profile.host?.username ?? '', displayName: profile.host?.display_name ?? '' }
  const [draft, setDraft] = useState(saved)
  const [confirming, setConfirming] = useState(false)

  const slug = toAddress(draft.slug)
  const username = toAddress(draft.username)
  const displayName = draft.displayName.trim()
  const slugChanged = slug !== saved.slug
  const usernameChanged = username !== saved.username
  const nameChanged = displayName !== saved.displayName
  const dirty = slugChanged || usernameChanged || nameChanged

  // An address that was never set may stay empty; a saved one can't be cleared, and the server needs 2 characters.
  const addressProblem = (value: string, changed: boolean) => (changed && value.length < 2 ? 'Use at least 2 letters or numbers.' : undefined)
  const slugProblem = addressProblem(slug, slugChanged)
  // A first display name needs a username to go with it.
  const usernameProblem = addressProblem(username, usernameChanged) ?? (nameChanged && !profile.host && !username ? 'Choose a booking username first.' : undefined)
  // Replacing an address that is already in use can break links people were sent.
  const replacing = [slugChanged && saved.slug ? 'business booking address' : '', usernameChanged && saved.username ? 'booking username' : ''].filter(Boolean)

  const save = useMutation({
    // Only what changed is sent, so one edit can't overwrite the others.
    mutationFn: () =>
      updateSchedulingProfile({
        slug: slugChanged ? slug : undefined,
        username: usernameChanged || (nameChanged && !profile.host) ? username : undefined,
        display_name: nameChanged ? displayName || null : undefined,
      }),
    onSuccess: (next) => {
      queryClient.setQueryData(['scheduling-profile'], next)
      setDraft({ slug: next.slug ?? '', username: next.host?.username ?? '', displayName: next.host?.display_name ?? '' })
      setConfirming(false)
      show({ title: 'Scheduling settings saved', tone: 'success' })
      void queryClient.invalidateQueries({ queryKey: ['scheduling-event-types'] })
    },
    onError: (e) => {
      setConfirming(false)
      show({ title: errorText(e), tone: 'error' })
    },
  })

  const preview = (raw: string, value: string) => (raw && value !== raw ? `Will be saved as “${value}”.` : 'Lowercase letters, numbers and dashes.')

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-3 md:px-6">
          <Section icon={<Link2 size={18} />} title="Business booking address" hint="Part of every booking link in your business.">
            <Field label="Address" hint={preview(draft.slug, slug)} error={slugProblem}>
              <Input value={draft.slug} onChange={(e) => setDraft((d) => ({ ...d, slug: e.target.value }))} maxLength={60} placeholder="your-business" className="h-11 rounded-2xl" autoCapitalize="none" />
            </Field>
          </Section>

          <Section icon={<AtSign size={18} />} title="Your booking name" hint="Your own name in your booking links.">
            <Field label="Username" hint={preview(draft.username, username)} error={usernameProblem}>
              <Input value={draft.username} onChange={(e) => setDraft((d) => ({ ...d, username: e.target.value }))} maxLength={60} placeholder={toAddress(userName) || 'your-name'} className="h-11 rounded-2xl" autoCapitalize="none" />
            </Field>
            <Field label="Display name" hint="The name people see when they book.">
              <Input value={draft.displayName} onChange={(e) => setDraft((d) => ({ ...d, displayName: e.target.value }))} maxLength={80} placeholder={userName || 'Your name'} className="h-11 rounded-2xl" />
            </Field>
          </Section>

          <Section icon={<CalendarCheck size={18} />} title="Google Calendar" hint="Adds each booking to a calendar with a Google Meet link.">
            <p className={`rounded-2xl px-3.5 py-2.5 text-[13.5px] font-medium text-[var(--text-h)] ${calendar?.connected && !calendar.needs_reconnect ? 'bg-[color-mix(in_oklab,var(--success)_14%,var(--surface))]' : 'bg-[var(--surface-hover)]'}`}>
              {!calendar
                ? 'Checking…'
                : !calendar.connected
                  ? 'Not connected. Bookings send an email invite with a calendar file instead.'
                  : calendar.needs_reconnect
                    ? 'Needs to be reconnected.'
                    : `Connected${calendar.google_email ? ` as ${calendar.google_email}` : ''}.`}
            </p>
            <p className="text-[12.5px] text-[var(--text-muted)]">Connect or disconnect it in Admin → Integrations.</p>
          </Section>
        </div>
      </div>

      <SaveBar note={dirty ? 'You have unsaved changes.' : 'Everything is saved.'}>
        {dirty && (
          <Button variant="secondary" onClick={() => setDraft(saved)} disabled={save.isPending}>
            Discard
          </Button>
        )}
        <Button onClick={() => (replacing.length > 0 ? setConfirming(true) : save.mutate())} disabled={!dirty || Boolean(slugProblem || usernameProblem) || save.isPending}>
          {save.isPending ? 'Saving…' : 'Save settings'}
        </Button>
      </SaveBar>

      {confirming && (
        <ConfirmDialog title="Change your booking address?" confirmLabel="Change it" busy={save.isPending} onConfirm={() => save.mutate()} onClose={() => setConfirming(false)}>
          <p>
            You are changing the <span className="font-semibold">{replacing.join(' and ')}</span>. Booking links already shared with people can stop working.
          </p>
          <p className="mt-2 break-all text-[12.5px]">
            {slugChanged && saved.slug && (
              <span className="block">
                Address: {saved.slug} → {slug}
              </span>
            )}
            {usernameChanged && saved.username && (
              <span className="block">
                Username: {saved.username} → {username}
              </span>
            )}
          </p>
        </ConfirmDialog>
      )}
    </div>
  )
}
