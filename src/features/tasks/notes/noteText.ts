// A project note is stored either as the plain text older notes were written in, or as the rich-text editor's
// HTML. These helpers turn either into what the screens need: HTML for the editor / viewer, plain text for the
// list and for copying, and WhatsApp-formatted text (*bold*, _italic_, ~strike~) for sending.
//
// The "starts like HTML" rule must match the server's (crmbackend tasks.richtext.js, HTML_NOTE_START): the server
// only cleans text that matches it, so anything else must be shown as escaped plain text here.

const HTML_NOTE_START = /^\s*<(p|h[1-6]|ul|ol|div|blockquote|pre|hr)\b/i

export const isHtmlNote = (body: string) => HTML_NOTE_START.test(body)

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** HTML the editor / viewer can load, from either kind of stored body. */
export function noteToHtml(body: string): string {
  if (!body.trim()) return ''
  if (isHtmlNote(body)) return body
  return body
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`)
    .join('')
}

type Format = 'plain' | 'whatsapp'

const isEl = (node: Node): node is HTMLElement => node.nodeType === Node.ELEMENT_NODE

// Keeps the spaces outside the formatting marks, because WhatsApp ignores "* bold *".
function wrapMark(inner: string, mark: string): string {
  const match = inner.match(/^(\s*)([\s\S]*?)(\s*)$/)
  if (!match || !match[2]) return inner
  return `${match[1]}${mark}${match[2]}${mark}${match[3]}`
}

function inline(node: Node, format: Format): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ''
  if (!isEl(node)) return ''
  const tag = node.tagName.toLowerCase()
  if (tag === 'br') return '\n'
  if (tag === 'input' || tag === 'label') return ''
  const inner = Array.from(node.childNodes).map((c) => inline(c, format)).join('')
  if (tag === 'a') {
    const href = node.getAttribute('href') ?? ''
    const text = inner.trim()
    return !text || text === href ? href : href ? `${text} (${href})` : text
  }
  if (format === 'plain') return inner
  switch (tag) {
    case 'b':
      // Google Docs wraps a whole copied selection in <b style="font-weight:normal">; that is not bold.
      if (/font-weight:\s*(normal|[1-5]00)\b/i.test(node.getAttribute('style') ?? '')) return inner
      return wrapMark(inner, '*')
    case 'strong':
      return wrapMark(inner, '*')
    case 'em':
    case 'i':
      return wrapMark(inner, '_')
    case 's':
    case 'del':
      return wrapMark(inner, '~')
    case 'code':
      return wrapMark(inner, '`')
    default:
      return inner
  }
}

function listLines(list: HTMLElement, format: Format, depth: number): string[] {
  const ordered = list.tagName.toLowerCase() === 'ol'
  const checklist = list.getAttribute('data-type') === 'taskList'
  const indent = '  '.repeat(depth)
  const lines: string[] = []
  let n = 1
  for (const item of Array.from(list.children)) {
    if (!isEl(item) || item.tagName.toLowerCase() !== 'li') continue
    const text: string[] = []
    const nested: string[] = []
    for (const child of Array.from(item.childNodes)) {
      if (isEl(child) && /^(ul|ol)$/i.test(child.tagName)) nested.push(...listLines(child, format, depth + 1))
      else {
        const t = inline(child, format).trim()
        if (t) text.push(t)
      }
    }
    const mark = checklist ? (item.getAttribute('data-checked') === 'true' ? '☑ ' : '☐ ') : ordered ? `${n++}. ` : '• '
    lines.push(`${indent}${mark}${text.join(' ')}`, ...nested)
  }
  return lines
}

const BLOCK_TAGS = 'p, div, ul, ol, h1, h2, h3, h4, h5, h6, table, pre, blockquote, hr, section, article'

function blocks(parent: Node, format: Format): string[] {
  const out: string[] = []
  let loose = ''
  const flush = () => {
    if (loose.trim()) out.push(loose.trim())
    loose = ''
  }
  for (const child of Array.from(parent.childNodes)) {
    if (!isEl(child)) {
      loose += inline(child, format)
      continue
    }
    const tag = child.tagName.toLowerCase()
    if (tag === 'p') {
      flush()
      const t = inline(child, format).trim()
      if (t) out.push(t)
    } else if (/^h[1-6]$/.test(tag)) {
      flush()
      const t = inline(child, format).trim()
      if (t) out.push(format === 'whatsapp' ? `*${t}*` : t)
    } else if (tag === 'ul' || tag === 'ol') {
      flush()
      out.push(listLines(child, format, 0).join('\n'))
    } else if (tag === 'blockquote') {
      flush()
      out.push(blocks(child, format).join('\n').split('\n').map((l) => `> ${l}`).join('\n'))
    } else if (tag === 'pre') {
      flush()
      const t = (child.textContent ?? '').trim()
      if (t) out.push(format === 'whatsapp' ? `\`\`\`${t}\`\`\`` : t)
    } else if (tag === 'hr') {
      flush()
      out.push('———')
    } else if (/^(div|section|article|main|header|footer|figure)$/.test(tag)) {
      flush()
      out.push(...blocks(child, format))
    } else if (tag === 'table') {
      // Copied tables (ChatGPT / Claude answers): one line per row, cells split by " | ", header row bold.
      flush()
      const rows = Array.from(child.querySelectorAll('tr')).map((tr) => {
        const cells = Array.from(tr.children).map((cell) => inline(cell, format).trim())
        const line = cells.join(' | ')
        return format === 'whatsapp' && tr.querySelector('th') ? `*${line}*` : line
      })
      if (rows.length) out.push(rows.join('\n'))
    } else if (child.querySelector(BLOCK_TAGS)) {
      // An inline wrapper around paragraphs (Google Docs puts a whole copy inside one <b>/<span>): keep the
      // paragraphs apart instead of running them into one line.
      flush()
      out.push(...blocks(child, format))
    } else {
      loose += inline(child, format)
    }
  }
  flush()
  return out
}

function convert(body: string, format: Format): string {
  if (!body.trim()) return ''
  if (!isHtmlNote(body)) return body.trim()
  const doc = new DOMParser().parseFromString(body, 'text/html')
  return blocks(doc.body, format).join('\n\n')
}

/** The note as plain text (list preview, copy to clipboard). */
export const noteToPlainText = (body: string) => convert(body, 'plain')

/** The note as a WhatsApp message: bold / italic / strike kept as WhatsApp marks, lists as bullets. */
export function noteToWhatsAppText(title: string, body: string): string {
  const text = convert(body, 'whatsapp')
  const heading = title.trim() ? `*${title.trim()}*` : ''
  return [heading, text].filter(Boolean).join('\n\n')
}

/**
 * Copied HTML (a web page, ChatGPT / Claude, Docs, Word) as WhatsApp-formatted text: bold / italic / strike as
 * WhatsApp marks, lists as bullets, headings bold, paragraphs kept apart by a blank line.
 */
export function htmlToWhatsAppText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script, style, meta, title, head').forEach((el) => el.remove())
  // Source-code line breaks / indentation inside the HTML are not real line breaks (except inside <pre>).
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest('pre')) continue
    node.textContent = (node.textContent ?? '').replace(/\s+/g, ' ')
  }
  return blocks(doc.body, 'whatsapp')
    .join('\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** A single line from a note, for tables: whitespace collapsed, cut with an ellipsis. */
export function noteSnippet(body: string, max = 140): string {
  const flat = noteToPlainText(body).replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}
