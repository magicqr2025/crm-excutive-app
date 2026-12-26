import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Minus, Plus, X } from 'lucide-react'

const MIN = 1
const MAX = 5
const clamp = (n: number) => Math.min(MAX, Math.max(MIN, n))
const distance = (t: React.TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)

/**
 * A screenshot shown large, over the page. Zoom with two fingers, a tap on the picture, or − / +; drag to move around
 * while zoomed. ✕ or Escape closes.
 */
export function ImageViewer({ src, name, onClose }: { src: string; name: string; onClose: () => void }) {
  const img = useRef<HTMLImageElement>(null)
  // The picture's width when it just fits the screen; zoom is a multiple of it.
  const [fit, setFit] = useState(0)
  const [zoom, setZoom] = useState(MIN)
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function zoomTo(next: number) {
    if (zoom === MIN && img.current) setFit(img.current.clientWidth)
    setZoom(clamp(next))
  }

  const round = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 disabled:opacity-35'

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={name} className="fixed inset-0 z-[80] flex flex-col bg-black/95">
      <div className="flex shrink-0 items-center gap-3 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
        <p className="min-w-0 flex-1 truncate text-[13px] font-medium">{name}</p>
        <button type="button" onClick={onClose} aria-label="Close" className={round}>
          <X size={20} />
        </button>
      </div>
      {/* The browser may only scroll here, so two fingers are left for our zoom. */}
      <div
        className="flex min-h-0 flex-1 overflow-auto [touch-action:pan-x_pan-y]"
        onTouchStart={(e) => {
          if (e.touches.length === 2) pinch.current = { distance: distance(e.touches), zoom }
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 2 && pinch.current) zoomTo(pinch.current.zoom * (distance(e.touches) / pinch.current.distance))
        }}
        onTouchEnd={() => (pinch.current = null)}
      >
        <img
          ref={img}
          src={src}
          alt={name}
          onClick={() => zoomTo(zoom > MIN ? MIN : 2.5)}
          style={zoom > MIN ? { width: fit * zoom, maxWidth: 'none' } : undefined}
          className={zoom > MIN ? 'm-auto h-auto shrink-0 cursor-zoom-out' : 'm-auto max-h-full max-w-full cursor-zoom-in object-contain'}
        />
      </div>
      <div className="flex shrink-0 items-center justify-center gap-4 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 text-white">
        <button type="button" onClick={() => zoomTo(zoom - 0.5)} disabled={zoom <= MIN} aria-label="Zoom out" className={round}>
          <Minus size={20} />
        </button>
        <span className="w-14 text-center text-[13px] font-semibold tabular-nums">{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={() => zoomTo(zoom + 0.5)} disabled={zoom >= MAX} aria-label="Zoom in" className={round}>
          <Plus size={20} />
        </button>
      </div>
    </div>,
    document.body,
  )
}
