import type { ReactNode } from 'react'
import { useHeaderTitle } from '@/store/usePageTitleStore'

interface PageHeaderProps {
  title: string
  subtitle?: string
  action?: ReactNode
  /** A back button, before the subtitle. */
  leading?: ReactNode
}

/** Puts the page's name in the top header, and keeps the line under it for the page's own buttons and note. */
export function PageHeader({ title, subtitle, action, leading }: PageHeaderProps) {
  useHeaderTitle(title)
  if (!subtitle && !action && !leading) return null
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--border)] px-3 py-2.5 sm:px-5 md:px-6">
      {leading}
      {/* Two lines on a phone rather than cut off mid-sentence; one line from a tablet up. */}
      <p className="line-clamp-2 min-w-[40%] flex-1 text-[12px] text-[var(--text-muted)] sm:line-clamp-1">{subtitle}</p>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
