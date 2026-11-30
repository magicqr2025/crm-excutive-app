import { Copy, Globe, Phone, Reply, type LucideIcon } from 'lucide-react'
import type { MetaTemplateButton } from '@/api/templatesApi'

// Meta's rules for template buttons (template components docs). The backend's
// crmbackend/src/modules/meta/templateButtons.js checks the same — keep in step. Copied from orm-whatsapp's templateButtons.ts.
export const BUTTON_TEXT_MAX = 25
export const MAX_BUTTONS = 10
export const CODE_MAX = 20
const URL_MAX = 2000
const PHONE_MAX = 20

export type TemplateButtonType = MetaTemplateButton['type']

export interface DraftButton {
  id: string
  type: TemplateButtonType
  text: string
  url: string
  example: string
  phoneNumber: string
  code: string
}

export const TYPES: Record<TemplateButtonType, { label: string; addLabel: string; limit: number; icon: LucideIcon }> = {
  QUICK_REPLY: { label: 'Quick Reply', addLabel: 'Quick Reply', limit: 10, icon: Reply },
  URL: { label: 'Visit website', addLabel: 'Visit website', limit: 2, icon: Globe },
  PHONE_NUMBER: { label: 'Call phone number', addLabel: 'Call phone number', limit: 1, icon: Phone },
  COPY_CODE: { label: 'Copy offer code', addLabel: 'Copy code', limit: 1, icon: Copy },
}
export const ADD_ORDER: TemplateButtonType[] = ['QUICK_REPLY', 'URL', 'PHONE_NUMBER', 'COPY_CODE']

const URL_VARIABLE = /\{\{\s*\d+\s*\}\}/g
export const urlHasVariable = (url: string) => (url.match(URL_VARIABLE) ?? []).length > 0
const cleanPhone = (phone: string) => phone.replace(/[\s()-]/g, '')

type FieldErrors = Partial<Record<'text' | 'url' | 'example' | 'phoneNumber' | 'code', string>>

export interface ButtonErrors {
  /** Per button id. */
  fields: Record<string, FieldErrors>
  /** Rules about the whole set (order, duplicates, limits). */
  general: string[]
  any: boolean
}

/** Every problem Meta would reject the template for. Empty-field errors are only listed once `submitted`, but always count in `any`. */
export function validateButtons(buttons: DraftButton[], submitted: boolean): ButtonErrors {
  const fields: Record<string, FieldErrors> = {}
  const general: string[] = []
  let any = false
  const required = (msg: string) => {
    any = true
    return submitted ? msg : undefined
  }
  const problem = (msg: string) => {
    any = true
    return msg
  }

  for (const b of buttons) {
    const e: FieldErrors = {}
    if (b.type !== 'COPY_CODE') {
      if (!b.text.trim()) e.text = required('Enter the button text')
      else if (b.text.trim().length > BUTTON_TEXT_MAX) e.text = problem(`Max ${BUTTON_TEXT_MAX} characters — remove ${b.text.trim().length - BUTTON_TEXT_MAX}`)
    }
    if (b.type === 'URL') {
      const url = b.url.trim()
      const vars = url.match(URL_VARIABLE) ?? []
      if (!url) e.url = required('Enter the link')
      else if (url.length > URL_MAX) e.url = problem(`Max ${URL_MAX} characters`)
      else if (!/^https?:\/\/\S+$/i.test(url.replace(URL_VARIABLE, 'x'))) e.url = problem('Enter a full link starting with https://')
      else if (vars.length > 1) e.url = problem('A link can have only one variable')
      else if (vars.length === 1 && !/\{\{\s*1\s*\}\}$/.test(url)) e.url = problem('The variable must be {{1}} at the very end of the link')
      if (vars.length === 1 && !b.example.trim()) e.example = required('Give an example value — WhatsApp needs it to review the template')
    }
    if (b.type === 'PHONE_NUMBER') {
      const phone = cleanPhone(b.phoneNumber)
      if (!phone) e.phoneNumber = required('Enter the phone number')
      else if (phone.length > PHONE_MAX) e.phoneNumber = problem(`Max ${PHONE_MAX} characters`)
      else if (!/^\+\d{6,19}$/.test(phone)) e.phoneNumber = problem('Add the country code, e.g. +919876543210')
    }
    if (b.type === 'COPY_CODE') {
      if (!b.code.trim()) e.code = required('Enter the offer code')
      else if (b.code.trim().length > CODE_MAX) e.code = problem(`Max ${CODE_MAX} characters`)
    }
    fields[b.id] = e
  }

  if (buttons.length > MAX_BUTTONS) general.push(problem(`A template can have at most ${MAX_BUTTONS} buttons — remove ${buttons.length - MAX_BUTTONS}`))
  for (const type of ADD_ORDER) {
    const count = buttons.filter((b) => b.type === type).length
    if (count > TYPES[type].limit) general.push(problem(`Only ${TYPES[type].limit} “${TYPES[type].label}” button${TYPES[type].limit === 1 ? '' : 's'} allowed`))
  }
  // Quick replies must form one group: QR,QR,URL or URL,QR,QR — never QR,URL,QR.
  let groups = 0
  let prev: boolean | null = null
  for (const b of buttons) {
    const isQr = b.type === 'QUICK_REPLY'
    if (prev === null || isQr !== prev) groups++
    prev = isQr
  }
  if (groups > 2) general.push(problem('Keep all Quick Reply buttons together — move them above or below the other buttons'))
  const texts = buttons.filter((b) => b.type !== 'COPY_CODE' && b.text.trim()).map((b) => b.text.trim().toLowerCase())
  if (new Set(texts).size !== texts.length) general.push(problem('Each button needs different text'))

  return { fields, general, any }
}

export function toMetaButtons(buttons: DraftButton[]): MetaTemplateButton[] {
  return buttons.map((b) => {
    if (b.type === 'QUICK_REPLY') return { type: 'QUICK_REPLY', text: b.text.trim() }
    if (b.type === 'PHONE_NUMBER') return { type: 'PHONE_NUMBER', text: b.text.trim(), phoneNumber: cleanPhone(b.phoneNumber) }
    if (b.type === 'COPY_CODE') return { type: 'COPY_CODE', example: b.code.trim() }
    return { type: 'URL', text: b.text.trim(), url: b.url.trim(), example: urlHasVariable(b.url) ? b.example.trim() : undefined }
  })
}

/** What the phone preview shows: with more than 3 buttons WhatsApp shows 2 plus “See all options”. */
export function previewButtons(buttons: DraftButton[]): { id: string; text: string }[] {
  const all = buttons.map((b) => ({
    id: b.id,
    text: b.type === 'COPY_CODE' ? 'Copy offer code' : b.text.trim() || TYPES[b.type].label,
  }))
  return all.length > 3 ? [...all.slice(0, 2), { id: 'see-all', text: '☰ See all options' }] : all
}

