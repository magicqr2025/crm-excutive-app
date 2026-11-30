import type { LinkDetails, LinkInput } from '@/api/linkEditorApi'
import type { LocationType } from '@/api/schedulingApi'

// The booking link form: what a saved link becomes on screen, and what is sent back.
// The server fills any field left out of a save with its default (questions would be wiped), so every save
// carries the whole link, including the settings this screen only shows.

export const CUSTOM_PREFIX = 'Custom · '
export const DURATION_CHOICES = [15, 30, 45, 60, 90, 120]
export const DAYS_AHEAD_CHOICES = [7, 14, 30, 60, 90]
export const DEFAULT_EVENT_NAME = '{{INVITEE_NAME}} and {{HOST_NAME}}'

/** 'meet' = an online link with no address typed in: the server then makes a Google Meet for each booking. */
export type LocationKind = 'meet' | LocationType

export interface LinkDraft {
  title: string
  slug: string
  /** false = the address follows the name, and the server may number it if it is taken. */
  slugTouched: boolean
  description: string
  duration: number
  locationKind: LocationKind
  locationValue: string
  daysAhead: number
  eventName: string
  /** New link: '' = myself. Existing link: its host. */
  hostId: string
  teamMode: boolean
  teamIds: string[]
}

export function draftOfLink(link: LinkDetails | null): LinkDraft {
  return {
    title: link?.title ?? '',
    slug: link ? (link.address_slug ?? link.slug) : '',
    slugTouched: Boolean(link),
    description: link?.description ?? '',
    duration: link?.durations[0] ?? 30,
    locationKind: !link || (link.location_type === 'link' && !link.location_value) ? 'meet' : link.location_type,
    locationValue: link?.location_value ?? '',
    daysAhead: link?.days_ahead ?? 30,
    eventName: link?.event_name_template ?? DEFAULT_EVENT_NAME,
    hostId: link?.host_user_id ?? '',
    teamMode: link?.team_mode ?? false,
    teamIds: link?.team_user_ids ?? [],
  }
}

/** What the server accepts in an address: lowercase letters, numbers and single dashes, up to 60. */
export const toAddress = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '')

/** The first thing to fix in the link itself (hours are checked separately). */
export function linkProblem(draft: LinkDraft): string | null {
  if (!draft.title.trim()) return 'Give the link a name.'
  if (toAddress(draft.slugTouched ? draft.slug : draft.title).length < 2) return 'The web address needs at least 2 letters or numbers.'
  if (draft.teamMode && draft.teamIds.length === 0) return 'Pick at least one person for the team link.'
  const value = draft.locationValue.trim()
  if (draft.locationKind === 'link') {
    if (!value) return 'Paste your meeting link.'
    if (!/^https?:\/\//i.test(value)) return 'The meeting link must start with https://'
  }
  return null
}

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id))

/** Who the link is for is sent only when changed: the server re-checks every person it is given. */
function peopleFields(draft: LinkDraft, existing: LinkDetails | null): Pick<LinkInput, 'host_user_id' | 'team_mode' | 'team_user_ids'> {
  if (!existing) {
    return {
      ...(draft.hostId ? { host_user_id: draft.hostId } : {}),
      ...(draft.teamMode ? { team_mode: true, team_user_ids: draft.teamIds } : {}),
    }
  }
  const teamChanged = draft.teamMode !== existing.team_mode || (draft.teamMode && !sameIds(draft.teamIds, existing.team_user_ids))
  return {
    ...(!draft.teamMode && draft.hostId !== existing.host_user_id ? { host_user_id: draft.hostId } : {}),
    ...(teamChanged ? { team_mode: draft.teamMode, team_user_ids: draft.teamMode ? draft.teamIds : [] } : {}),
  }
}

/** Only for a draft with no problem. */
export function inputOfLink(draft: LinkDraft, existing: LinkDetails | null, scheduleId: string): LinkInput {
  // A new length replaces the old one; otherwise saved lengths and start times stay exactly as they were.
  const sameLength = existing !== null && draft.duration === existing.durations[0]
  const typed = draft.locationValue.trim()
  return {
    schedule_id: scheduleId,
    ...peopleFields(draft, existing),
    title: draft.title.trim(),
    // Left out on a new link nobody typed an address for: the server then picks a free one from the name.
    slug: existing || draft.slugTouched ? toAddress(draft.slug) : undefined,
    description: draft.description.trim() || null,
    durations: sameLength ? existing.durations : [draft.duration],
    slot_increment_minutes: sameLength ? existing.slot_increment_minutes : draft.duration,
    location_type: draft.locationKind === 'meet' ? 'link' : draft.locationKind,
    location_value: draft.locationKind === 'meet' ? null : typed || null,
    days_ahead: draft.daysAhead,
    event_name_template: draft.eventName.trim() || DEFAULT_EVENT_NAME,
    // Shown, not edited here (the same as the admin web app).
    min_notice_minutes: existing?.min_notice_minutes ?? 30,
    buffer_before_minutes: existing?.buffer_before_minutes ?? 0,
    buffer_after_minutes: existing?.buffer_after_minutes ?? 0,
    max_per_day: existing?.max_per_day ?? null,
    reminder_hours_before: existing?.reminder_hours_before ?? null,
    redirect_url: existing?.redirect_url ?? null,
    banner_url: existing?.banner_url ?? null,
    allow_guests: existing?.allow_guests ?? false,
    show_on_profile: existing?.show_on_profile ?? true,
    questions: (existing?.questions ?? []).map((q) => ({ label: q.label, field_type: q.field_type, options: q.options, required: q.required })),
  }
}
