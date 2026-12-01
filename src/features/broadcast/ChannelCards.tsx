import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Mail, PhoneCall, Plus } from 'lucide-react'
import { botLabel, type Bot } from '@/api/botsApi'
import type { Campaign } from '@/api/broadcastsApi'
import { fetchEmailTotals, fetchVoiceTotals } from '@/api/channelTotalsApi'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'
import { useAuthStore } from '@/store/useAuthStore'

// The three channel cards of the admin web app's Broadcast Center, with the same figures. Tapping WhatsApp or Email
// shows that list; Voice isn't in this app yet.

interface ChannelView {
  /** The channel's own colour: top bar, icon tile and, for the list on screen, the outline. */
  color: string
  label: string
  blurb: string
  icon: ReactNode
  /** null while checking; 'unknown' when the check failed. */
  connected: boolean | null | 'unknown'
  detail?: string
  stats: { label: string; value: string }[]
  viewing?: boolean
  /** Shows this channel's list; left out while the list isn't in this app. */
  select?: () => void
  /** Starts a new campaign; left out while that screen isn't in this app. */
  create?: () => void
}

export type BroadcastChannel = 'whatsapp' | 'email'

const count = (n: number | undefined) => (n === undefined ? '—' : n.toLocaleString())

interface ChannelCardsProps {
  /** undefined while loading. */
  bot: Bot | undefined
  botsLoaded: boolean
  campaigns: Campaign[] | undefined
  channel: BroadcastChannel
  onChannel: (channel: BroadcastChannel) => void
}

export function ChannelCards({ bot, botsLoaded, campaigns, channel, onChannel }: ChannelCardsProps) {
  const navigate = useNavigate()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const email = useQuery({ queryKey: ['channel-totals', 'email', businessId], queryFn: fetchEmailTotals })
  const voice = useQuery({ queryKey: ['channel-totals', 'voice', businessId], queryFn: fetchVoiceTotals })

  const views: ChannelView[] = [
    {
      color: '#25D366',
      label: 'WhatsApp',
      blurb: 'Template messages to contacts on your business number.',
      icon: <WhatsAppIcon size={22} />,
      connected: !botsLoaded ? null : Boolean(bot?.meta),
      detail: bot ? botLabel(bot) : undefined,
      stats: [
        { label: 'Campaigns', value: botsLoaded && !bot ? '0' : count(campaigns?.length) },
        { label: 'Messages sent', value: botsLoaded && !bot ? '0' : count(campaigns?.reduce((n, c) => n + c.processed, 0)) },
      ],
      viewing: channel === 'whatsapp',
      select: () => onChannel('whatsapp'),
      create: bot?.meta ? () => navigate(`/admin/broadcasts/new?bot=${bot.id}`) : undefined,
    },
    {
      color: '#d97706',
      label: 'Email',
      viewing: channel === 'email',
      select: () => onChannel('email'),
      create: email.data?.configured ? () => navigate('/admin/broadcasts/email/new') : undefined,
      blurb: 'Template emails to many leads from your own verified domain.',
      icon: <Mail size={22} />,
      connected: email.data ? email.data.configured : email.isError ? 'unknown' : null,
      stats: [
        { label: 'Bulk sends', value: count(email.data?.sends) },
        { label: 'Emails sent', value: count(email.data?.sent) },
      ],
    },
    {
      color: '#7c3aed',
      label: 'Voice',
      blurb: 'AI voice agents that call your contacts and report back.',
      icon: <PhoneCall size={22} />,
      connected: voice.data ? voice.data.configured : voice.isError ? 'unknown' : null,
      stats: [
        { label: 'Campaigns', value: count(voice.data?.campaigns) },
        { label: 'Calls answered', value: count(voice.data?.answered) },
      ],
    },
  ]

  return (
    // Side by side from a tablet up; on a phone they swipe, so the campaign list stays near the top.
    <div className="scrollbar-thin flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 md:grid md:grid-cols-3 md:overflow-visible md:pb-0" role="group" aria-label="Broadcast channels">
      {views.map((v) => (
        <section
          key={v.label}
          aria-label={v.label}
          className="relative flex w-[82%] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border bg-[var(--surface)] md:w-auto md:min-w-0"
          style={{ borderColor: v.viewing ? v.color : 'var(--border)', boxShadow: v.viewing ? `0 0 0 1px ${v.color}` : undefined }}
        >
          <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: v.color }} />
          <div className="relative flex flex-1 flex-col gap-3 p-3.5 pt-4">
            {/* The whole card body switches the list. */}
            {v.select && !v.viewing && (
              <button type="button" onClick={v.select} aria-label={`Show ${v.label} sends`} className="absolute inset-0 z-10 cursor-pointer rounded-t-2xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]" />
            )}
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: v.color }}>
                {v.icon}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="text-[15px] font-semibold text-[var(--text-h)]">{v.label}</h2>
                  {v.viewing && (
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-h)]" style={{ background: `color-mix(in srgb, ${v.color} 22%, transparent)` }}>
                      Viewing
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[12px] leading-snug text-[var(--text-muted)]">{v.blurb}</p>
              </div>
            </div>
            <p className="flex min-w-0 items-center gap-1.5 text-[12px]">
              {v.connected === null ? (
                <span className="text-[var(--text-muted)]">Checking…</span>
              ) : v.connected === 'unknown' ? (
                <span className="text-[var(--text-muted)]">Couldn't check</span>
              ) : v.connected ? (
                <>
                  <CheckCircle2 size={14} className="shrink-0 text-[var(--success)]" aria-hidden />
                  <span className="shrink-0 font-medium text-[var(--success)]">Connected</span>
                  {v.detail && <span className="truncate text-[var(--text-muted)]">· {v.detail}</span>}
                </>
              ) : (
                <>
                  <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-[var(--warning)]" />
                  <span className="font-medium text-[var(--warning)]">Not set up</span>
                </>
              )}
            </p>
            <dl className="mt-auto grid grid-cols-2 gap-2">
              {v.stats.map((s) => (
                <div key={s.label} className="flex flex-col rounded-lg bg-[var(--surface-hover)] px-3 py-2">
                  <dt className="order-2 mt-1 text-[11.5px] text-[var(--text-muted)]">{s.label}</dt>
                  <dd className="text-[19px] font-semibold leading-none tabular-nums text-[var(--text-h)]">{s.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="border-t border-[var(--border)] p-2.5">
            <button
              type="button"
              disabled={!v.create}
              onClick={v.create}
              className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg px-2 text-center text-[12.5px] font-semibold text-white enabled:hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-55"
              style={{ background: v.color }}
            >
              <Plus size={14} className="shrink-0" aria-hidden /> New {v.label} campaign{v.label === 'Voice' ? ' · coming soon' : ''}
            </button>
          </div>
        </section>
      ))}
    </div>
  )
}
