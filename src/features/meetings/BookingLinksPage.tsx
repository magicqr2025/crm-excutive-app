import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Copy, ExternalLink, Globe, MoreVertical, Pencil, Plus, Share2, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Dialog } from '@/components/ui/Dialog'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { useEventTypes, useSchedulingProfile, useSetEventTypeActive } from '@/api/queries'
import type { EventType } from '@/api/schedulingApi'
import { cn } from '@/lib/utils'
import { DeleteLinkDialog } from '@/features/scheduling/admin/DeleteLinkDialog'
import { useAuthStore } from '@/store/useAuthStore'
import { formatDuration, locationLabel, publicBookingOrigin, publicBookingPath } from './schedulingUi'

const round = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-[var(--text-h)] transition-transform hover:bg-[var(--surface-hover)] active:scale-95 disabled:opacity-40'

/** Your booking links: copy the address to share, open it, or switch a link on or off. */
export function BookingLinksPage() {
  const navigate = useNavigate()
  const { show } = useToast()
  const { data: links = [], isLoading, isError, error } = useEventTypes()
  const { data: profile } = useSchedulingProfile()
  const setActive = useSetEventTypeActive()
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const [deleting, setDeleting] = useState<EventType | null>(null)
  // The link whose details and settings are open. Kept as an id, so the switch shows the saved value.
  const [menuId, setMenuId] = useState<string | null>(null)
  const menu = links.find((l) => String(l.id) === menuId) ?? null
  const slug = profile?.slug ?? null
  // Which Copy button was just used, so the button itself can say so.
  const [copied, setCopied] = useState<string | null>(null)

  // The link's own address, which stays the same when its host changes (older servers: host name + slug).
  const addressFor = (link: EventType) => {
    const username = link.address_username ?? link.host_username
    return slug && username ? publicBookingPath(profile?.public_host, slug, username, link.address_slug ?? link.slug) : null
  }

  function copy(text: string, done: string, button?: string) {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        show({ title: done, tone: 'success' })
        if (!button) return
        setCopied(button)
        setTimeout(() => setCopied((current) => (current === button ? null : current)), 2000)
      })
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
        {/* The one page that lists all the business's links, and the button to add a link. */}
        {(slug || isAdmin) && (
          <div className="rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
            {slug && (
              <div className="flex items-center gap-3">
                <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-strong)]">
                  <Globe size={21} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-[var(--text-h)]">Meeting link page</p>
                  <p className="truncate text-[12px] text-[var(--text-muted)]">{`${publicBookingOrigin(profile?.public_host)}/book/${slug}`.replace(/^https?:\/\//, '')}</p>
                  {links.length > 0 && (
                    <p className="text-[11.5px] text-[var(--text-muted)]">
                      Total booking links: <span className="font-semibold text-[var(--text-h)]">{links.length}</span>
                    </p>
                  )}
                </div>
              </div>
            )}
            <div className={cn('grid auto-cols-fr grid-flow-col gap-2', slug && 'mt-3')}>
              {slug && (
                <button
                  type="button"
                  onClick={() => copy(`${publicBookingOrigin(profile?.public_host)}/book/${slug}`, 'Meeting link page copied', 'business')}
                  aria-label="Copy meeting link page"
                  className={cn('flex h-10 min-w-0 items-center justify-center gap-2 rounded-full text-[13px] font-semibold transition-transform active:scale-95', copied === 'business' ? 'bg-[var(--success)] text-white' : 'bg-[var(--accent-bg)] text-[var(--accent-strong)]')}
                >
                  {copied === 'business' ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {copied === 'business' ? 'Copied' : 'Copy page'}
                </button>
              )}
              {isAdmin && (
                <button type="button" onClick={() => navigate('/meetings/links/new')} className="flex h-10 min-w-0 items-center justify-center gap-2 rounded-full bg-[var(--accent)] text-[13px] font-semibold text-white transition-transform active:scale-95">
                  <Plus size={16} aria-hidden /> New link
                </button>
              )}
            </div>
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
              <section key={link.id} className="rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15.5px] font-semibold text-[var(--text-h)]">{link.title}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
                      <span aria-hidden className={cn('h-2 w-2 shrink-0 rounded-full', link.is_active ? 'bg-[var(--success)]' : 'bg-[var(--text-muted)]')} />
                      <span className="truncate">
                        {!link.is_active && 'Off · '}
                        {link.durations.map(formatDuration).join(', ')} · {link.team_mode ? 'Team link' : locationLabel(link.location_type)}
                      </span>
                    </p>
                  </div>
                  <button type="button" onClick={() => setMenuId(String(link.id))} aria-label={`More for ${link.title}`} aria-haspopup="dialog" className="-mr-1.5 -mt-1 flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
                    <MoreVertical size={18} />
                  </button>
                </div>
                {link.description && <p className="mt-2 truncate text-[12.5px] text-[var(--text-muted)]">{link.description.trim().split('\n')[0]}</p>}
                <div className="mt-3 flex items-center gap-2">
                  <button type="button" disabled={!address} onClick={() => address && copy(address, 'Booking link copied', String(link.id))} aria-label="Copy booking link" className={cn('flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-full text-[13px] font-semibold transition-transform active:scale-95 disabled:opacity-40', copied === String(link.id) ? 'bg-[var(--success)] text-white' : 'bg-[var(--accent-bg)] text-[var(--accent-strong)]')}>
                    {copied === String(link.id) ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {copied === String(link.id) ? 'Copied' : 'Copy link'}
                  </button>
                  <button type="button" disabled={!address} onClick={() => address && void share(link, address)} aria-label="Share booking link" title="Share" className={round}>
                    <Share2 size={17} aria-hidden />
                  </button>
                  {address && (
                    <a href={address} target="_blank" rel="noreferrer" aria-label="Open booking page" title="Open" className={round}>
                      <ExternalLink size={17} aria-hidden />
                    </a>
                  )}
                </div>
              </section>
            )
          })
        )}
      </div>
      {menu && (
        <Dialog open variant="sheet" onClose={() => setMenuId(null)} className="sm:max-w-sm">
          <Dialog.Header>
            <Dialog.Title>{menu.title}</Dialog.Title>
            <Dialog.CloseButton onClose={() => setMenuId(null)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-2">
            <div className="rounded-xl bg-[var(--surface-hover)] px-3 py-2.5 text-[12.5px] text-[var(--text-muted)]">
              <p className="whitespace-pre-wrap break-words text-[var(--text)]">{menu.description || 'No description'}</p>
              <p className="mt-1">
                {menu.durations.map(formatDuration).join(', ')} · {locationLabel(menu.location_type)}
                {menu.team_mode && ' · Team link'}
                {isAdmin && !menu.team_mode && menu.host_username && ` · Host: ${menu.host_username}`}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={menu.is_active}
              disabled={setActive.isPending}
              onClick={() =>
                setActive.mutate(
                  { id: menu.id, isActive: !menu.is_active },
                  { onError: (err) => show({ title: err instanceof Error ? err.message : 'Could not update the link', tone: 'error' }) },
                )
              }
              className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left disabled:opacity-60"
            >
              <span className="flex-1 text-[14px] font-medium text-[var(--text-h)]">{menu.is_active ? 'Link is on' : 'Link is off'}</span>
              <span aria-hidden className={cn('flex h-6 w-11 items-center rounded-full p-0.5', menu.is_active ? 'bg-[var(--success)]' : 'bg-[var(--border)]')}>
                <span className={cn('h-5 w-5 rounded-full bg-white shadow transition-transform', menu.is_active && 'translate-x-5')} />
              </span>
            </button>
            {isAdmin && (
              <>
                <button type="button" onClick={() => navigate(`/meetings/links/${menu.id}/edit`)} className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)]">
                  <Pencil size={17} aria-hidden /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeleting(menu)
                    setMenuId(null)
                  }}
                  className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-medium text-[var(--error)] hover:bg-[var(--error-bg)]"
                >
                  <Trash2 size={17} aria-hidden /> Delete
                </button>
              </>
            )}
          </Dialog.Body>
        </Dialog>
      )}
      {deleting && <DeleteLinkDialog link={deleting} onClose={() => setDeleting(null)} />}
    </div>
  )
}
