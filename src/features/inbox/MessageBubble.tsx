import { useState } from 'react'
import { Bot, Check, CheckCheck, Copy, Download, ExternalLink, EyeOff, FileText, ImageOff, LayoutTemplate, List, MapPin, Music, Phone, SmilePlus, UserRound, Video } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Dialog } from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/useToast'
import type { ConversationMessage } from '@/api/inboxApi'
import { formatClock } from './inboxFormat'
import { useMessageMediaUrl, type MessageMediaState } from './useInbox'

function StatusTick({ status }: { status: ConversationMessage['status'] }) {
  if (status === 'failed') return <span className={'text-[11px] font-semibold text-[var(--error)]'}>Failed</span>
  if (status === 'read') return <CheckCheck size={14} className="text-[var(--info)]" />
  if (status === 'delivered') return <CheckCheck size={14} className="text-[var(--text-muted)]" />
  return <Check size={14} className="text-[var(--text-muted)]" />
}

/** Grey box in place of an image / video while it loads, or when the file can't be shown. */
function MediaPlaceholder({ state, label, icon }: { state: MessageMediaState; label: string; icon?: React.ReactNode }) {
  const unavailable = state === 'none' || state === 'failed'
  return (
    <div className="flex h-36 w-full flex-col items-center justify-center gap-1 rounded-lg bg-[var(--surface-hover)] text-[12px] text-[var(--text-muted)]">
      {unavailable ? (
        <>
          <ImageOff size={20} />
          {label} not available
        </>
      ) : (
        (icon ?? 'Loading…')
      )}
    </div>
  )
}

// ---- Location / contact cards. The body is the text crmbackend builds in inbox/inboundContent.js:
//   location: "📍 <name>\n<address>\nhttps://maps.google.com/?q=<lat>,<lng>"
//   contacts: "👤 <name>\n<phone>\n<email>…", one block per contact, blocks separated by a blank line

const MAP_LINK = /^https:\/\/maps\.google\.com\/\?q=[-\d.]+,[-\d.]+$/

function LocationCard({ body }: { body: string }) {
  const lines = body.split('\n').map((l) => l.trim()).filter(Boolean)
  const link = lines.find((l) => MAP_LINK.test(l)) ?? null
  const text = lines.filter((l) => l !== link)
  const name = (text[0] ?? '').replace(/^📍\s*/, '') || 'Location'
  const address = text.slice(1).join(', ')
  return (
    <div className="mb-1 flex items-start gap-2.5 rounded-lg bg-[var(--surface-hover)] px-2.5 py-2">
      <MapPin size={20} className="mt-0.5 shrink-0 text-[var(--error)]" />
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-medium leading-snug">{name}</span>
        {address && <span className="mt-0.5 block text-[12px] leading-snug text-[var(--text-muted)]">{address}</span>}
        {link && (
          <a href={link} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[12.5px] font-medium text-[var(--accent-strong)]">
            <ExternalLink size={13} /> Open in Google Maps
          </a>
        )}
      </span>
    </div>
  )
}

function ContactCards({ body }: { body: string }) {
  const { show } = useToast()
  const contacts = body
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean)
      const rest = lines.slice(1)
      return {
        name: (lines[0] ?? '').replace(/^👤\s*/, '') || 'Contact',
        phones: rest.filter((l) => !l.includes('@')),
        emails: rest.filter((l) => l.includes('@')),
      }
    })
    .filter((c) => c.name || c.phones.length)

  async function copy(phone: string) {
    try {
      await navigator.clipboard.writeText(phone)
      show({ title: 'Number copied' })
    } catch {
      show({ title: 'Could not copy the number', tone: 'error' })
    }
  }

  return (
    <div className="mb-1 space-y-1.5">
      {contacts.map((c, i) => (
        <div key={i} className="rounded-lg bg-[var(--surface-hover)] px-2.5 py-2">
          <div className="flex items-center gap-2.5">
            <UserRound size={20} className="shrink-0 text-[var(--accent-strong)]" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-medium">{c.name}</span>
              {c.phones.map((p) => (
                <span key={p} className="block text-[12px] tabular-nums text-[var(--text-muted)]">
                  {p}
                </span>
              ))}
              {c.emails.map((e) => (
                <span key={e} className="block truncate text-[12px] text-[var(--text-muted)]">
                  {e}
                </span>
              ))}
            </span>
          </div>
          {c.phones[0] && (
            <div className="mt-1.5 flex gap-1.5 border-t border-[var(--border)] pt-1.5">
              <a
                href={`tel:${c.phones[0].replace(/[^\d+]/g, '')}`}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-md py-1 text-[12.5px] font-medium text-[var(--accent-strong)]"
              >
                <Phone size={13} /> Call
              </a>
              <button
                type="button"
                onClick={() => copy(c.phones[0])}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-md py-1 text-[12.5px] font-medium text-[var(--accent-strong)]"
              >
                <Copy size={13} /> Copy number
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

// ---- Reactions ----

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏']

/** 🙂 button beside a customer's message: pick an emoji; picking your current one removes it. */
function ReactionPicker({ current, onPick }: { current: string | null; onPick: (emoji: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative shrink-0 self-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="React to this message"
        title="React"
        className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] opacity-35 hover:bg-[var(--surface-hover)] hover:opacity-100"
      >
        <SmilePlus size={14} />
      </button>
      {open && (
        <>
          {/* Tap anywhere else to close (phones have no hover). */}
          <button type="button" aria-label="Close" className="fixed inset-0 z-10 cursor-default" onClick={() => setOpen(false)} />
          <div className="absolute bottom-full left-0 z-20 mb-1 flex gap-0.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-1.5 py-1 shadow-lg">
            {QUICK_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  onPick(emoji === current ? '' : emoji)
                  setOpen(false)
                }}
                title={emoji === current ? 'Remove reaction' : undefined}
                className={cn('flex h-9 w-9 items-center justify-center rounded-full text-[19px]', emoji === current && 'bg-[var(--accent-bg)]')}
              >
                {emoji}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/** `onReact` (only for customer messages while the chat is open) shows the 🙂 reaction button. */
export function MessageBubble({ message, onReact }: { message: ConversationMessage; onReact?: (emoji: string) => void }) {
  const { url: mediaUrl, state: mediaState } = useMessageMediaUrl(message)
  const mediaUnavailable = mediaState === 'none' || mediaState === 'failed'
  const out = message.direction === 'out'
  const hasReaction = Boolean(message.reaction || message.staffReaction)
  const isCard = message.kind === 'location' || message.kind === 'contact'

  // WhatsApp-style layout: a bubble that starts with an image / video / voice note / file has a thin
  // 4px frame around it; text sits close to the edge and the time tucks in at the end of the last line.
  // A template / interactive message can carry its image, video or file in the header.
  const headerType = message.interactive?.header?.type
  const hasHeaderMedia = (headerType === 'image' || headerType === 'video' || headerType === 'document') && !!message.mediaUrl
  const mediaKind = hasHeaderMedia ? headerType : message.kind
  const isMedia = mediaKind === 'image' || mediaKind === 'video' || mediaKind === 'audio' || mediaKind === 'document'
  // Footer text and buttons sit under the body, so the time can't tuck into the text's last line.
  const hasTrailing = Boolean(message.interactive?.footer?.text || message.interactive?.action)
  const showBody = Boolean(message.body) && !isCard
  const timeInline = showBody && !hasTrailing
  // An image with nothing under it carries its time on the picture itself.
  const timeOnImage = mediaKind === 'image' && !!mediaUrl && !showBody && !hasTrailing && !message.interactive?.header?.text
  const meta = (className?: string) => (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap text-[10.5px] leading-none', className)}>
      {formatClock(message.timestamp)}
      {out && <StatusTick status={message.status} />}
    </span>
  )

  return (
    <div className={cn('flex items-center gap-1', out ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'relative rounded-xl text-[14.5px] shadow-[0_1px_1px_rgba(15,11,31,0.14)]',
          isMedia ? 'w-[280px] max-w-[82%] p-1' : 'max-w-[82%] px-3 py-2',
          hasReaction && 'mb-3',
          out
            ? 'rounded-tr-none bg-[color-mix(in_srgb,var(--accent)_18%,var(--surface))] text-[var(--text-h)]'
            : 'rounded-tl-none bg-[var(--surface)] text-[var(--text-h)]',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'absolute top-0 h-2.5 w-2',
            out
              ? '-right-2 bg-[color-mix(in_srgb,var(--accent)_18%,var(--surface))] [clip-path:polygon(0_0,100%_0,0_100%)]'
              : '-left-2 bg-[var(--surface)] [clip-path:polygon(0_0,100%_0,100%_100%)]',
          )}
        />
        {out && message.sentByAi && (
          <div className={'mb-1 flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-strong)]'}>
            <Bot size={12} />
            AI agent
          </div>
        )}

        {message.kind === 'template' && (
          <div className={'mb-1 flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-strong)]'}>
            <LayoutTemplate size={12} />
            Template
          </div>
        )}

        {mediaKind === 'image' &&
          (mediaUrl ? (
            <div className="relative overflow-hidden rounded-xl">
              <img src={mediaUrl} alt="" className="block max-h-64 w-full object-cover" />
              {timeOnImage && (
                <span className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-end bg-gradient-to-t from-black/50 to-transparent px-1.5 pb-1 pt-4 text-white [&_svg]:text-white">
                  {meta()}
                </span>
              )}
            </div>
          ) : (
            <MediaPlaceholder state={mediaState} label="Image" />
          ))}

        {mediaKind === 'video' &&
          (mediaUrl ? (
            <video src={mediaUrl} controls className="block max-h-64 w-full rounded-xl bg-black" />
          ) : (
            <MediaPlaceholder state={mediaState} label="Video" icon={<Video size={22} />} />
          ))}

        {message.kind === 'audio' &&
          (mediaUrl ? (
            <audio src={mediaUrl} controls className="block h-11 w-full" />
          ) : (
            <div className="flex items-center gap-2 rounded-xl bg-[var(--surface-hover)] px-2.5 py-2 text-[12.5px] text-[var(--text-muted)]">
              <Music size={16} /> {mediaUnavailable ? 'Voice note not available' : 'Loading…'}
            </div>
          ))}

        {mediaKind === 'document' && (
          <a
            href={mediaUrl ?? undefined}
            download={message.mediaFilename ?? undefined}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 rounded-xl bg-[var(--surface-hover)] px-2.5 py-2"
          >
            <FileText size={18} className="shrink-0 text-[var(--accent-strong)]" />
            <span className="min-w-0 flex-1 truncate text-[13px]">{message.mediaFilename || 'Document'}</span>
            {mediaUrl ? (
              <Download size={14} className="shrink-0 text-[var(--text-muted)]" />
            ) : (
              <span className="shrink-0 text-[11px] text-[var(--text-muted)]">{mediaUnavailable ? 'Not available' : 'Loading…'}</span>
            )}
          </a>
        )}

        {message.kind === 'location' && <LocationCard body={message.body} />}
        {message.kind === 'contact' && <ContactCards body={message.body} />}

        {message.kind === 'unsupported' && (
          <div
            className="flex items-center gap-2.5 pr-12"
            title="WhatsApp Business can't show this kind of message (for example a view-once photo, poll or event). Open WhatsApp on the phone to see it."
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface-hover)] text-[var(--text-muted)]">
              <EyeOff size={15} />
            </span>
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold text-[var(--text-h)]">Can't show this message</span>
              <span className="block text-[11.5px] text-[var(--text-muted)]">View-once, poll or event — open WhatsApp on the phone</span>
            </span>
          </div>
        )}

        {!timeOnImage && (
          <div className={cn(isMedia && 'px-1.5 pb-0.5 pt-1')}>
            {message.interactive?.header?.text && <p className="mb-1 whitespace-pre-wrap break-words font-semibold leading-[1.35]">{message.interactive.header.text}</p>}
            {showBody && (
              <p className="whitespace-pre-wrap break-words leading-[1.4]">
                {message.body}
                {/* Hidden copy of the time reserves room at the end of the last line for the real one. */}
                {timeInline && meta('invisible ml-2 align-bottom')}
              </p>
            )}
            {message.interactive?.footer?.text && (
              <p className={'mt-1 whitespace-pre-wrap break-words text-[12px] text-[var(--text-muted)]'}>{message.interactive.footer.text}</p>
            )}
            {message.interactive && <InteractiveActions interactive={message.interactive} />}
            {timeInline ? (
              meta('absolute bottom-1.5 right-3 text-[var(--text-muted)]')
            ) : (
              <div className={cn('mt-0.5 flex justify-end text-[var(--text-muted)]', message.kind === 'unsupported' && '-mt-3', hasTrailing && 'mt-1')}>{meta()}</div>
            )}
          </div>
        )}

        {/* Reactions (the customer's and ours), pinned to the bubble's bottom edge like WhatsApp. */}
        {hasReaction && (
          <span
            title={[message.reaction && `Customer: ${message.reaction}`, message.staffReaction && `You: ${message.staffReaction}`].filter(Boolean).join(' · ')}
            className={cn(
              'absolute -bottom-3 flex h-6 min-w-6 items-center justify-center gap-0.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-1 text-[14px] leading-none shadow-sm',
              out ? 'right-2' : 'left-2',
            )}
          >
            {message.reaction}
            {message.staffReaction && message.staffReaction !== message.reaction && message.staffReaction}
          </span>
        )}
      </div>

      {onReact && <ReactionPicker current={message.staffReaction ?? null} onPick={onReact} />}
    </div>
  )
}

// The buttons WhatsApp draws under an interactive / template message: a link button, up to three
// reply buttons, or the opener of a list. A list opener shows the menu that was sent (read-only:
// only the customer can pick from it, on WhatsApp).
function InteractiveActions({ interactive }: { interactive: NonNullable<ConversationMessage['interactive']> }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const action = interactive.action
  const rows: { key: string; label: string; icon?: 'link' | 'list'; href?: string }[] = []
  if (action?.parameters?.display_text) {
    rows.push({ key: 'cta', label: action.parameters.display_text, icon: 'link', href: action.parameters.url })
  } else if (action?.buttons?.length) {
    action.buttons.forEach((b, i) => rows.push({ key: `b${i}`, label: b.reply?.title ?? '' }))
  } else if (action?.button) {
    rows.push({ key: 'list', label: action.button, icon: 'list' })
  }
  if (rows.length === 0) return null
  const cls = 'flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--surface-hover)] px-2 py-2 text-center text-[13.5px] font-semibold text-[var(--accent-strong)]'
  return (
    <div className="mt-2 space-y-1.5">
      {rows.map((r) => {
        const content = (
          <>
            {r.icon === 'link' && <ExternalLink size={14} className="shrink-0" />}
            {r.icon === 'list' && <List size={14} className="shrink-0" />}
            <span className="min-w-0 break-words">{r.label}</span>
          </>
        )
        if (r.href) {
          return (
            <a key={r.key} href={r.href} target="_blank" rel="noreferrer" className={cls}>
              {content}
            </a>
          )
        }
        if (r.icon === 'list') {
          return (
            <button key={r.key} type="button" onClick={() => setMenuOpen(true)} className={cls}>
              {content}
            </button>
          )
        }
        return (
          <div key={r.key} className={cls}>
            {content}
          </div>
        )
      })}
      {action?.button && <ListMenuDialog open={menuOpen} onClose={() => setMenuOpen(false)} label={action.button} sections={action.sections ?? []} />}
    </div>
  )
}

type ListSections = NonNullable<NonNullable<NonNullable<ConversationMessage['interactive']>['action']>['sections']>

function ListMenuDialog({ open, onClose, label, sections }: { open: boolean; onClose: () => void; label: string; sections: ListSections }) {
  const hasRows = sections.some((s) => s.rows?.length)
  return (
    <Dialog open={open} onClose={onClose} variant="sheet">
      <Dialog.Header>
        <Dialog.Title>{label}</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <Dialog.Body className="space-y-4">
        <p className="text-[12px] text-[var(--text-muted)]">The options the customer saw. Only they can choose one, on WhatsApp — their pick arrives as a reply in this chat.</p>
        {hasRows ? (
          sections.map((s, si) => (
            <div key={si}>
              {s.title && <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--accent-strong)]">{s.title}</p>}
              <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                {(s.rows ?? []).map((row, ri) => (
                  <li key={row.id ?? ri} className="px-3 py-2">
                    <p className="text-[13px] font-medium text-[var(--text-h)]">{row.title}</p>
                    {row.description && <p className="text-[12px] text-[var(--text-muted)]">{row.description}</p>}
                  </li>
                ))}
              </ul>
            </div>
          ))
        ) : (
          <p className="text-[13px] text-[var(--text-muted)]">The menu's options weren't saved with this message.</p>
        )}
      </Dialog.Body>
    </Dialog>
  )
}
