import type { FlagReplyReason, FlagRequest, FlagRequestStatus } from '@/api/flagRequestsApi'

export const REASON_LABEL: Record<FlagReplyReason, string> = {
  no_answer: "Didn't pick up",
  busy: 'Busy, call later',
  wrong_number: 'Wrong number',
  other: 'Other',
}

export const STATUS_LABEL: Record<FlagRequestStatus, string> = { waiting: 'Waiting', not_talked: 'Not talked', talked: 'Talked' }

export const STATUS_TONE: Record<FlagRequestStatus, 'warning' | 'error' | 'success'> = { waiting: 'warning', not_talked: 'error', talked: 'success' }

export function isOverdue(request: FlagRequest): boolean {
  return request.status === 'waiting' && !!request.due_at && new Date(request.due_at).getTime() < Date.now()
}
