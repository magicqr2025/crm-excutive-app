import { Bot, BellRing, ClipboardList, Clock, Dices, FileText, Flag, GitBranch, HelpCircle, Image, LayoutList, LayoutTemplate, Link2, List, ListOrdered, MapPin, MessageSquare, Mic, MousePointerClick, PhoneCall, Rows3, Square, Tag, Timer, Video, type LucideIcon } from 'lucide-react'

interface BlockLook {
  icon: LucideIcon
  color: string
}

const MESSAGE = '#2563eb'
const CHOICE = '#0891b2'
const FLOW = '#d97706'
const ACTION = '#16a34a'
const SMART = '#7c3aed'

/** The look of each block in the diagram: a small icon and a colour for its kind. */
const LOOKS: Record<string, BlockLook> = {
  text: { icon: MessageSquare, color: MESSAGE },
  image: { icon: Image, color: MESSAGE },
  video: { icon: Video, color: MESSAGE },
  audio: { icon: Mic, color: MESSAGE },
  file: { icon: FileText, color: MESSAGE },
  location: { icon: MapPin, color: MESSAGE },
  template: { icon: LayoutTemplate, color: MESSAGE },
  'cta-url': { icon: Link2, color: MESSAGE },
  interactive: { icon: MousePointerClick, color: CHOICE },
  button: { icon: Square, color: CHOICE },
  'quick-reply': { icon: List, color: CHOICE },
  section: { icon: LayoutList, color: CHOICE },
  row: { icon: Rows3, color: CHOICE },
  'user-input': { icon: ClipboardList, color: CHOICE },
  'user-question': { icon: HelpCircle, color: CHOICE },
  condition: { icon: GitBranch, color: FLOW },
  delay: { icon: Timer, color: FLOW },
  'session-reminder': { icon: BellRing, color: FLOW },
  'sequence-campaign': { icon: ListOrdered, color: FLOW },
  'sequence-message': { icon: Clock, color: FLOW },
  'label-assign': { icon: Tag, color: ACTION },
  'status-assign': { icon: Flag, color: ACTION },
  'random-number': { icon: Dices, color: ACTION },
  'voice-call': { icon: PhoneCall, color: SMART },
  'ai-agent': { icon: Bot, color: SMART },
}

export const lookOf = (blockType: string): BlockLook => LOOKS[blockType] ?? { icon: MessageSquare, color: MESSAGE }
