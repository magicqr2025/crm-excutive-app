import { useEffect, useRef, useState } from 'react'
import { uploadTemplateSample } from '@/api/templatesApi'
import { errorText } from '@/features/team/teamUtils'
import { uploadTemplateCopy } from '@/lib/cloudMedia'
import { sampleProblem, type MediaFormat } from './templateDraft'

export interface HeaderSample {
  fileName: string
  status: 'uploading' | 'ready' | 'failed'
  /** WhatsApp's copy, used for approval. */
  handle?: string
  /** Our own copy, saved with the template so later sends can reuse it. */
  mediaUrl?: string
  /** For the preview, from the file on this device. */
  previewUrl?: string
  error?: string
}

/** The header's sample file: sent to WhatsApp as soon as it is picked. */
export function useHeaderSample(botId: string | undefined, businessId: string | null) {
  const [sample, setSample] = useState<HeaderSample | null>(null)
  // A newer pick, or a removal, makes an upload still running irrelevant.
  const run = useRef(0)

  useEffect(
    () => () => {
      if (sample?.previewUrl) URL.revokeObjectURL(sample.previewUrl)
    },
    [sample?.previewUrl],
  )

  function clear() {
    run.current++
    setSample(null)
  }

  async function pick(format: MediaFormat, file: File) {
    if (!botId || !businessId) return
    const mine = ++run.current
    const problem = sampleProblem(format, file)
    if (problem) return setSample({ fileName: file.name, status: 'failed', error: problem })
    const previewUrl = format === 'IMAGE' ? URL.createObjectURL(file) : undefined
    setSample({ fileName: file.name, status: 'uploading', previewUrl })
    // Our own copy is best effort: without it the template is still created.
    const copy = uploadTemplateCopy(businessId, file).catch(() => undefined)
    try {
      const [{ handle }, mediaUrl] = await Promise.all([uploadTemplateSample(botId, file), copy])
      if (mine === run.current) setSample({ fileName: file.name, status: 'ready', previewUrl, handle, mediaUrl })
    } catch (e) {
      if (mine === run.current) setSample({ fileName: file.name, status: 'failed', previewUrl, error: errorText(e) })
    }
  }

  return { sample, pick, clear }
}
