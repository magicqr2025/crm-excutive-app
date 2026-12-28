import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Lock, MapPin } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { createBusiness, fetchMySubscription, SUBSCRIPTION_KEY, type NewBusiness } from '@/api/accountApi'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { COUNTRY_CODES } from '@/data/countryCodes'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { SaveBar, Section } from '@/features/team/teamParts'
import { EMAIL_PATTERN, errorText } from '@/features/team/teamUtils'
import { ApiError } from '@/lib/apiClient'
import { useAuthStore } from '@/store/useAuthStore'
import { CountryField } from './CountryField'

const BACK = '/admin/businesses'

interface Form {
  name: string
  category: string
  phone: string
  email: string
  website: string
  addressLine1: string
  city: string
  state: string
  postalCode: string
  country: string
  description: string
}

const EMPTY: Form = { name: '', category: '', phone: '', email: '', website: '', addressLine1: '', city: '', state: '', postalCode: '', country: '', description: '' }
const WEBSITE_PATTERN = /^https?:\/\/\S+\.\S+$/i

/** Owner only: add a business to this account. */
export function AddBusinessPage() {
  const isOwner = useAuthStore((s) => s.isOwner)
  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Add business" />
      {isOwner ? (
        <BusinessForm />
      ) : (
        <div className="mx-auto flex max-w-sm flex-col items-center gap-3 px-6 py-12 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-bg)] text-[var(--accent-strong)]">
            <Lock size={24} aria-hidden />
          </span>
          <p className="text-[15px] font-semibold text-[var(--text-h)]">Only the business owner can add a business</p>
          <p className="text-[13px] text-[var(--text-muted)]">Admin access isn’t enough. Log out, then sign in with Business Admin on the login screen.</p>
        </div>
      )}
    </div>
  )
}

function BusinessForm() {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const refreshBusinesses = useAuthStore((s) => s.refreshBusinesses)
  const businesses = useAuthStore((s) => s.businesses)
  const [form, setForm] = useState(EMPTY)
  const [showProblems, setShowProblems] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const subscription = useQuery({ queryKey: SUBSCRIPTION_KEY, queryFn: fetchMySubscription })
  const max = subscription.data?.plan?.limits?.maxBusinesses ?? null
  const full = max != null && businesses.length >= max
  const set = (key: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const dirty = Object.values(form).some((v) => v.trim() !== '')

  const problems = {
    name: form.name.trim() ? undefined : 'Enter the business name.',
    email: form.email.trim() && !EMAIL_PATTERN.test(form.email.trim()) ? 'Enter a valid email address.' : undefined,
    website: form.website.trim() && !WEBSITE_PATTERN.test(form.website.trim()) ? 'Start with https://, for example https://example.com' : undefined,
  }
  const firstProblem = Object.values(problems).find(Boolean)

  // Picking a country fills in the dial code, but never touches a phone already typed (as in the web app).
  function pickCountry(country: string) {
    const dial = COUNTRY_CODES.find((c) => c.name === country)?.code
    setForm((f) => ({ ...f, country, phone: !f.phone.trim() && dial ? `+${dial} ` : f.phone }))
  }

  function review(e: FormEvent) {
    e.preventDefault()
    setShowProblems(true)
    if (!firstProblem) setConfirming(true)
  }

  async function add() {
    setSaving(true)
    // Only what was filled in: the Business Admin service refuses empty strings for the email and website.
    const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v !== '')) as unknown as NewBusiness
    const before = new Set(businesses.map((b) => b.id))
    try {
      await createBusiness(body)
    } catch (err) {
      const refused = err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 408
      if (!refused) {
        // No clear answer: it may have been added. Look before anyone tries again, or there could be two.
        const now = await refreshBusinesses().catch(() => null)
        if (now?.some((b) => !before.has(b.id) && b.name.trim().toLowerCase() === body.name.toLowerCase())) {
          void queryClient.invalidateQueries({ queryKey: SUBSCRIPTION_KEY })
          toast.show({ title: `${body.name} was added`, tone: 'success' })
          navigate(BACK, { replace: true })
          return
        }
        toast.show({ title: `${errorText(err)} It was not found in your list, but check Businesses before trying again.`, tone: 'error' })
      } else {
        toast.show({ title: errorText(err), tone: 'error' })
      }
      setConfirming(false)
      setSaving(false)
      return
    }
    await refreshBusinesses().catch(() => null)
    void queryClient.invalidateQueries({ queryKey: SUBSCRIPTION_KEY })
    toast.show({ title: `${body.name} was added`, tone: 'success' })
    navigate(BACK, { replace: true })
  }

  if (full) {
    return (
      <p role="status" className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">
        Your plan allows up to {max} {max === 1 ? 'business' : 'businesses'}, and you have {businesses.length}. To add more, upgrade the plan in the admin web app.
      </p>
    )
  }

  return (
    <>
      <form onSubmit={review} noValidate autoComplete="off" className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-xl space-y-3 px-3 py-3 md:px-6">
            {typeof max === 'number' && (
              <p className="px-1 text-[12.5px] text-[var(--text-muted)]">
                {businesses.length} of {max} businesses used on your plan{subscription.data?.plan?.name ? ` (${subscription.data.plan.name})` : ''}.
              </p>
            )}
            <Section title="Business" hint="Only the name is needed." icon={<Building2 size={18} />}>
              <Field label="Business name *" error={showProblems ? problems.name : undefined}>
                <Input value={form.name} onChange={set('name')} maxLength={200} className="h-11 rounded-xl" />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Category">
                  <Input value={form.category} onChange={set('category')} placeholder="e.g. Restaurant" className="h-11 rounded-xl" />
                </Field>
                <Field label="Phone">
                  <Input type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} className="h-11 rounded-xl" />
                </Field>
                <Field label="Email" error={showProblems ? problems.email : undefined}>
                  <Input type="email" inputMode="email" value={form.email} onChange={set('email')} className="h-11 rounded-xl" />
                </Field>
                <Field label="Website" error={showProblems ? problems.website : undefined}>
                  <Input inputMode="url" value={form.website} onChange={set('website')} placeholder="https://" className="h-11 rounded-xl" />
                </Field>
              </div>
              <Field label="Description">
                <Textarea rows={3} value={form.description} onChange={set('description')} className="rounded-xl" />
              </Field>
            </Section>
            <Section title="Address" hint="Optional." icon={<MapPin size={18} />}>
              <Field label="Address">
                <Input value={form.addressLine1} onChange={set('addressLine1')} className="h-11 rounded-xl" />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="City">
                  <Input value={form.city} onChange={set('city')} className="h-11 rounded-xl" />
                </Field>
                <Field label="State">
                  <Input value={form.state} onChange={set('state')} className="h-11 rounded-xl" />
                </Field>
                <Field label="Postal code">
                  <Input value={form.postalCode} onChange={set('postalCode')} className="h-11 rounded-xl" />
                </Field>
                <CountryField value={form.country} onChange={pickCountry} />
              </div>
            </Section>
          </div>
        </div>
        <SaveBar note={showProblems && firstProblem ? <span className="text-[var(--error)]">{firstProblem}</span> : 'You confirm before it is added.'}>
          <Button type="button" variant="secondary" onClick={() => navigate(BACK)} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || (!dirty && !showProblems)}>
            Review and add
          </Button>
        </SaveBar>
      </form>
      {confirming && (
        <ConfirmDialog title="Add this business?" confirmLabel="Add business" busy={saving} onConfirm={() => void add()} onClose={() => setConfirming(false)}>
          <p>
            <span className="font-semibold">{form.name.trim()}</span> will be added to your account and counts toward your plan. It can’t be removed from this app.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}
