// Reads a UPI QR out of a picture (a screenshot or a photo, with or without other things around the QR) and
// returns the UPI ID inside it. The picture is decoded here in the browser. Same as orm-whatsapp's upiQr.ts.
import jsQR from 'jsqr'
import { parseUpiText, type UpiQrResult } from './upiText'

const MAX_SIDE = 1600

async function loadPicture(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file)
    } catch {
      /* fall through to <img> */
    }
  }
  const url = URL.createObjectURL(file)
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('That file could not be read as an image.'))
      img.src = url
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

function scan(source: ImageBitmap | HTMLImageElement, scale: number): string | null {
  const width = 'naturalWidth' in source ? source.naturalWidth : source.width
  const height = 'naturalHeight' in source ? source.naturalHeight : source.height
  const fit = Math.min(1, MAX_SIDE / Math.max(width, height)) * scale
  const w = Math.max(40, Math.round(width * fit))
  const h = Math.max(40, Math.round(height * fit))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  context.fillStyle = '#fff'
  context.fillRect(0, 0, w, h)
  context.drawImage(source, 0, 0, w, h)
  const { data } = context.getImageData(0, 0, w, h)
  return jsQR(data, w, h, { inversionAttempts: 'attemptBoth' })?.data ?? null
}

/** The UPI ID in the picture's QR, or null when there is no readable UPI QR. */
export async function readUpiQr(file: File): Promise<UpiQrResult | null> {
  const picture = await loadPicture(file)
  let text: string | null = null
  // A big screenshot can hide a small QR, and a tiny one can blur: try a few sizes.
  for (const scale of [1, 0.6, 0.35, 1.5]) {
    text = scan(picture, scale)
    if (text) break
  }
  if ('close' in picture) picture.close()
  return text ? parseUpiText(text) : null
}
