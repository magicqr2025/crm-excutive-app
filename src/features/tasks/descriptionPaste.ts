// Turns what was copied from a web page or document into the same plain-text marks WhatsApp uses, so bold and
// lists survive the paste. Only text is read out of the HTML; nothing from it is ever put on the page.

const BLOCKS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TR', 'BLOCKQUOTE', 'SECTION', 'ARTICLE', 'UL', 'OL', 'TABLE', 'PRE'])

/** Wraps the text in a mark, keeping any spaces around it outside. */
function mark(text: string, sign: string): string {
  const inner = text.trim()
  if (!inner || inner.includes('\n')) return text
  return text.replace(inner, () => `${sign}${inner}${sign}`)
}

function walk(node: Node, depth: number): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? '').replace(/\s+/g, ' ')
  if (!(node instanceof HTMLElement)) return ''
  const tag = node.tagName
  if (tag === 'BR') return '\n'
  if (tag === 'STYLE' || tag === 'SCRIPT') return ''

  if (tag === 'UL' || tag === 'OL') {
    let number = Number(node.getAttribute('start') ?? 1)
    const items = [...node.children].map((child) => {
      if (child.tagName !== 'LI') return walk(child, depth + 1).trim()
      const text = walk(child, depth + 1).replace(/\n{2,}/g, '\n').trim()
      return `${'  '.repeat(depth)}${tag === 'OL' ? `${number++}.` : '-'} ${text}`
    })
    return `\n${items.filter(Boolean).join('\n')}\n`
  }

  const text = [...node.childNodes].map((child) => walk(child, depth)).join('')
  // Some editors wrap a whole copy in <b style="font-weight:normal">, which is not bold.
  const weight = node.style.fontWeight
  if (((tag === 'B' || tag === 'STRONG') && weight !== 'normal' && weight !== '400') || weight === 'bold' || Number(weight) >= 600) return mark(text, '*')
  if (tag === 'I' || tag === 'EM' || node.style.fontStyle === 'italic') return mark(text, '_')
  return BLOCKS.has(tag) ? `\n${text}\n` : text
}

export function htmlToMarkedText(html: string): string {
  const body = new DOMParser().parseFromString(html, 'text/html').body
  return walk(body, 0)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+(?![ \t]*(?:-|\d+\.) )/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
