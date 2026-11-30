import { FileText, Image as ImageIcon, Video, type LucideIcon } from 'lucide-react'
import type { MessageTemplate } from '@/api/templatesApi'
import { templateButtons } from './templateButtons'

const MEDIA_ICONS: Record<string, LucideIcon> = { Image: ImageIcon, Video, Document: FileText }

/** Slots like {{1}} stand out, so it is clear they are filled in when sending. */
function Body({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\{\{\s*\w+\s*\}\})/g).map((part, i) =>
        /^\{\{.*\}\}$/.test(part) ? (
          <span key={i} className="rounded bg-white/80 px-1 font-mono text-[12px]">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  )
}

/** How the message looks in WhatsApp. Its colours are WhatsApp's own, in light and dark mode alike. */
export function TemplatePreview({ template }: { template: MessageTemplate }) {
  const MediaIcon = template.headerType ? MEDIA_ICONS[template.headerType] : undefined
  return (
    <div className="rounded-2xl bg-[#ECE5DD] p-3">
      <div className="ml-auto w-full max-w-[320px] overflow-hidden rounded-xl rounded-tr-none shadow-sm">
        {MediaIcon &&
          (template.headerMediaUrl && template.headerType === 'Image' ? (
            <img src={template.headerMediaUrl} alt="Header" className="max-h-48 w-full bg-[#e5e5e5] object-cover" />
          ) : (
            <div className="flex h-20 flex-col items-center justify-center gap-1 bg-[#e5e5e5] text-[#6b7280]">
              <MediaIcon size={22} aria-hidden />
              <span className="text-[11px]">{template.headerType}</span>
            </div>
          ))}
        <div className="bg-[#DCF8C6] px-3 py-2.5 text-[13.5px] leading-relaxed text-[#1f2937]">
          {template.headerType === 'Text' && template.headerText && <p className="mb-1 break-words font-semibold">{template.headerText}</p>}
          <p className="whitespace-pre-wrap break-words">
            <Body text={template.body} />
          </p>
          {template.footerText && <p className="mt-1 break-words text-[11.5px] text-[#6b7280]">{template.footerText}</p>}
        </div>
        {templateButtons(template).map((button) => (
          <div key={button.id} className="mt-[3px] break-words bg-white px-3 py-2 text-center text-[13px] font-medium text-[#00A884]">
            {button.text}
          </div>
        ))}
      </div>
    </div>
  )
}
