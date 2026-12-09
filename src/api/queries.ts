import { usePagedList } from '@/lib/usePagedList'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  cancelSubscription,
  deleteDeal,
  updateSubscription,
  type UpdateSubscriptionInput,
  fetchSearchPipelines,
  saveTaskWorkNotes,
  fetchUnclaimedBookings,
  takeBooking,
  fetchMyLeadCampaigns,
  fetchZeptomailStatus,
  fetchEmailTemplates,
  fetchEmailLogs,
  fetchEmailSendForm,
  sendLeadEmail,
  sendBulkEmail,
  fetchEmailBatches,
  fetchEmailBatch,
  retryFailedEmails,
  fetchLeadsForCampaignPage,
  fetchNextQueueLead,
  updateLead,
  claimLead,
  quickCreateLead,
  quickEditLead,
  setLeadAltPhone,
  type QuickEditLeadInput,
  type QuickCreateLeadInput,
  fetchLeadActivity,
  fetchLeadStageTypes,
  fetchLeadStatuses,
  createCallLog,
  fetchLeadFlags as crmLeadFlags,
  fetchMyCallLogsPage,
  fetchNotificationsPage,
  fetchMyActivity,
  fetchMyPerformance,
  fetchMyOpenChats,
  fetchRaisedForMe,
  raisePriority,
  type RaiseEntityType,
  fetchMyInteractions,
  fetchMySales,
  fetchLeadNotes,
  createLeadNote,
  fetchLeadForContact,
  type PerformancePeriod,
  fetchUnreadNotificationCount,
  markNotificationRead,
  markAllNotificationsRead,
  fetchMyActiveFollowupsPage,
  fetchFollowupById,
  fetchMyFollowupsPage,
  fetchTodayFollowupCount,
  fetchTodayMeetingCount,
  fetchOpenTaskCount,
  fetchRenewalsDueCount,
  markFollowupDone,
  updateFollowup,
  type FollowupTab,
  fetchContactActiveFollowups,
  fetchDealsPage,
  fetchActiveProducts,
  fetchMyTargets,
  fetchMeetingsPage,
  fetchMeetingById,
  fetchMeetingBackground,
  fetchMeetingFreeTimes,
  type MeetingsPageOpts,
  fetchPaymentsPage,
  fetchMyTarget,
  fetchLeadsPage,
  fetchLabels,
  fetchContactGroups,
  fetchMyOpenFollowups,
  type LeadListFilters,
  type CrmFollowup,
  fetchLeadById,
  fetchAllLeads,
  createFollowup,
  type CreateFollowupInput,
  fetchCallLogsForLead,
  searchContacts,
  fetchDeals,
  createDeal,
  updateDeal,
  fetchMeetings,
  createMeeting,
  fetchPayments,
  createPayment,
  updatePayment,
  type CampaignLeadScope,
  type CampaignLeadListFilters,
  type CreateCallLogInput,
  type CreateDealInput,
  type DealPaymentStatus,
  type UpdateDealInput,
  type CreateMeetingInput,
  type CreatePaymentInput,
  type PaymentFilters,
  type UpdatePaymentInput,
  type UpdateLeadInput,
  fetchStaff,
  completeMeeting,
  cancelMeeting,
  rescheduleMeeting,
  transferMeeting,
  updateMeetingDetails,
  fetchTasksPage,
  fetchSubscriptionsPage,
  renewSubscription,
  markSubscriptionLost,
  sellSubscription,
  type SellSubscriptionInput,
  recordSubscriptionPayment,
  type SubscriptionPaymentInput,
  type SubscriptionLostReason,
  type SubscriptionStatusFilter,
  createTask,
  updateTask,
  setTaskStatus,
  fetchTask,
  fetchTaskTypes,
  fetchTaskComments,
  addTaskComment,
  fetchTaskLogs,
  saveTaskWorkImages,
  addTaskSubtask,
  updateTaskSubtask,
  deleteTaskSubtask,
  type CreateTaskInput,
  type CrmLead,
  type UpdateTaskInput,
  type TaskStatus,
  type TaskStatusFilter,
  type TaskType,
} from '@/api/crmApi'
import { useAuthStore, useCan } from '@/store/useAuthStore'
import { addTicketComment, createTicket, fetchTicket, fetchTicketPublicLink, fetchTicketMasters, fetchTicketSummary, fetchTicketsPage, setTicketStatus, triageTicket, type CreateTicketInput, type TicketListFilters, type TicketPriority, type TicketStatus } from '@/api/ticketsApi'
import { createQuickReply, deleteQuickReply, fetchQuickReplies, updateQuickReply, type QuickReplyInput } from '@/api/quickRepliesApi'
import { bookForContact, fetchEventTypes, fetchLinkDays, fetchLinkSlots, fetchSchedulingProfile, setEventTypeActive } from '@/api/schedulingApi'

export function useMyLeadCampaigns() {
  return useQuery({ queryKey: ['my-lead-campaigns'], queryFn: fetchMyLeadCampaigns })
}

export function useCampaignLeadsPage({ campaignId, staffId, scope, search, anyStaff = false, filters }: { campaignId: string; staffId: string; scope: CampaignLeadScope; search: string; /** List the campaign's leads whoever owns them (no staff filter). */ anyStaff?: boolean; filters?: CampaignLeadListFilters }) {
  return usePagedList({
    queryKey: ['campaign-leads', campaignId, staffId, scope, { search, filters }],
    fetchPage: (page) => fetchLeadsForCampaignPage({ campaignId, staffId, scope, page, search, filters }),
    enabled: Boolean(campaignId && (staffId || anyStaff)),
  })
}

export function useNextQueueLead(campaignId: string, staffId: string, excludeLeadId?: string) {
  return useQuery({
    queryKey: ['next-queue-lead', campaignId, staffId, excludeLeadId ?? null],
    queryFn: () => fetchNextQueueLead(campaignId, staffId, excludeLeadId),
    enabled: Boolean(campaignId && staffId),
  })
}

// Keys all start with 'my-leads' so the existing invalidations (create, claim,
// update) refresh these too.
export function useLeadsPage({ staffId, search, unassigned, filters, allStaff = false }: { staffId: string; search: string; unassigned: boolean; filters?: LeadListFilters; allStaff?: boolean }) {
  return usePagedList({
    queryKey: ['my-leads', 'paged', staffId, { search, unassigned, filters, allStaff }],
    fetchPage: (page) => fetchLeadsPage({ staffId, page, search, unassigned, filters, allStaff }),
    enabled: Boolean(staffId),
  })
}

// Total leads matching the tab, from a one-row page's meta.total.
export function useLeadCount(staffId: string, unassigned: boolean) {
  return useQuery({
    queryKey: ['my-leads', 'count', staffId, unassigned],
    queryFn: async () => (await fetchLeadsPage({ staffId, page: 1, perPage: 1, unassigned })).total,
    enabled: Boolean(staffId),
  })
}

/** Contact groups, for roles allowed to see them (the main CRM's role grid); others get an empty, never-sent query. */
export function useContactGroups() {
  const canView = useCan('contact_groups', 'view')
  return useQuery({ queryKey: ['contact-groups'], queryFn: fetchContactGroups, enabled: canView, staleTime: 5 * 60_000 })
}

export function useLabels() {
  return useQuery({ queryKey: ['labels'], queryFn: fetchLabels, staleTime: 5 * 60_000 })
}

// The caller's open follow-ups by contact (soonest first), for the follow-up line on contact cards.
export function useMyOpenFollowupsByContact(staffId: string) {
  return useQuery({
    queryKey: ['my-followups', 'open-by-contact', staffId],
    queryFn: async () => {
      const byContact = new Map<string, CrmFollowup>()
      for (const f of await fetchMyOpenFollowups(staffId)) if (!byContact.has(f.contact_id)) byContact.set(f.contact_id, f)
      return byContact
    },
    enabled: Boolean(staffId),
  })
}

export function useLead(leadId: string) {
  return useQuery({ queryKey: ['my-leads', 'one', leadId], queryFn: () => fetchLeadById(leadId), enabled: Boolean(leadId), retry: false })
}

export function useUpdateLead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UpdateLeadInput }) => updateLead(id, patch),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['my-leads'] })
      queryClient.invalidateQueries({ queryKey: ['campaign-leads'] })
      queryClient.invalidateQueries({ queryKey: ['lead-activity', variables.id] })
    },
  })
}

// waitForRefresh: keep the mutation pending until the lead lists have reloaded, so a screen
// showing the lead updates before it reports done. Leave it off for Call, which must dial
// right after the claim without waiting on lists.
export function useClaimLead({ waitForRefresh = false }: { waitForRefresh?: boolean } = {}) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (leadId: string) => claimLead(leadId),
    onSuccess: (claimed, leadId) => {
      // The lead page reads ['my-leads', 'one', id], which nobody is watching while the list is
      // open, so the invalidation below only marks it stale: opening the lead would first show
      // the old "Unassigned" copy until a background reload finished. Write the new owner in now.
      queryClient.setQueryData<CrmLead>(['my-leads', 'one', leadId], (old) =>
        old ? { ...old, assign_to_staff_id: claimed.assign_to_staff_id, assign_staff_name: claimed.assign_staff_name } : old,
      )
    },
    onSettled: (_data, _err, leadId) => {
      const refreshed = Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-leads'] }),
        queryClient.invalidateQueries({ queryKey: ['campaign-leads'] }),
        queryClient.invalidateQueries({ queryKey: ['my-lead-campaigns'] }),
        queryClient.invalidateQueries({ queryKey: ['lead-activity', leadId] }),
      ])
      return waitForRefresh ? refreshed : undefined
    },
  })
}

export function useQuickCreateLead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: QuickCreateLeadInput) => quickCreateLead(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-leads'] })
      queryClient.invalidateQueries({ queryKey: ['campaign-leads'] })
      queryClient.invalidateQueries({ queryKey: ['my-lead-campaigns'] })
      queryClient.invalidateQueries({ queryKey: ['next-queue-lead'] })
    },
  })
}

export function useLeadActivity(leadId: string | null | undefined) {
  return useQuery({
    queryKey: ['lead-activity', leadId],
    queryFn: () => fetchLeadActivity(leadId as string),
    enabled: Boolean(leadId),
  })
}

export function useLeadStageTypes() {
  return useQuery({ queryKey: ['lead-stage-types'], queryFn: fetchLeadStageTypes })
}

export function useLeadStatuses() {
  return useQuery({ queryKey: ['lead-statuses'], queryFn: fetchLeadStatuses })
}

/** The business's call-status flags (admin-managed in the main CRM). */
export function useLeadFlags() {
  return useQuery({ queryKey: ['lead-flags'], queryFn: crmLeadFlags, staleTime: 60_000 })
}

export function useCreateCallLog() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateCallLogInput) => createCallLog(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-lead-campaigns'] })
      queryClient.invalidateQueries({ queryKey: ['campaign-leads'] })
      queryClient.invalidateQueries({ queryKey: ['next-queue-lead'] })
      queryClient.invalidateQueries({ queryKey: ['my-call-logs'] })
      queryClient.invalidateQueries({ queryKey: ['my-leads'] })
    },
  })
}

export function useMyCallLogsPage(staffId: string, search: string) {
  return usePagedList({
    queryKey: ['my-call-logs', staffId, { search }],
    fetchPage: (page) => fetchMyCallLogsPage({ staffId, page, search }),
    enabled: Boolean(staffId),
  })
}

export function useMyActiveFollowupsPage(staffId: string, search: string) {
  return usePagedList({
    queryKey: ['my-followups', 'paged', staffId, { search }],
    fetchPage: (page) => fetchMyActiveFollowupsPage({ staffId, page, search }),
    enabled: Boolean(staffId),
  })
}

/** Optional due-date range (YYYY-MM-DD) and search shared by the Follow-ups list and its tab counts. */
export interface FollowupListFilters {
  search?: string
  dateFrom?: string
  dateTo?: string
}

export function useMyFollowupsTabPage(staffId: string, tab: FollowupTab, filters: FollowupListFilters, allStaff = false) {
  return usePagedList({
    queryKey: ['my-followups', 'tab', staffId, tab, filters, allStaff],
    fetchPage: (page) => fetchMyFollowupsPage({ staffId, tab, page, allStaff, ...filters }),
    enabled: Boolean(staffId),
  })
}

const FOLLOWUP_TABS: FollowupTab[] = ['all', 'overdue', 'today', 'upcoming', 'done']

// The total for every tab under the same filters — one tiny request each, since the list
// endpoint returns only its own total.
export function useFollowupTabCounts(staffId: string, filters: FollowupListFilters, allStaff = false) {
  return useQuery({
    queryKey: ['my-followups', 'tab-counts', staffId, filters, allStaff],
    queryFn: async () => {
      const totals = await Promise.all(
        FOLLOWUP_TABS.map(async (tab) => (await fetchMyFollowupsPage({ staffId, tab, page: 1, perPage: 1, allStaff, ...filters })).total),
      )
      return Object.fromEntries(FOLLOWUP_TABS.map((tab, i) => [tab, totals[i]])) as Record<FollowupTab, number>
    },
    enabled: Boolean(staffId),
  })
}

// Counts for the Home tiles. Keys sit under 'my-followups' / 'meetings' so the
// existing invalidations (mark done, create, reschedule…) refresh them too.
export function useTodayFollowupCount(staffId: string) {
  return useQuery({
    queryKey: ['my-followups', 'today-count', staffId],
    queryFn: () => fetchTodayFollowupCount(staffId),
    enabled: Boolean(staffId),
  })
}

export function useTodayMeetingCount() {
  return useQuery({ queryKey: ['meetings', 'today-count'], queryFn: fetchTodayMeetingCount })
}

export function useOpenTaskCount() {
  return useQuery({ queryKey: ['tasks', 'open-count'], queryFn: fetchOpenTaskCount })
}

export function useRenewalsDueCount() {
  return useQuery({ queryKey: ['subscriptions', 'due-count'], queryFn: fetchRenewalsDueCount })
}

export function useMarkFollowupDone() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => markFollowupDone(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-followups'] }),
  })
}

/** Complete with a note, or reschedule. Refreshes every follow-up list and the lead's activity. */
export function useUpdateFollowup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof updateFollowup>[1] }) => updateFollowup(id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-followups'] })
      queryClient.invalidateQueries({ queryKey: ['lead-activity'] })
    },
  })
}

export function useContactActiveFollowups(contactId: string) {
  return useQuery({
    queryKey: ['my-followups', 'contact', contactId],
    queryFn: () => fetchContactActiveFollowups(contactId),
    enabled: Boolean(contactId),
  })
}

export function useFollowup(id: string) {
  return useQuery({ queryKey: ['my-followups', 'one', id], queryFn: () => fetchFollowupById(id), enabled: Boolean(id), retry: false })
}

export function useCallLogsForLead(leadId: string | null | undefined) {
  return useQuery({
    queryKey: ['call-logs-for-lead', leadId],
    queryFn: () => fetchCallLogsForLead(leadId as string),
    enabled: Boolean(leadId),
  })
}

export function useContactSearch(search: string) {
  return useQuery({
    queryKey: ['contact-search', search],
    queryFn: () => searchContacts(search),
    enabled: search.trim().length > 1,
  })
}

export function useDeals(contactId?: string) {
  return useQuery({ queryKey: contactId ? ['deals', 'contact', contactId] : ['deals'], queryFn: () => fetchDeals(contactId) })
}

export function useActiveProducts(enabled = true) {
  return useQuery({ queryKey: ['products', 'active'], queryFn: fetchActiveProducts, enabled })
}

export function useDealsPage(search: string, paymentStatus?: DealPaymentStatus) {
  return usePagedList({
    queryKey: ['deals', 'paged', { search, paymentStatus }],
    fetchPage: (page) => fetchDealsPage({ page, search, paymentStatus }),
  })
}

export function useMyTargets() {
  return useQuery({ queryKey: ['staff-targets', 'mine'], queryFn: fetchMyTargets })
}

export function useCreateDeal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateDealInput) => createDeal(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['deals'] })
      queryClient.invalidateQueries({ queryKey: ['lead-activity'] })
    },
  })
}

export function useUpdateDeal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UpdateDealInput }) => updateDeal(id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['deals'] })
      queryClient.invalidateQueries({ queryKey: ['lead-activity'] })
    },
  })
}

export function useDeleteDeal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteDeal(id),
    onSuccess: () => {
      for (const key of ['deals', 'tasks', 'subscriptions', 'lead-activity']) queryClient.invalidateQueries({ queryKey: [key] })
    },
  })
}

export function useMeetings(contactId?: string) {
  return useQuery({ queryKey: contactId ? ['meetings', 'contact', contactId] : ['meetings'], queryFn: () => fetchMeetings(contactId) })
}

export function useMeetingsPage(filters: Omit<MeetingsPageOpts, 'page'>) {
  return usePagedList({ queryKey: ['meetings', 'paged', filters], fetchPage: (page) => fetchMeetingsPage({ page, ...filters }) })
}

export function useMeetingBackground(id: string) {
  return useQuery({ queryKey: ['meetings', 'background', id], queryFn: () => fetchMeetingBackground(id), retry: false })
}

export function useMeeting(id: string | undefined) {
  return useQuery({ queryKey: ['meetings', 'one', id], queryFn: () => fetchMeetingById(id as string), enabled: Boolean(id), retry: false })
}

export function useMeetingFreeTimes(params: Parameters<typeof fetchMeetingFreeTimes>[0], enabled = true) {
  return useQuery({
    queryKey: ['meeting-free-times', params],
    queryFn: () => fetchMeetingFreeTimes(params),
    enabled: enabled && Boolean(params.date),
  })
}

export function useUnclaimedBookings() {
  return useQuery({ queryKey: ['unclaimed-bookings'], queryFn: () => fetchUnclaimedBookings(), refetchInterval: 60_000 })
}

export function useTakeBooking() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => takeBooking(id),
    // Whether it worked or someone else got there first, the list is stale.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['unclaimed-bookings'] })
      queryClient.invalidateQueries({ queryKey: ['meetings'] })
      queryClient.invalidateQueries({ queryKey: ['leads'] })
    },
  })
}

export function useCreateMeeting() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateMeetingInput) => createMeeting(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings'] })
      queryClient.invalidateQueries({ queryKey: ['meeting-free-times'] })
      queryClient.invalidateQueries({ queryKey: ['lead-activity'] })
    },
  })
}

export function usePayments(contactId?: string) {
  return useQuery({ queryKey: contactId ? ['payments', 'contact', contactId] : ['payments'], queryFn: () => fetchPayments(contactId) })
}

export function usePaymentsPage(filters: PaymentFilters) {
  return usePagedList({ queryKey: ['payments', 'paged', filters], fetchPage: (page) => fetchPaymentsPage({ page, ...filters }) })
}

/** Admin report screens that add up money received. */
const MONEY_REPORT_KEYS = ['team-report', 'my-target', 'my-performance', 'pipeline-report-payments']

export function useCreatePayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreatePaymentInput) => createPayment(input),
    // A payment changes the deal's balance, its collection task, and this month's target.
    onSuccess: () => {
      for (const key of MONEY_REPORT_KEYS) queryClient.invalidateQueries({ queryKey: [key] })
      queryClient.invalidateQueries({ queryKey: ['payments'] })
      queryClient.invalidateQueries({ queryKey: ['subscriptions'] })
      queryClient.invalidateQueries({ queryKey: ['deals'] })
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      queryClient.invalidateQueries({ queryKey: ['staff-targets'] })
      queryClient.invalidateQueries({ queryKey: ['lead-activity'] })
    },
  })
}

export function useUpdatePayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UpdatePaymentInput }) => updatePayment(id, patch),
    // A correction moves balances, collection tasks and targets, just like a new payment.
    onSuccess: () => {
      for (const key of ['payments', 'subscriptions', 'deals', 'tasks', 'staff-targets', 'lead-activity', ...MONEY_REPORT_KEYS]) {
        queryClient.invalidateQueries({ queryKey: [key] })
      }
    },
  })
}

export function useCreateFollowup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateFollowupInput) => createFollowup(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-followups'] })
      queryClient.invalidateQueries({ queryKey: ['lead-activity'] })
    },
  })
}

// ---- Tasks ----

export function useStaffList() {
  return useQuery({ queryKey: ['staff-list'], queryFn: fetchStaff, staleTime: 5 * 60 * 1000 })
}

export function useTasksPage(filters: { search: string; status?: TaskStatusFilter; assigneeId?: string; taskType?: TaskType; excludeTaskType?: TaskType }) {
  return usePagedList({
    queryKey: ['tasks', 'paged', filters],
    fetchPage: (page) => fetchTasksPage({ page, ...filters }),
  })
}

export function useCreateTask() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateTaskInput) => createTask(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks'] }),
  })
}

export function useUpdateTask() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UpdateTaskInput }) => updateTask(id, patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks'] }),
  })
}

export function useSaveTaskWorkNotes() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, workNotes }: { id: string; workNotes: string | null }) => saveTaskWorkNotes(id, workNotes),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks'] }),
  })
}

export function useSetTaskStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskStatus }) => setTaskStatus(id, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks'] }),
  })
}

// ---- Subscriptions ----

export function useUpdateSubscription() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UpdateSubscriptionInput }) => updateSubscription(id, patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['subscriptions'] }),
  })
}

export function useCancelSubscription() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => cancelSubscription(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['subscriptions'] }),
  })
}

export function useSubscriptionsPage(filters: { search: string; status?: SubscriptionStatusFilter; salespersonId?: string }) {
  return usePagedList({
    queryKey: ['subscriptions', 'paged', filters],
    fetchPage: (page) => fetchSubscriptionsPage({ page, ...filters }),
  })
}

export function useRenewSubscription() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; endDate: string; startDate?: string; amount?: number; notes?: string; payment?: SubscriptionPaymentInput }) =>
      renewSubscription(id, input),
    // A renewal payment also changes this month's target and the payments list.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['subscriptions'] }),
        queryClient.invalidateQueries({ queryKey: ['payments'] }),
        queryClient.invalidateQueries({ queryKey: ['staff-targets'] }),
      ]),
  })
}

export function useRecordSubscriptionPayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string } & SubscriptionPaymentInput & { clientRequestId: string }) =>
      recordSubscriptionPayment(id, input),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['subscriptions'] }),
        queryClient.invalidateQueries({ queryKey: ['payments'] }),
        queryClient.invalidateQueries({ queryKey: ['staff-targets'] }),
      ]),
  })
}

/** Subscriptions that still owe money — listed with unpaid deals under Pending. */
export function usePendingSubscriptions() {
  return useQuery({
    queryKey: ['subscriptions', 'pending'],
    queryFn: async () => (await fetchSubscriptionsPage({ page: 1, perPage: 100, hasBalance: true })).items,
  })
}

/** Subscriptions for one customer (for the "For" picker on a payment). */
export function useContactSubscriptions(contactId: string) {
  return useQuery({
    queryKey: ['subscriptions', 'contact', contactId],
    queryFn: async () => (await fetchSubscriptionsPage({ page: 1, contactId })).items,
    staleTime: 30 * 1000,
  })
}

/** Sells a subscription and records its payment in one step (the Log payment form with a product). */
export function useSellSubscription() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SellSubscriptionInput) => sellSubscription(input),
    // The sale adds a payment, so this month's target and the payments list change too.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['subscriptions'] }),
        queryClient.invalidateQueries({ queryKey: ['payments'] }),
        queryClient.invalidateQueries({ queryKey: ['staff-targets'] }),
        queryClient.invalidateQueries({ queryKey: ['lead-activity'] }),
      ]),
  })
}

export function useMarkSubscriptionLost() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; reason: SubscriptionLostReason; note?: string }) =>
      markSubscriptionLost(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['subscriptions'] }),
  })
}

// ---- Meeting lifecycle ----

// A meeting action can also create a task or a follow-up, so refresh those lists too.
function useMeetingMutation<TVars>(fn: (vars: TVars) => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['meetings'] }),
        queryClient.invalidateQueries({ queryKey: ['tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['my-followups'] }),
      ]),
  })
}

export function useCompleteMeeting() {
  return useMeetingMutation(({ id, input }: { id: string; input: Parameters<typeof completeMeeting>[1] }) =>
    completeMeeting(id, input),
  )
}

export function useCancelMeeting() {
  return useMeetingMutation(({ id, input }: { id: string; input: Parameters<typeof cancelMeeting>[1] }) => cancelMeeting(id, input))
}

export function useRescheduleMeeting() {
  return useMeetingMutation(({ id, meetingTime }: { id: string; meetingTime: string }) => rescheduleMeeting(id, meetingTime))
}

export function useTransferMeeting() {
  return useMeetingMutation(({ id, input }: { id: string; input: Parameters<typeof transferMeeting>[1] }) => transferMeeting(id, input))
}

export function useUpdateMeetingDetails() {
  return useMeetingMutation(({ id, patch }: { id: string; patch: Parameters<typeof updateMeetingDetails>[1] }) =>
    updateMeetingDetails(id, patch),
  )
}

export function useMyTarget(month: number, year: number, staffId?: string) {
  return useQuery({ queryKey: ['my-target', month, year, staffId ?? null], queryFn: () => fetchMyTarget(month, year, staffId) })
}

// ---- Email (ZeptoMail) ----

export function useZeptomailStatus() {
  return useQuery({ queryKey: ['zeptomail-status'], queryFn: fetchZeptomailStatus })
}

export function useEmailTemplates() {
  return useQuery({ queryKey: ['email-templates'], queryFn: fetchEmailTemplates })
}

export function useEmailSendForm(mappingId: string, leadId: string) {
  return useQuery({
    queryKey: ['email-send-form', mappingId, leadId],
    queryFn: () => fetchEmailSendForm(mappingId, leadId),
    enabled: Boolean(mappingId) && Boolean(leadId),
    staleTime: 0,
  })
}

export function useEmailLogs(leadId: string) {
  return useQuery({ queryKey: ['email-logs', leadId], queryFn: () => fetchEmailLogs(leadId), enabled: Boolean(leadId) })
}

// ---- Bulk email ----

export function useSendBulkEmail() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Parameters<typeof sendBulkEmail>[0]) => sendBulkEmail(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['email-batches'] }),
  })
}

export function useEmailBatches(enabled = true) {
  return useQuery({ queryKey: ['email-batches', 'list'], queryFn: () => fetchEmailBatches(), enabled })
}

// Polls every 2s while the batch is still going, then stops.
export function useEmailBatch(id: string | null) {
  return useQuery({
    queryKey: ['email-batches', 'detail', id],
    queryFn: () => fetchEmailBatch(id as string),
    enabled: Boolean(id),
    refetchInterval: (query) => (query.state.data?.status === 'completed' ? false : 2000),
  })
}

export function useRetryFailedEmails() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => retryFailedEmails(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['email-batches'] }),
  })
}


export function useSendLeadEmail() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: sendLeadEmail,
    // Refresh on failure too: the backend records failed attempts, so history changes either way.
    onSettled: (_data, _err, vars) => queryClient.invalidateQueries({ queryKey: ['email-logs', vars.leadId] }),
  })
}

// ---- In-app notifications ----

const NOTIFICATIONS_KEY = ['notifications'] as const

// Polled so the header badge stays fresh; it's a tiny request.
export function useUnreadNotificationCount() {
  return useQuery({
    queryKey: [...NOTIFICATIONS_KEY, 'unread'],
    queryFn: fetchUnreadNotificationCount,
    refetchInterval: 30_000,
  })
}

export function useNotificationsPage(unreadOnly: boolean) {
  return usePagedList({
    queryKey: [...NOTIFICATIONS_KEY, 'list', { unreadOnly }],
    fetchPage: (page) => fetchNotificationsPage({ page, unreadOnly }),
  })
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  })
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  })
}

// ---- My performance ----

export function useMyActivity(range: { from: string; to: string } | null) {
  return useQuery({
    queryKey: ['my-activity', range],
    queryFn: () => fetchMyActivity(range as { from: string; to: string }),
    enabled: Boolean(range),
  })
}

export function useMyPerformance(period: PerformancePeriod, staffId: string) {
  return useQuery({
    queryKey: ['my-performance', staffId, period],
    queryFn: () => fetchMyPerformance(period, staffId),
    enabled: Boolean(staffId),
  })
}

export function useMyInteractions(period: PerformancePeriod, staffId: string) {
  return useQuery({
    queryKey: ['my-interactions', staffId, period],
    queryFn: () => fetchMyInteractions(staffId, period),
    enabled: Boolean(staffId),
  })
}

export function useMySales(staffId: string, month: number, year: number) {
  return useQuery({
    queryKey: ['my-sales', staffId, month, year],
    queryFn: () => fetchMySales(staffId, month, year),
    enabled: Boolean(staffId),
  })
}

export function useMyOpenChats(staffId?: string) {
  return useQuery({ queryKey: ['my-open-chats', staffId ?? null], queryFn: () => fetchMyOpenChats(staffId), refetchInterval: 60_000 })
}

// ---- Chat info panel (one conversation's contact) ----

export function useLeadForContact(contactId: string | null, phone: string) {
  return useQuery({
    queryKey: ['lead-for-contact', contactId],
    queryFn: () => fetchLeadForContact(contactId as string, phone),
    enabled: Boolean(contactId),
  })
}

export function useContactTasks(contactId: string | null) {
  return useQuery({
    queryKey: ['tasks', 'contact', contactId],
    queryFn: async () => (await fetchTasksPage({ page: 1, perPage: 30, contactId: contactId as string })).items,
    enabled: Boolean(contactId),
  })
}

export function useLeadNotes(leadId: string | null) {
  return useQuery({ queryKey: ['lead-notes', leadId], queryFn: () => fetchLeadNotes(leadId as string), enabled: Boolean(leadId) })
}

export function useAddLeadNote(leadId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (content: string) => createLeadNote(leadId as string, content),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['lead-notes', leadId] }),
  })
}

// ---- Booking links and free-time booking (staff side) ----

export function useEventTypes() {
  return useQuery({ queryKey: ['scheduling-event-types'], queryFn: fetchEventTypes })
}

export function useSchedulingProfile() {
  return useQuery({ queryKey: ['scheduling-profile'], queryFn: fetchSchedulingProfile })
}

export function useSetEventTypeActive() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => setEventTypeActive(id, isActive),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['scheduling-event-types'] }),
  })
}

export function useLinkDays(eventTypeId: string | null, tz: string, duration?: number) {
  return useQuery({
    queryKey: ['scheduling-link-days', eventTypeId, tz, duration],
    queryFn: () => fetchLinkDays(eventTypeId as string, tz, duration),
    enabled: Boolean(eventTypeId),
  })
}

export function useLinkSlots(eventTypeId: string | null, date: string | null, tz: string, duration?: number) {
  return useQuery({
    queryKey: ['scheduling-link-slots', eventTypeId, date, tz, duration],
    queryFn: () => fetchLinkSlots(eventTypeId as string, date as string, tz, duration),
    enabled: Boolean(eventTypeId && date),
  })
}

export function useBookForContact() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: bookForContact,
    onSuccess: () => {
      // A booking also creates a meeting.
      queryClient.invalidateQueries({ queryKey: ['meetings'] })
      queryClient.invalidateQueries({ queryKey: ['scheduling-link-slots'] })
      queryClient.invalidateQueries({ queryKey: ['scheduling-link-days'] })
      queryClient.invalidateQueries({ queryKey: ['lead-activity'] })
    },
  })
}

// ---- Quick replies ----

export function useQuickReplies(enabled = true) {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId)
  return useQuery({ queryKey: ['quick-replies', activeBusinessId], queryFn: fetchQuickReplies, enabled: enabled && Boolean(activeBusinessId), staleTime: 60 * 1000 })
}

export function useQuickReplyMutations() {
  const queryClient = useQueryClient()
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId)
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['quick-replies', activeBusinessId] })
  return {
    create: useMutation({ mutationFn: createQuickReply, onSuccess: refresh }),
    update: useMutation({ mutationFn: ({ id, input }: { id: string; input: QuickReplyInput }) => updateQuickReply(id, input), onSuccess: refresh }),
    remove: useMutation({ mutationFn: deleteQuickReply, onSuccess: refresh }),
  }
}

// ---- Tickets (the support desk) ----

export function useTicketSummary() {
  return useQuery({ queryKey: ['crm-tickets', 'summary'], queryFn: fetchTicketSummary })
}

export function useTicketsPage(filters: TicketListFilters) {
  return usePagedList({ queryKey: ['crm-tickets', 'paged', filters], fetchPage: (page) => fetchTicketsPage({ page, ...filters }) })
}

export function useTicket(id: string | undefined) {
  return useQuery({ queryKey: ['crm-tickets', 'detail', id], queryFn: () => fetchTicket(id as string), enabled: Boolean(id), retry: false })
}

export function useTicketMasters(kind: 'categories' | 'products') {
  return useQuery({ queryKey: ['crm-ticket-masters', kind], queryFn: () => fetchTicketMasters(kind), staleTime: 5 * 60 * 1000 })
}

// Any ticket change can move the counts and the list, so refresh the whole family.
function useTicketMutation<TVars>(fn: (vars: TVars) => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['crm-tickets'] }) })
}

export const useCreateTicket = () => useTicketMutation((input: CreateTicketInput) => createTicket(input))
export const useSetTicketStatus = () => useTicketMutation(({ id, status, reason }: { id: string; status: TicketStatus; reason?: string }) => setTicketStatus(id, status, reason))
export const useTriageTicket = () =>
  useTicketMutation(({ id, patch }: { id: string; patch: { priority?: TicketPriority; assignToStaffId?: string | null } }) => triageTicket(id, patch))
export const useAddTicketComment = () =>
  useTicketMutation(({ id, ...input }: { id: string; body: string; isInternal: boolean; files: File[] }) => addTicketComment(id, input))

export function useTicketPublicLink(enabled = true) {
  return useQuery({ queryKey: ['crm-tickets', 'public-link'], queryFn: fetchTicketPublicLink, enabled, staleTime: 5 * 60 * 1000 })
}

// ---- Task page ----

export function useTask(id: string | undefined) {
  return useQuery({ queryKey: ['tasks', 'one', id], queryFn: () => fetchTask(id as string), enabled: Boolean(id), retry: false })
}

export function useTaskTypes() {
  return useQuery({ queryKey: ['task-types'], queryFn: fetchTaskTypes, staleTime: 5 * 60 * 1000 })
}

export function useTaskComments(id: string) {
  // Polled so a reply shows up while the task page is open.
  return useQuery({ queryKey: ['tasks', 'comments', id], queryFn: () => fetchTaskComments(id), refetchInterval: 20_000 })
}

export function useAddTaskComment(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { body: string; imageUrls: string[] }) => addTaskComment(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks'] }),
  })
}

export function useTaskLogs(id: string) {
  return useQuery({ queryKey: ['tasks', 'logs', id], queryFn: () => fetchTaskLogs(id), refetchInterval: 30_000 })
}

export function useSaveTaskWorkImages() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, imageUrls }: { id: string; imageUrls: string[] }) => saveTaskWorkImages(id, imageUrls),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks'] }),
  })
}

export function useTaskSubtaskMutations(taskId: string) {
  const queryClient = useQueryClient()
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: ['tasks'] })
  return {
    add: useMutation({ mutationFn: (title: string) => addTaskSubtask(taskId, title), onSuccess }),
    update: useMutation({
      mutationFn: ({ subtaskId, ...patch }: { subtaskId: string; title?: string; done?: boolean }) => updateTaskSubtask(taskId, subtaskId, patch),
      onSuccess,
    }),
    remove: useMutation({ mutationFn: (subtaskId: string) => deleteTaskSubtask(taskId, subtaskId), onSuccess }),
  }
}

// Under 'my-leads' so every lead change that refreshes the Contacts list refreshes the board too.
export function useAllLeads() {
  return useQuery({ queryKey: ['my-leads', 'all'], queryFn: fetchAllLeads })
}

// ---- Raise priority ----

/** Everything a raise changes: the flag on tasks / follow-ups / meetings, the Home strip and the bell. */
function invalidateRaised(queryClient: ReturnType<typeof useQueryClient>) {
  for (const key of ['tasks', 'my-followups', 'meetings', 'priority-raises', 'notifications']) {
    queryClient.invalidateQueries({ queryKey: [key] })
  }
}

export function useRaisePriority() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { entityType: RaiseEntityType; entityId: string; note?: string }) => raisePriority(input),
    onSuccess: () => invalidateRaised(queryClient),
  })
}

/** Open items others have raised to me. */
export function useRaisedForMe() {
  return useQuery({ queryKey: ['priority-raises', 'mine'], queryFn: fetchRaisedForMe, refetchInterval: 60_000 })
}

export function useSearchPipelines(search: string, excludeCampaignId: string) {
  return useQuery({
    queryKey: ['search-pipelines', search, excludeCampaignId],
    queryFn: () => fetchSearchPipelines(search, excludeCampaignId),
    enabled: Boolean(search),
  })
}

/** A contact's name and numbers show on lead lists, the lead's page and the calling queue. */
function useRefreshContact() {
  const queryClient = useQueryClient()
  return (leadId: string) => {
    queryClient.invalidateQueries({ queryKey: ['my-leads'] })
    queryClient.invalidateQueries({ queryKey: ['campaign-leads'] })
    queryClient.invalidateQueries({ queryKey: ['next-queue-lead'] })
    queryClient.invalidateQueries({ queryKey: ['lead-activity', leadId] })
  }
}

export function useQuickEditLead() {
  const refresh = useRefreshContact()
  return useMutation({
    mutationFn: (input: QuickEditLeadInput) => quickEditLead(input),
    onSuccess: (_data, { id }) => refresh(id),
  })
}

export function useSetLeadAltPhone() {
  const refresh = useRefreshContact()
  return useMutation({
    mutationFn: ({ leadId, altPhone }: { leadId: string; altPhone: string | null }) => setLeadAltPhone(leadId, altPhone),
    onSuccess: (_data, { leadId }) => refresh(leadId),
  })
}
