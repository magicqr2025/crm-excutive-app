import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, Copy, ExternalLink, Link2, MapPin, Pencil, Plus, Share2, Trash2, Users } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { useEventTypes, useSchedulingProfile, useSetEventTypeActive } from '@/api/queries'
import type { EventType } from '@/api/schedulingApi'
import { cn } from '@/lib/utils'
import { DeleteLinkDialog } from '@/features/scheduling/admin/DeleteLinkDialog'
import { useAuthStore } from '@/store/useAuthStore'
import { formatDuration, locationLabel, publicBookingOrigin, publicBookingPath } from './schedulingUi'

const chip = 'flex items-center gap-1 rounded-full bg-[var(--surface-hover)] px-2.5 py-0.5 text-[var(--text-h)]'
const action = 'flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11.5px] font-semibold text-[var(--text-h)] hover:bg-[var(--surface-hover)] disabled:opacity-40'

/** Your booking links: copy the address to share, open it, or switch a link on or off. */
export function BookingLinksPage() {
  const navigate = useNavigate()
  const { show } = useToast()
  const { data: links = [], isLoading, isError, error } = useEventTypes()
  const { data: profile } = useSchedulingProfile()
  const setActive = useSetEventTypeActive()
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const [deleting, setDeleting] = useState<EventType | null>(null)
  const slug = profile?.slug ?? null

  // The link's own address, which stays the same when its host changes (older servers: host name + slug).
  const addressFor = (link: EventType) => {
    const username = link.address_username ?? link.host_username
    return slug && username ? publicBookingPath(profile?.public_host, slug, username, link.address_slug ?? link.slug) : null
  }

  function copy(text: string, done: string) {
    navigator.clipboard
      .writeText(text)
      .then(() => show({ title: done, tone: 'success' }))
      .catch(() => show({ title: 'Could not copy the link', tone: 'error' }))
  }

  // Opens the phone's share sheet (WhatsApp, SMS, email…). Where the device or browser has none, the link is copied instead.
  async function share(link: EventType, address: string) {
    const data = { title: link.title, text: `Book a meeting with me: ${link.title}`, url: address }
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share(data)
      } catch (err) {
        // Closing the share sheet is not an error.
        if (!(err instanceof DOMException && err.name === 'AbortError')) copy(address, 'Sharing is not available here, so the link was copied')
      }
      return
    }
    copy(address, 'Sharing is not available here, so the link was copied')
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--bg)]">
      {/* An admin sees everyone's links and manages them. */}
      <PageHeader title={isAdmin ? 'Booking links' : 'My booking links'} />
      <div className="mx-auto w-full max-w-2xl space-y-2.5 px-3 pb-8 pt-3">
        {(isAdmin || slug) && (
          <div className="flex gap-2">
            {isAdmin && (
              <button type="button" onClick={() => navigate('/meetings/links/new')} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-3 text-[13px] font-semibold text-white">
                <Plus size={16} aria-hidden /> New link
              </button>
            )}
            {slug && (
              <button type="button" onClick={() => copy(`${publicBookingOrigin(profile?.public_host)}/book/${slug}`, 'Business page link copied')} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--surface)] px-3 text-[13px] font-semibold text-[var(--text-h)] ring-1 ring-[var(--border)]">
                <Copy size={15} aria-hidden /> Copy business page link
              </button>
            )}
          </div>
        )}
        {isLoading ? (
          <PageLoader />
        ) : isError ? (
          <p className="py-8 text-center text-[13px] text-[var(--error)]">{error instanceof Error ? error.message : "Couldn't load your booking links."}</p>
        ) : links.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border)] p-8 text-center text-[13px] text-[var(--text-muted)]">
            {isAdmin ? 'No booking links yet. Tap New link to create one.' : 'You have no booking links yet. Ask your admin to set one up for you.'}
          </p>
        ) : (
          links.map((link) => {
            const address = addressFor(link)
            return (
              <section key={link.id} className="overflow-hidden rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]">
                <div className="flex items-start gap-3 p-3">
                  <span aria-hidden className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', link.is_active ? 'bg-[var(--accent-bg)] text-[var(--accent-strong)]' : 'bg-[var(--surface-hover)] text-[var(--text-muted)]')}>
                    <Link2 size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-[var(--text-h)]">{link.title}</p>
                    {isAdmin && !link.team_mode && link.host_username && <p className="truncate text-[12px] font-medium text-[var(--text)]">Host: {link.host_username}</p>}
                    <p className="line-clamp-2 text-[12px] text-[var(--text-muted)]">{link.description || 'No description'}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={link.is_active}
                    aria-label={`${link.title}: ${link.is_active ? 'on' : 'off'}`}
                    disabled={setActive.isPending}
                    onClick={() =>
                      setActive.mutate(
                        { id: link.id, isActive: !link.is_active },
                        { onError: (err) => show({ title: err instanceof Error ? err.message : 'Could not update the link', tone: 'error' }) },
                      )
                    }
                    className="flex shrink-0 flex-col items-center gap-0.5 disabled:opacity-60"
                  >
                    <span aria-hidden className={cn('flex h-6 w-11 items-center rounded-full p-0.5', link.is_active ? 'bg-[var(--success)]' : 'bg-[var(--border)]')}>
                      <span className={cn('h-5 w-5 rounded-full bg-white shadow transition-transform', link.is_active && 'translate-x-5')} />
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--text-muted)]">{link.is_active ? 'On' : 'Off'}</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 px-3 pb-2.5 text-[11.5px] font-medium">
                  {link.durations.map((d) => (
                    <span key={d} className={chip}>
                      <Clock size={11} aria-hidden /> {formatDuration(d)}
                    </span>
                  ))}
                  <span className={chip}>
                    <MapPin size={11} aria-hidden /> {locationLabel(link.location_type)}
                  </span>
                  {link.team_mode && (
                    <span className="flex items-center gap-1 rounded-full bg-[var(--accent-bg)] px-2.5 py-0.5 text-[var(--accent-strong)]">
                      <Users size={11} aria-hidden /> Team link
                    </span>
                  )}
                </div>
                <div className="flex border-t border-[var(--border)] p-1">
                  <button type="button" disabled={!address} onClick={() => address && copy(address, 'Booking link copied')} aria-label="Copy booking link" className={action}>
                    <Copy size={17} aria-hidden /> Copy
                  </button>
                  <button type="button" disabled={!address} onClick={() => address && void share(link, address)} aria-label="Share booking link" className={action}>
                    <Share2 size={17} aria-hidden /> Share
                  </button>
                  {address && (
                    <a href={address} target="_blank" rel="noreferrer" aria-label="Open booking page" className={action}>
                      <ExternalLink size={17} aria-hidden /> Open
                    </a>
                  )}
                  {isAdmin && (
                    <>
                      <button type="button" onClick={() => navigate(`/meetings/links/${link.id}/edit`)} aria-label="Edit booking link" className={action}>
                        <Pencil size={17} aria-hidden /> Edit
                      </button>
                      <button type="button" onClick={() => setDeleting(link)} aria-label="Delete booking link" className={cn(action, 'text-[var(--error)]')}>
                        <Trash2 size={17} aria-hidden /> Delete
                      </button>
                    </>
                  )}
                </div>
              </section>
            )
          })
        )}
      </div>
      {deleting && <DeleteLinkDialog link={deleting} onClose={() => setDeleting(null)} />}
    </div>
  )
}
