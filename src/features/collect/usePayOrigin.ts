import { useSchedulingProfile } from '@/api/queries'
import { publicBookingOrigin } from '@/features/meetings/schedulingUi'

/** The website that serves the customer pay pages (the business's own domain), or null while it is still being looked up. */
export function usePayOrigin(): string | null {
  const { data: profile, isLoading } = useSchedulingProfile()
  return isLoading ? null : publicBookingOrigin(profile?.public_host)
}
