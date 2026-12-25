// Alert tones from public/: incoming WhatsApp messages, task notifications, and every other notification. Browsers (and the Android webview) keep
// audio blocked until the page has had a tap or key press, so `installToneUnlock` wakes it on the first one.

let ctx: AudioContext | null = null
const tones = new Map<string, Promise<AudioBuffer>>()

function getContext(): AudioContext | null {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

export function installToneUnlock() {
  const events = ['pointerdown', 'keydown', 'touchstart'] as const
  const remove = () => events.forEach((e) => window.removeEventListener(e, unlock))
  const unlock = () => {
    if (getContext()?.state === 'running') remove()
  }
  events.forEach((e) => window.addEventListener(e, unlock, { passive: true }))
  return remove
}

function loadTone(context: AudioContext, file: string) {
  let tone = tones.get(file)
  if (tone) return tone
  tone = fetch(`${import.meta.env.BASE_URL}${file}`)
    .then((res) => {
      if (!res.ok) throw new Error('Tone not found')
      return res.arrayBuffer()
    })
    .then((data) => context.decodeAudioData(data))
    .catch((err) => {
      tones.delete(file) // try again next time
      throw err
    })
  tones.set(file, tone)
  return tone
}

/** Silently skipped if audio is blocked or the file can't be loaded. */
function playTone(file: string) {
  const context = getContext()
  if (!context) return
  loadTone(context, file)
    .then((buffer) => {
      // Still blocked: skip, rather than have it play late on the first tap.
      if (context.state !== 'running') return
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(context.destination)
      source.start()
    })
    .catch(() => {})
}

export const playWhatsappTone = () => playTone('whatsapp_voice_tone.mp3')
export const playTaskTone = () => playTone('task.mp3')
export const playNormalTone = () => playTone('normal_update.mp3')
