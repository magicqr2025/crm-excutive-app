import type { FlowLike, NodeDetail } from './flowOutline'

// The boxes and arrows of a flow, laid out where the admin drew them. Pure, so it can be checked without a screen.

export interface BranchRow {
  /** The arrow's source handle. undefined = the box's plain "next" handle. */
  handle?: string
  label: string
}

export interface BranchSpec {
  /** The left-hand label of the footer ("Reply", "Message", …). */
  reply: string
  rows: BranchRow[]
}

/** The blocks that have several outputs, named exactly as in the admin web app. Anything else has one plain "Next". */
export const BRANCHING: Record<string, BranchSpec> = {
  interactive: { reply: 'Reply', rows: [{ handle: 'next', label: 'Next' }, { handle: 'buttons', label: 'Buttons' }, { handle: 'list-messages', label: 'List Messages' }] },
  button: { reply: 'Reply', rows: [{ handle: 'next', label: 'Next' }, { handle: 'subscribe-to-sequence', label: 'Subscribe to Sequence' }] },
  'sequence-campaign': { reply: 'Set-up New Sequence', rows: [{ handle: 'schedule-message', label: 'Schedule Sequence Message' }] },
  'sequence-message': { reply: 'Frequency', rows: [{ handle: 'compose-schedule', label: 'Compose and Schedule Message' }] },
  'user-input': { reply: 'Reply', rows: [{ handle: 'first-question', label: 'First Question' }] },
  'user-question': { reply: 'Question', rows: [{ handle: 'next-question', label: 'Next Question' }, { handle: 'thankyou-message', label: 'Thankyou Message' }] },
  'quick-reply': { reply: 'Message', rows: [{ handle: 'sections', label: 'Sections' }] },
  section: { reply: 'Reply', rows: [{ handle: 'rows', label: 'Rows' }] },
  row: { reply: 'Reply', rows: [{ handle: 'next', label: 'Next' }] },
  condition: { reply: 'Reply', rows: [{ handle: 'true', label: 'True' }, { handle: 'false', label: 'False' }] },
  'session-reminder': { reply: 'Session', rows: [{ handle: 'next', label: 'Reminder message' }, { handle: 'no-reply', label: 'Template if no reply' }] },
  'voice-call': {
    reply: 'Call result',
    rows: [
      { handle: 'meeting', label: 'Meeting booked' },
      { handle: 'interested', label: 'Interested' },
      { handle: 'not-interested', label: 'Not interested' },
      { handle: 'no-answer', label: 'Not reached' },
      { handle: 'next', label: 'Any other answer' },
    ],
  },
  template: { reply: 'Message', rows: [{ handle: 'next', label: 'Next' }] },
}

/** The id of the left-hand "reply" handle that branching boxes have. */
export const REPLY_HANDLE = 'reply'
export const START_SEQUENCE_HANDLE = 'subscribe-to-sequence'
export const START_ACTION_HANDLE = 'action-button'

export interface DiagramNodeData extends Record<string, unknown> {
  blockType: string
  title: string
  /** A short look at what the box does, shown inside it. */
  preview: string[]
  chips: string[]
  rows: BranchRow[]
  reply?: string
  /** Start box only. */
  keywords?: string[]
  matchText?: string
}

export interface DiagramNode {
  id: string
  type: 'start' | 'actions' | 'message'
  position: { x: number; y: number }
  data: DiagramNodeData
  draggable: false
  connectable: false
}

export interface DiagramEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string
  targetHandle?: string
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

const PREVIEW_LINES = 3
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s)

/** A few short lines for inside a box. */
function previewOf(d: NodeDetail | undefined): string[] {
  if (!d) return []
  if (d.message) return [clip(d.message.replace(/\s+/g, ' '), 140)]
  return d.lines.slice(0, PREVIEW_LINES).map((l) => clip(l, 80))
}

export function toGraph(flow: FlowLike, details: Record<string, NodeDetail>, start: { keywords: string[]; matchText: string }): { nodes: DiagramNode[]; edges: DiagramEdge[] } {
  const byId = new Map((flow.nodes ?? []).map((n) => [n.id, n]))
  const blockOf = (id: string) => byId.get(id)?.data?.blockType ?? 'text'
  const hasSequence = (flow.edges ?? []).some((e) => e.sourceHandle === START_SEQUENCE_HANDLE && byId.get(e.source)?.type === 'start')

  const nodes: DiagramNode[] = (flow.nodes ?? []).map((n, i) => {
    const pos = { x: finite(n.position?.x) ? n.position!.x : 0, y: finite(n.position?.y) ? n.position!.y : i * 160 }
    const common = { draggable: false as const, connectable: false as const, position: pos }
    if (n.type === 'start') {
      const rows: BranchRow[] = [{ label: 'Next' }, ...(hasSequence ? [{ handle: START_SEQUENCE_HANDLE, label: 'Subscribe to Sequence' }] : [])]
      return { id: n.id, type: 'start', ...common, data: { blockType: 'start', title: 'Start Bot Flow', preview: [], chips: [], rows, keywords: start.keywords, matchText: start.matchText } }
    }
    if (n.type === 'actions') {
      return { id: n.id, type: 'actions', ...common, data: { blockType: 'actions', title: 'Actions', preview: [], chips: [], rows: [{ label: 'Next' }] } }
    }
    const blockType = n.data?.blockType ?? 'text'
    const spec = BRANCHING[blockType]
    const detail = details[n.id]
    const chips = blockType === 'button' ? (n.data.buttons ?? []).map((b) => b.title || 'Untitled button') : blockType === 'label-assign' ? (n.data.labelAssignLabels ?? []) : []
    return {
      id: n.id,
      type: 'message',
      ...common,
      data: {
        blockType,
        title: detail?.title ?? blockType,
        preview: chips.length > 0 ? [] : previewOf(detail),
        chips,
        rows: spec ? spec.rows : [{ label: 'Next' }],
        reply: spec?.reply,
      },
    }
  })

  const edges: DiagramEdge[] = []
  const seen = new Set<string>()
  for (const e of flow.edges ?? []) {
    const source = byId.get(e.source)
    const target = byId.get(e.target)
    if (!source || !target) continue
    let sourceHandle: string | undefined
    if (source.type === 'start') sourceHandle = e.sourceHandle === START_SEQUENCE_HANDLE ? START_SEQUENCE_HANDLE : undefined
    else if (source.type === 'actions') sourceHandle = undefined
    else {
      const spec = BRANCHING[blockOf(source.id)]
      // A block with several outputs keeps the output the arrow left from; an unknown one falls back to its first, so the arrow still shows.
      sourceHandle = spec ? (spec.rows.some((r) => r.handle === e.sourceHandle) ? (e.sourceHandle ?? undefined) : spec.rows[0].handle) : undefined
    }
    let targetHandle: string | undefined
    if (target.type === 'start') targetHandle = START_ACTION_HANDLE
    else if (target.type === 'actions') targetHandle = undefined
    else targetHandle = BRANCHING[blockOf(target.id)] ? REPLY_HANDLE : undefined
    const id = `${e.source}:${sourceHandle ?? ''}->${e.target}`
    if (seen.has(id)) continue
    seen.add(id)
    edges.push({ id, source: e.source, target: e.target, ...(sourceHandle ? { sourceHandle } : {}), ...(targetHandle ? { targetHandle } : {}) })
  }
  return { nodes, edges }
}
