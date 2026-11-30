import { useRef, useState } from 'react'
import { useToast } from '@/components/ui/useToast'
import { errorText } from '@/features/team/teamUtils'

type Slot = 'header' | 'custom'

/** Uploads a picked file and hands back what the campaign keeps of it. A newer pick, or a removal, drops the older one. */
export function useCampaignUpload() {
  const { show } = useToast()
  const [uploading, setUploading] = useState(false)
  /** A picked image, shown while it uploads. `slot` says which message it belongs to. */
  const [preview, setPreview] = useState<{ slot: Slot; url: string } | null>(null)
  const run = useRef(0)

  function cancel() {
    run.current++
    setUploading(false)
    setPreview((shown) => {
      if (shown) URL.revokeObjectURL(shown.url)
      return null
    })
  }

  async function upload<T>(file: File, slot: Slot, send: () => Promise<T>, done: (result: T) => void) {
    cancel()
    const mine = run.current
    if (file.type.startsWith('image/')) setPreview({ slot, url: URL.createObjectURL(file) })
    setUploading(true)
    try {
      const result = await send()
      if (mine === run.current) done(result)
    } catch (e) {
      if (mine === run.current) show({ title: errorText(e), tone: 'error' })
    } finally {
      if (mine === run.current) setUploading(false)
    }
  }

  return { uploading, preview, upload, cancel }
}
