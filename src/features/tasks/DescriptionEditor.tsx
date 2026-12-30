import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react'
import { Bold, Italic, List, ListOrdered } from 'lucide-react'
import { htmlToMarkedText } from './descriptionPaste'
import { FormattedText } from './FormattedText'

interface DescriptionEditorProps {
  value: string
  onChange: (value: string) => void
  maxLength: number
}

const LIST_LINE = /^(\s*)(?:([-•*])|(\d+)([.)])) +/

/**
 * A description written the way a WhatsApp message is. It stays plain text, so it reads well everywhere the
 * task is shown.
 */
export function DescriptionEditor({ value, onChange, maxLength }: DescriptionEditorProps) {
  const box = useRef<HTMLTextAreaElement>(null)

  /** Replaces a stretch of the text the way typing would, so Undo still works. */
  function replace(start: number, end: number, text: string) {
    const el = box.current
    if (!el) return
    el.focus()
    el.setSelectionRange(start, end)
    const fits = text.slice(0, Math.max(0, maxLength - (el.value.length - (end - start))))
    if (!document.execCommand('insertText', false, fits)) {
      el.setRangeText(fits, start, end, 'end')
      onChange(el.value)
    }
  }

  function wrap(sign: string) {
    const el = box.current
    if (!el) return
    const { selectionStart: start, selectionEnd: end } = el
    const chosen = el.value.slice(start, end)
    replace(start, end, `${sign}${chosen}${sign}`)
    // With nothing chosen, the cursor waits between the two marks.
    if (!chosen) el.setSelectionRange(start + 1, start + 1)
  }

  /** Puts a bullet or a number in front of every chosen line, or takes them off again. */
  function list(numbered: boolean) {
    const el = box.current
    if (!el) return
    const start = el.value.lastIndexOf('\n', el.selectionStart - 1) + 1
    const after = el.value.indexOf('\n', el.selectionEnd)
    const end = after < 0 ? el.value.length : after
    const lines = el.value.slice(start, end).split('\n')
    const already = lines.every((l) => (numbered ? /^\s*\d+[.)] / : /^\s*[-•*] /).test(l))
    replace(start, end, lines.map((l, i) => (already ? l.replace(LIST_LINE, '') : `${numbered ? `${i + 1}.` : '-'} ${l.replace(LIST_LINE, '')}`)).join('\n'))
  }

  // Enter carries a list on to the next line; Enter on an empty point ends the list.
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    const el = e.currentTarget
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || el.selectionStart !== el.selectionEnd) return
    const start = el.value.lastIndexOf('\n', el.selectionStart - 1) + 1
    const line = el.value.slice(start, el.selectionStart)
    const found = LIST_LINE.exec(line)
    if (!found) return
    e.preventDefault()
    if (line.length === found[0].length) return replace(start, el.selectionStart, '')
    const [, indent, bullet, number, dot] = found
    replace(el.selectionStart, el.selectionStart, `\n${indent}${bullet ?? `${Number(number) + 1}${dot}`} `)
  }

  // Copied formatting arrives as HTML; plain copies are left to the browser, which keeps their lines as they are.
  function onPaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const html = e.clipboardData.getData('text/html')
    if (!/<(li|b|strong|em|i)[\s>]|font-weight/i.test(html)) return
    const text = htmlToMarkedText(html)
    if (!text) return
    e.preventDefault()
    replace(e.currentTarget.selectionStart, e.currentTarget.selectionEnd, text)
  }

  const tools = [
    { label: 'Bold', icon: Bold, run: () => wrap('*') },
    { label: 'Italic', icon: Italic, run: () => wrap('_') },
    { label: 'Bullet points', icon: List, run: () => list(false) },
    { label: 'Numbered list', icon: ListOrdered, run: () => list(true) },
  ]
  const formatted = /[*_~]\S|^\s*(?:[-•]|\d+[.)]) /m.test(value)

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] focus-within:border-[var(--accent)]">
        <div className="flex gap-1 border-b border-[var(--border)] px-2 py-1">
          {tools.map(({ label, icon: Icon, run }) => (
            <button
              key={label}
              type="button"
              title={label}
              aria-label={label}
              // Keeps the cursor and selection in the text.
              onMouseDown={(e) => e.preventDefault()}
              onClick={run}
              className="flex h-9 w-10 items-center justify-center rounded-lg text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
            >
              <Icon size={17} />
            </button>
          ))}
        </div>
        <textarea
          ref={box}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          maxLength={maxLength}
          rows={6}
          aria-label="Description"
          placeholder="Write the details. Paste points or lists as they are."
          className="block max-h-96 min-h-[140px] w-full resize-none bg-transparent px-3.5 py-3 text-[14px] leading-relaxed text-[var(--text-h)] outline-none [field-sizing:content] placeholder:text-[var(--text-muted)]"
        />
      </div>
      {formatted && (
        <div className="rounded-2xl bg-[var(--surface-hover)] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[var(--text-h)]">
          <p className="mb-1 text-[11.5px] font-semibold text-[var(--text-muted)]">Preview</p>
          <FormattedText text={value} />
        </div>
      )}
    </div>
  )
}
