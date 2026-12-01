import type { EmailBatch, EmailBatchRecipient } from '@/api/crmApi'

export const BATCH_STATUS: Record<EmailBatch['status'], { label: string; tone: 'success' | 'warning' | 'neutral' }> = {
  queued: { label: 'Waiting to start', tone: 'neutral' },
  sending: { label: 'Sending', tone: 'warning' },
  completed: { label: 'Finished', tone: 'success' },
}

export const EMAIL_STATUS: Record<EmailBatchRecipient['status'], { label: string; tone: 'success' | 'error' | 'neutral' }> = {
  // The server keeps an email as "sending" until it has been tried.
  sending: { label: 'Waiting', tone: 'neutral' },
  sent: { label: 'Sent', tone: 'success' },
  failed: { label: 'Failed', tone: 'error' },
}

/** The server allows a retry once a batch has finished with failures. */
export const canRetryBatch = (batch: EmailBatch) => batch.status === 'completed' && batch.failed_count > 0
