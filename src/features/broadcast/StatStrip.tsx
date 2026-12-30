import { Mail, Megaphone, PhoneCall } from 'lucide-react'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'
import type { BroadcastChannel } from './ChannelCards'

const CHANNEL = {
  whatsapp: { color: '#128c4a', icon: <WhatsAppIcon size={20} /> },
  email: { color: '#b45309', icon: <Mail size={19} /> },
  voice: { color: '#7c3aed', icon: <PhoneCall size={19} /> },
}

/** A channel's two totals on a light tint of its own colour. */
export function StatStrip({ channel, totals }: { channel: BroadcastChannel; totals: { label: string; value: string; note?: string }[] }) {
  const { color, icon } = CHANNEL[channel]

  return (
    <dl className="grid grid-cols-2 divide-x divide-[var(--border)] rounded-3xl border border-[var(--border)] py-3.5" style={{ background: `color-mix(in oklab, ${color} 8%, var(--surface))` }}>
      {totals.map((t, i) => (
        <div key={t.label} className="flex min-w-0 items-center gap-3 px-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface)]" style={{ color }} aria-hidden>
            {i === 0 ? icon : <Megaphone size={19} />}
          </span>
          <div className="flex min-w-0 flex-col">
            <dd className="font-mono-num text-[24px] font-semibold leading-tight text-[var(--text-h)]">{t.value}</dd>
            <dt className="text-[12.5px] font-medium leading-tight text-[var(--text-h)]">
              {t.label}
              {t.note && <span className="block text-[11.5px] font-normal text-[var(--text-muted)]">{t.note}</span>}
            </dt>
          </div>
        </div>
      ))}
    </dl>
  )
}
