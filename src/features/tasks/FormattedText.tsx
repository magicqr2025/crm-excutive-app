import type { ReactNode } from 'react'

// Shows text written WhatsApp's way: *bold*, _italic_, ~struck~, "- " points and "1. " numbers, line by line.

const INLINE = /(?<![\w*_~])([*_~])(\S(?:[^\n]*?\S)?)\1(?![\w*_~])/

function inline(text: string): ReactNode {
  const found = INLINE.exec(text)
  if (!found) return text
  const [whole, sign, inner] = found
  const Tag = sign === '*' ? 'strong' : sign === '_' ? 'em' : 's'
  return (
    <>
      {text.slice(0, found.index)}
      <Tag>{inline(inner)}</Tag>
      {inline(text.slice(found.index + whole.length))}
    </>
  )
}

const BULLET = /^(\s*)(?:[-•*]) +(.*)$/
const NUMBER = /^(\s*)(\d+)[.)] +(.*)$/

export function FormattedText({ text }: { text: string }) {
  return (
    <div className="break-words">
      {text.split('\n').map((line, i) => {
        const bullet = BULLET.exec(line)
        const number = NUMBER.exec(line)
        if (bullet || number) {
          const indent = (bullet ?? number)![1].length
          return (
            <p key={i} className="flex gap-2" style={{ paddingLeft: indent * 8 }}>
              <span className="min-w-4 shrink-0 text-right tabular-nums">{bullet ? '•' : `${number![2]}.`}</span>
              <span className="min-w-0 flex-1">{inline(bullet ? bullet[2] : number![3])}</span>
            </p>
          )
        }
        return (
          <p key={i} className="min-h-[1.4em] whitespace-pre-wrap">
            {inline(line)}
          </p>
        )
      })}
    </div>
  )
}
