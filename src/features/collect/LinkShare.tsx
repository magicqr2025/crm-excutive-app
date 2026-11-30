import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Check, Copy, ExternalLink, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'
import { useToast } from '@/components/ui/useToast'
import { copyText, shareLink } from '@/lib/share'
import { chipClass } from '@/features/reports/reportStyles'
import { inr } from './paymentLinkText'
import type { PayQr } from './usePayQr'

/** A payment page's QR code and address, with copy, WhatsApp, share and preview. With payQr, also a QR that pays the amount. */
export function LinkShare({ url, message, whatsappNumber, payQr }: { url: string; message: string; whatsappNumber?: string | null; payQr?: PayQr | null }) {
  const { show } = useToast()
  const [copied, setCopied] = useState(false)
  const [paying, setPaying] = useState(false)
  const showPay = paying && Boolean(payQr)

  async function copy() {
    if (await copyText(url)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } else {
      show({ title: 'Could not copy. Select the link and copy it by hand.', tone: 'error' })
    }
  }

  async function share() {
    const result = await shareLink({ title: 'Payment link', text: message, url })
    if (result === 'copied') show({ title: 'Link copied', tone: 'success' })
    if (result === 'failed') show({ title: 'Could not share the link', tone: 'error' })
  }

  return (
    <div className="space-y-3">
      {payQr && (
        <div className="flex justify-center gap-1.5" role="group" aria-label="Which QR to show">
          <button type="button" aria-pressed={!showPay} onClick={() => setPaying(false)} className={chipClass(!showPay)}>
            Link QR
          </button>
          <button type="button" aria-pressed={showPay} onClick={() => setPaying(true)} className={chipClass(showPay)}>
            Pay {inr(payQr.amount)} QR
          </button>
        </div>
      )}
      <div className="mx-auto w-fit rounded-xl bg-white p-3 ring-1 ring-[var(--border)]">
        {showPay && payQr ? (
          // Bigger than the link QR: the customer scans it off this screen.
          <QRCodeSVG value={payQr.uri} size={220} title={`UPI QR to pay ${inr(payQr.amount)}`} />
        ) : (
          <QRCodeSVG value={url} size={148} title="QR code that opens the payment page" />
        )}
      </div>
      {showPay && payQr && (
        <div className="space-y-2 text-center">
          <p className="text-[13px] text-[var(--text)]">
            Scan with a UPI app to pay <span className="font-semibold">{inr(payQr.amount)}</span> to <span className="break-all font-semibold">{payQr.upiId}</span>
          </p>
          <p className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3 py-2 text-left text-[12.5px] text-[var(--warning)]">
            Paying with this QR doesn't update the CRM. Check the money has arrived. Then ask the customer to open the link below and send the reference, without paying again.
          </p>
        </div>
      )}
      <div className="flex items-center gap-2">
        <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Payment link" />
        <Button variant="secondary" className="h-10 w-10 shrink-0 justify-center p-0" onClick={copy} aria-label="Copy link">
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {/* Without a number, WhatsApp asks who to send it to. */}
        <a
          href={`https://wa.me/${whatsappNumber ?? ''}?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#25D366] px-4 text-[14px] font-semibold text-white hover:brightness-95"
        >
          <WhatsAppIcon size={17} /> WhatsApp
        </a>
        <button type="button" onClick={share} className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-[var(--border)] px-4 text-[14px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)]">
          <Share2 size={16} /> Share
        </button>
      </div>
      <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-1 py-1 text-[13px] text-[var(--text-muted)] hover:text-[var(--accent-strong)]">
        Open the page <ExternalLink size={13} />
      </a>
    </div>
  )
}
