// Turns a bot flow (the boxes and arrows drawn in the admin web app) into an outline that reads top to bottom.
// Pure on purpose: names that need the server (templates, call purposes) come in through `Lookups`.

export interface FlowRuleLike {
  field: string
  op: string
  value?: string[] | number | string | null
}

export interface NodeData {
  blockType?: string
  text?: string
  caption?: string
  fileName?: string
  mediaUrl?: string
  mediaId?: string
  address?: string
  typingIndicator?: boolean
  delayHours?: number
  delayMinutes?: number
  delaySeconds?: number
  headerText?: string
  footerText?: string
  buttons?: { id: string; title: string }[]
  rowDescription?: string
  sequenceDeliveryTime?: string
  sequenceTimezone?: string
  sequenceMessageType?: string
  sequenceScheduleAfter?: string
  ctaButtonText?: string
  ctaButtonUrl?: string
  randomValueLength?: number
  randomSaveField?: string
  labelAssignLabels?: string[]
  questionType?: string
  questionSaveCustomField?: string
  questionSaveSystemField?: string
  questionSkipButtonText?: string
  questionOptions?: { id: string; label: string }[]
  conditionFilters?: { match?: 'all' | 'any'; rules?: FlowRuleLike[] }
  conditionWaitEnabled?: boolean
  conditionWaitAmount?: number
  conditionWaitUnit?: string
  templateId?: string
  templateButtonActions?: Record<string, string>
  delayMode?: string
  delayScheduleDate?: string
  delayScheduleTime?: string
  delayDays?: number
  sessionReminderHours?: number
  sessionReminderMinutes?: number
  sessionTemplateHours?: number
  sessionTemplateMinutes?: number
  voiceAgentId?: string
  voiceAgentName?: string
  aiAgentId?: string
  aiAgentName?: string
  leadStatusId?: string
  leadStatusName?: string
}

export interface FlowNodeLike {
  id: string
  type?: string
  position?: { x: number; y: number }
  data: NodeData
}

export interface FlowEdgeLike {
  id?: string
  source: string
  target: string
  sourceHandle?: string | null
}

export interface FlowLike {
  nodes: FlowNodeLike[]
  edges: FlowEdgeLike[]
}

export interface Lookups {
  /** Name of the template, its text and its button names, or undefined if it isn't known. */
  template: (id: string) => { name: string; body: string; buttons: string[] } | undefined
  /** One condition in words. */
  rule: (rule: FlowRuleLike) => string
  /** The name of a block, e.g. 'Text'. */
  blockLabel: (type: string) => string
}

export interface OutlineStep {
  kind: 'step'
  nodeId: string
  number: number
  type: string
  title: string
  /** What the customer is sent, word for word. */
  message?: string
  /** Everything else worth knowing about the step. */
  lines: string[]
  /** Where the flow can go next; one unlabelled branch is just "then". */
  branches: OutlineBranch[]
}

export interface OutlineGoto {
  kind: 'goto'
  /** The step it carries on from. */
  number: number
  title: string
}

export type OutlineNode = OutlineStep | OutlineGoto

export interface OutlineBranch {
  /** null = the plain next step */
  label: string | null
  nodes: OutlineNode[]
}

export interface Outline {
  /** Starting at the trigger. */
  steps: OutlineNode[]
  /** Blocks nothing leads to, so a customer never reaches them. */
  loose: OutlineStep[]
  /** How many blocks the flow has, not counting the start. */
  total: number
  /** True when the flow was too big to show in full. */
  truncated: boolean
  /** What every block says and does, by block id, for the diagram's detail sheet and previews. */
  details: Record<string, NodeDetail>
}

export interface NodeDetail {
  type: string
  title: string
  message?: string
  lines: string[]
}

const MAX_STEPS = 400
const MAX_DEPTH = 120

const HTTP = /^https?:\/\//i

function host(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return ''
  }
}

/** "18:00" as "6:00 PM". */
export function timeOfDay(value: string | undefined): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(value ?? '')
  if (!m) return ''
  const h = Number(m[1])
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function minutesText(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  return [h ? plural(h, 'hour') : '', m ? plural(m, 'minute') : ''].filter(Boolean).join(' ') || 'no time'
}

/** The wait a Delay block describes, in words (empty when it isn't set up). */
export function delayText(d: NodeData): string {
  const mode = d.delayMode ?? 'datetime'
  if (mode === 'days') return d.delayDays === undefined || d.delayDays === null ? '' : `${plural(d.delayDays, 'day')} after this step`
  if (mode === 'time') return d.delayScheduleTime ? `until ${timeOfDay(d.delayScheduleTime)}` : ''
  if (mode === 'date') return d.delayScheduleDate ? `until ${d.delayScheduleDate}` : ''
  if (!d.delayScheduleDate) return ''
  return `until ${d.delayScheduleDate}${d.delayScheduleTime ? `, ${timeOfDay(d.delayScheduleTime)}` : ''}`
}

const mediaName = (d: NodeData) => {
  if (d.fileName?.trim()) return d.fileName.trim()
  const url = d.mediaUrl?.trim() ?? ''
  if (HTTP.test(url)) return host(url) ? `a file on ${host(url)}` : 'a linked file'
  return d.mediaId || url ? 'an uploaded file' : 'no file chosen yet'
}

/** The wait before this message goes out, if one is set. */
function sendDelay(d: NodeData): string | null {
  const s = (d.delayHours ?? 0) * 3600 + (d.delayMinutes ?? 0) * 60 + (d.delaySeconds ?? 0)
  if (s <= 0) return null
  return `Waits ${s < 60 ? plural(s, 'second') : minutesText(Math.round(s / 60))} before sending`
}

interface Described {
  message?: string
  lines: string[]
  /** Outgoing arrows grouped for display. `label: null` = plain next step(s). */
  outs: { label: string | null; targets: string[]; keep?: boolean }[]
  /** Blocks used up by this one (buttons, list sections and rows), so they aren't shown again on their own. */
  consumed: string[]
}

export function buildOutline(flow: FlowLike, lookups: Lookups): Outline {
  const nodes = flow.nodes ?? []
  const edges = flow.edges ?? []
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const start = nodes.find((n) => n.type === 'start') ?? nodes.find((n) => n.type === 'actions')

  const from = (id: string, handle?: string | null) => edges.filter((e) => e.source === id && (handle === undefined ? true : (e.sourceHandle ?? null) === handle)).map((e) => e.target)
  const fromHandles = (id: string, ...handles: string[]) => edges.filter((e) => e.source === id && handles.includes(e.sourceHandle ?? '')).map((e) => e.target)
  const fromDefault = (id: string) => edges.filter((e) => e.source === id && !e.sourceHandle).map((e) => e.target)
  const exists = (ids: string[]) => ids.filter((id) => byId.has(id))

  const seen = new Map<string, number>()
  const consumed = new Set<string>()
  let counter = 0
  let truncated = false

  function describe(node: FlowNodeLike): Described {
    const d = node.data ?? {}
    const type = d.blockType ?? 'text'
    const lines: string[] = []
    const consumedHere: string[] = []
    let message: string | undefined
    let outs: Described['outs'] = [{ label: null, targets: exists(from(node.id)) }]

    const wait = sendDelay(d)
    const addWait = () => wait && lines.push(wait)

    switch (type) {
      case 'text':
        message = d.text?.trim() || undefined
        if (!message) lines.push('No text yet')
        addWait()
        break
      case 'image':
      case 'video':
      case 'audio':
      case 'file':
        lines.push(`Sends ${mediaName(d)}`)
        if (d.caption?.trim() && type !== 'file') message = d.caption.trim()
        addWait()
        break
      case 'location':
        message = d.text?.trim() || d.address?.trim() || undefined
        addWait()
        break
      case 'cta-url':
        message = d.text?.trim() || undefined
        lines.push(`Button “${d.ctaButtonText || 'Open'}” opens ${d.ctaButtonUrl ? host(d.ctaButtonUrl) || 'a link' : 'a link that isn’t set yet'}`)
        addWait()
        break
      case 'template': {
        const t = d.templateId ? lookups.template(d.templateId) : undefined
        lines.push(t ? `Template: ${t.name}` : d.templateId ? 'A template that could not be found' : 'No template chosen yet')
        if (t?.body) message = t.body
        if (t && t.buttons.length > 0) lines.push(`Buttons: ${t.buttons.join(', ')}`)
        const actions = Object.values(d.templateButtonActions ?? {}).filter(Boolean)
        if (actions.length > 0) lines.push('Some buttons subscribe the customer to a sequence')
        outs = [{ label: null, targets: exists(fromHandles(node.id, 'next')) }]
        addWait()
        break
      }
      case 'interactive': {
        message = [d.headerText?.trim(), d.text?.trim(), d.footerText?.trim()].filter(Boolean).join('\n') || undefined
        const buttonTargets = exists(fromHandles(node.id, 'buttons'))
        outs = []
        for (const id of buttonTargets) {
          const b = byId.get(id)!
          consumedHere.push(id)
          const titles = (b.data.buttons ?? []).map((x) => x.title || 'Untitled button')
          const next = exists(fromHandles(id, 'next'))
          const seq = exists(fromHandles(id, 'subscribe-to-sequence'))
          if (titles.length > 0) lines.push(`Buttons: ${titles.join(', ')}`)
          const label = titles.length > 0 ? `If they tap ${titles.map((t) => `“${t}”`).join(' or ')}` : 'If they tap a button'
          outs.push({ label, targets: next, keep: true })
          if (seq.length > 0) outs.push({ label: `${label}: subscribes them to a sequence`, targets: seq })
                  }
        const other = exists([...fromHandles(node.id, 'list-messages'), ...fromHandles(node.id, 'next')])
        if (other.length > 0 || outs.length === 0) outs.push({ label: null, targets: other })
        addWait()
        break
      }
      case 'button': {
        // Normally shown by the message that owns it. On its own it just lists what it offers.
        const titles = (d.buttons ?? []).map((x) => x.title || 'Untitled button')
        if (titles.length > 0) lines.push(`Buttons: ${titles.join(', ')}`)
        outs = [
          { label: null, targets: exists(fromHandles(node.id, 'next')) },
          { label: 'Subscribes them to a sequence', targets: exists(fromHandles(node.id, 'subscribe-to-sequence')) },
        ]
        break
      }
      case 'quick-reply': {
        message = d.text?.trim() ? `List button: “${d.text.trim()}”` : undefined
        outs = []
        for (const sid of exists(fromHandles(node.id, 'sections'))) {
          consumedHere.push(sid)
          const section = byId.get(sid)!
          const sectionTitle = section.data.text?.trim()
          for (const rid of exists(fromHandles(sid, 'rows'))) {
            consumedHere.push(rid)
            const row = byId.get(rid)!
            const title = row.data.text?.trim() || 'Untitled option'
            lines.push(`${sectionTitle ? `${sectionTitle}: ` : ''}${title}${row.data.rowDescription?.trim() ? ` (${row.data.rowDescription.trim()})` : ''}`)
            outs.push({ label: `If they choose “${title}”`, targets: exists(fromHandles(rid, 'next')), keep: true })
          }
        }
        if (outs.length === 0) lines.push('No options yet')
        addWait()
        break
      }
      case 'section':
      case 'row':
        message = d.text?.trim() || undefined
        outs = [{ label: null, targets: exists([...fromHandles(node.id, 'next'), ...fromHandles(node.id, 'rows')]) }]
        break
      case 'condition': {
        const rules = d.conditionFilters?.rules ?? []
        if (rules.length === 0) lines.push('No rules, so it is always true')
        else {
          lines.push(`Checks that ${d.conditionFilters?.match === 'any' ? 'any' : 'all'} of these are true:`)
          for (const r of rules) lines.push(`• ${lookups.rule(r)}`)
        }
        if (d.conditionWaitEnabled && d.conditionWaitAmount) lines.push(`Waits up to ${d.conditionWaitAmount} ${d.conditionWaitUnit ?? 'days'} for it to become true`)
        outs = [
          { label: d.conditionWaitEnabled ? 'If it becomes true in time' : 'If it is true', targets: exists(fromHandles(node.id, 'true')), keep: true },
          { label: d.conditionWaitEnabled ? 'If time runs out' : 'If it is not true', targets: exists(fromHandles(node.id, 'false')), keep: true },
        ]
        break
      }
      case 'user-input':
        lines.push('Asks the customer a series of questions')
        outs = [{ label: null, targets: exists(fromHandles(node.id, 'first-question')) }]
        break
      case 'user-question': {
        message = d.text?.trim() || 'Untitled question'
        if (d.questionType === 'multiple-choice') {
          const options = (d.questionOptions ?? []).map((o) => o.label || 'Option')
          lines.push(`Choices: ${options.join(', ') || 'none yet'}`)
          if (d.questionSkipButtonText?.trim()) lines.push(`Can skip with “${d.questionSkipButtonText.trim()}”`)
        } else lines.push('Free-text answer')
        const saves = d.questionSaveCustomField || d.questionSaveSystemField
        if (saves) lines.push(`The answer is saved to “${saves}”`)
        outs = [
          { label: null, targets: exists(fromHandles(node.id, 'next-question')) },
          { label: 'Then the thank-you message', targets: exists(fromHandles(node.id, 'thankyou-message')) },
        ]
        break
      }
      case 'sequence-campaign':
        lines.push(`Subscribes the customer to the sequence “${d.text?.trim() || 'Untitled sequence'}”`)
        if (d.sequenceDeliveryTime) lines.push(`Sends at ${timeOfDay(d.sequenceDeliveryTime) || d.sequenceDeliveryTime}${d.sequenceTimezone ? ` (${d.sequenceTimezone})` : ''}`)
        outs = [{ label: null, targets: exists(fromHandles(node.id, 'schedule-message')) }]
        break
      case 'sequence-message':
        lines.push(d.sequenceScheduleAfter ? (d.sequenceScheduleAfter === 'Immediately' ? 'Goes out immediately' : `Goes out ${d.sequenceScheduleAfter} after the previous step`) : 'No time chosen yet')
        if (d.sequenceMessageType === 'template') {
          const t = d.templateId ? lookups.template(d.templateId) : undefined
          lines.push(t ? `Template: ${t.name}` : 'A template message')
          if (t?.body) message = t.body
        } else message = d.text?.trim() || undefined
        outs = [{ label: null, targets: exists(fromHandles(node.id, 'compose-schedule')) }]
        break
      case 'label-assign':
        lines.push((d.labelAssignLabels ?? []).length > 0 ? `Adds ${plural(d.labelAssignLabels!.length, 'label')}: ${d.labelAssignLabels!.join(', ')}` : 'No labels chosen yet')
        break
      case 'status-assign':
        lines.push(d.leadStatusId ? `Sets the lead status to “${d.leadStatusName || 'the chosen status'}”` : 'No status chosen yet')
        break
      case 'random-number':
        lines.push(`Makes a random ${d.randomValueLength ?? 5}-character value${d.randomSaveField?.trim() ? ` and saves it to “${d.randomSaveField.trim()}”` : ''}`)
        break
      case 'delay': {
        const text = delayText(d)
        lines.push(text ? `Waits ${text}` : 'No wait set yet')
        break
      }
      case 'session-reminder': {
        const reminder = (d.sessionReminderHours ?? 0) * 60 + (d.sessionReminderMinutes ?? 0)
        lines.push(reminder > 0 ? `Reminds the customer ${minutesText(reminder)} after their last message, if they haven’t written` : 'Not set up yet')
        const hasTemplateWait = d.sessionTemplateHours !== undefined || d.sessionTemplateMinutes !== undefined
        const templateWait = (d.sessionTemplateHours ?? 0) * 60 + (d.sessionTemplateMinutes ?? 0)
        outs = [
          { label: null, targets: exists(fromHandles(node.id, 'next')) },
          { label: `If they still don’t reply after ${hasTemplateWait ? minutesText(templateWait) : '24 hours 5 minutes'}`, targets: exists(fromHandles(node.id, 'no-reply')) },
        ]
        break
      }
      case 'voice-call': {
        lines.push(d.voiceAgentId ? `An AI agent phones the customer${d.voiceAgentName ? ` (${d.voiceAgentName})` : ''}` : 'No call purpose chosen yet')
        lines.push('The flow waits for the call to finish, then follows one of these')
        const labels: [string, string][] = [
          ['meeting', 'If a meeting was booked'],
          ['interested', 'If they were interested'],
          ['not-interested', 'If they were not interested'],
          ['no-answer', 'If they could not be reached'],
          ['next', 'For any other answer'],
        ]
        outs = labels.map(([h, label]) => ({ label, targets: exists(fromHandles(node.id, h)) })).filter((o) => o.targets.length > 0)
        if (outs.length === 0) lines.push('Nothing is connected after the call')
        break
      }
      case 'ai-agent':
        lines.push(d.aiAgentId ? `An AI agent takes over the chat${d.aiAgentName ? ` (${d.aiAgentName})` : ''}` : 'No AI agent chosen yet')
        break
      default:
        lines.push('A block this app can’t describe yet')
    }
    return { message, lines, outs, consumed: consumedHere }
  }

  function stepFor(node: FlowNodeLike, number: number, described: Described): OutlineStep {
    const type = node.data?.blockType ?? 'text'
    return { kind: 'step', nodeId: node.id, number, type, title: lookups.blockLabel(type), message: described.message, lines: described.lines, branches: [] }
  }

  function expand(id: string, depth: number): OutlineNode[] {
    const node = byId.get(id)
    if (!node) return []
    const earlier = seen.get(id)
    if (earlier !== undefined) return [{ kind: 'goto', number: earlier, title: lookups.blockLabel(node.data?.blockType ?? 'text') }]
    if (seen.size >= MAX_STEPS || depth > MAX_DEPTH) {
      truncated = true
      return []
    }
    seen.set(id, ++counter)
    const described = describe(node)
    for (const c of described.consumed) consumed.add(c)
    const step = stepFor(node, counter, described)
    // Side branches are read first, so the numbers follow the order the page shows things in.
    step.branches = described.outs
      .filter((o) => o.label !== null && (o.targets.length > 0 || o.keep))
      .map((o) => ({ label: o.label, nodes: o.targets.flatMap((t) => expand(t, depth + 1)) }))
    const plain = described.outs.filter((o) => o.label === null).flatMap((o) => o.targets)
    // One plain next step carries on below this one. Several run side by side, so each gets its own branch.
    if (plain.length === 1) return [step, ...expand(plain[0], depth + 1)]
    step.branches.push(...plain.map((t, i) => ({ label: `Then (${i + 1})`, nodes: expand(t, depth + 1) })))
    return [step]
  }

  const steps: OutlineNode[] = []
  if (start) {
    seen.set(start.id, 0)
    const plain = exists(fromDefault(start.id))
    const sequence = exists(fromHandles(start.id, 'subscribe-to-sequence'))
    for (const t of plain) steps.push(...expand(t, 1))
    if (sequence.length > 0) {
      // The automation's own "subscribe to a sequence" thread.
      const holder: OutlineStep = { kind: 'step', nodeId: `${start.id}-sequence`, number: ++counter, type: 'sequence-campaign', title: 'Also subscribes them to a sequence', lines: [], branches: [{ label: null, nodes: sequence.flatMap((t) => expand(t, 1)) }] }
      steps.push(holder)
    }
  }

  const total = nodes.filter((n) => n.type !== 'start' && n.type !== 'actions').length
  const loose: OutlineStep[] = []
  const orphans = nodes
    .filter((n) => n.type !== 'start' && n.type !== 'actions' && !seen.has(n.id) && !consumed.has(n.id))
    .sort((a, b) => (a.position?.y ?? 0) - (b.position?.y ?? 0) || (a.position?.x ?? 0) - (b.position?.x ?? 0))
  for (const n of orphans) {
    const described = describe(n)
    loose.push({ ...stepFor(n, 0, described), number: 0 })
  }
  const details: Record<string, NodeDetail> = {}
  for (const n of nodes) {
    if (n.type === 'start' || n.type === 'actions') continue
    const described = describe(n)
    const type = n.data?.blockType ?? 'text'
    details[n.id] = { type, title: lookups.blockLabel(type), message: described.message, lines: described.lines }
  }
  return { steps, loose, total, truncated, details }
}
