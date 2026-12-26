import type { MouseEvent } from 'react'

/** A tap anywhere on a card opens it, except on its own buttons and links, or inside a popup it opened. */
export function openCard(e: MouseEvent<HTMLElement>, open: () => void) {
  const target = e.target as HTMLElement
  if (!e.currentTarget.contains(target) || target.closest('a, button, input, textarea')) return
  open()
}
