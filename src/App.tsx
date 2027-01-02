import { lazy } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { LoginPage } from '@/features/auth/LoginPage'
import { RequireAuth } from '@/features/auth/RequireAuth'
import { RequireAdmin } from '@/features/auth/RequireAdmin'
import { ToastProvider } from '@/components/ui/ToastProvider'
import { useAndroidBackButton } from '@/lib/useAndroidBackButton'
import { AppShell } from '@/components/layout/AppShell'

// Pages are loaded on demand so each one ships as its own small JS chunk.
// The <Suspense> boundary lives in AppShell around <Outlet />.
const ContactTrashPage = lazy(() => import('@/features/contactTrash/ContactTrashPage').then((m) => ({ default: m.ContactTrashPage })))
const AdminPage = lazy(() => import('@/features/admin/AdminPage').then((m) => ({ default: m.AdminPage })))
const StaffListPage = lazy(() => import('@/features/team/StaffListPage').then((m) => ({ default: m.StaffListPage })))
const StaffAddPage = lazy(() => import('@/features/team/StaffAddPage').then((m) => ({ default: m.StaffAddPage })))
const StaffEditPage = lazy(() => import('@/features/team/StaffEditPage').then((m) => ({ default: m.StaffEditPage })))
const RolesPage = lazy(() => import('@/features/team/RolesPage').then((m) => ({ default: m.RolesPage })))
const RolePermissionsPage = lazy(() => import('@/features/team/RolePermissionsPage').then((m) => ({ default: m.RolePermissionsPage })))
const TeamPerformancePage = lazy(() => import('@/features/reports/TeamPerformancePage').then((m) => ({ default: m.TeamPerformancePage })))
const StaffReportPage = lazy(() => import('@/features/reports/StaffReportPage').then((m) => ({ default: m.StaffReportPage })))
const BusinessOverviewPage = lazy(() => import('@/features/reports/BusinessOverviewPage').then((m) => ({ default: m.BusinessOverviewPage })))
const LeadStatusPage = lazy(() => import('@/features/leadSetup/LeadStatusPage').then((m) => ({ default: m.LeadStatusPage })))
const FlagRequestsPage = lazy(() => import('@/features/flagRequests/FlagRequestsPage').then((m) => ({ default: m.FlagRequestsPage })))
const FlagsPage = lazy(() => import('@/features/leadSetup/FlagsPage').then((m) => ({ default: m.FlagsPage })))
const LabelsPage = lazy(() => import('@/features/leadSetup/LabelsPage').then((m) => ({ default: m.LabelsPage })))
const GroupsPage = lazy(() => import('@/features/leadSetup/GroupsPage').then((m) => ({ default: m.GroupsPage })))
const ProjectsPage = lazy(() => import('@/features/tasks/admin/ProjectsPage').then((m) => ({ default: m.ProjectsPage })))
const ProjectPage = lazy(() => import('@/features/tasks/admin/ProjectPage').then((m) => ({ default: m.ProjectPage })))
const TaskBoardPage = lazy(() => import('@/features/tasks/board/TaskBoardPage').then((m) => ({ default: m.TaskBoardPage })))
const ProjectNotesPage = lazy(() => import('@/features/tasks/notes/ProjectNotesPage').then((m) => ({ default: m.ProjectNotesPage })))
const LinkEditorPage = lazy(() => import('@/features/scheduling/admin/LinkEditorPage').then((m) => ({ default: m.LinkEditorPage })))
const CreateTemplatePage = lazy(() => import('@/features/templates/create/CreateTemplatePage').then((m) => ({ default: m.CreateTemplatePage })))
const CampaignFormPage = lazy(() => import('@/features/broadcast/create/CampaignFormPage').then((m) => ({ default: m.CampaignFormPage })))
const SequenceFormPage = lazy(() => import('@/features/sequences/form/SequenceFormPage').then((m) => ({ default: m.SequenceFormPage })))
const RulesPage = lazy(() => import('@/features/sequences/rules/RulesPage').then((m) => ({ default: m.RulesPage })))
const RuleFormPage = lazy(() => import('@/features/sequences/rules/RuleFormPage').then((m) => ({ default: m.RuleFormPage })))
const SequencesPage = lazy(() => import('@/features/sequences/SequencesPage').then((m) => ({ default: m.SequencesPage })))
const SequenceReportPage = lazy(() => import('@/features/sequences/SequenceReportPage').then((m) => ({ default: m.SequenceReportPage })))
const EmailBatchPage = lazy(() => import('@/features/broadcast/email/EmailBatchPage').then((m) => ({ default: m.EmailBatchPage })))
const EmailCampaignFormPage = lazy(() => import('@/features/broadcast/email/create/EmailCampaignFormPage').then((m) => ({ default: m.EmailCampaignFormPage })))
const AccountPage = lazy(() => import('@/features/account/AccountPage').then((m) => ({ default: m.AccountPage })))
const AutomationFormPage = lazy(() => import('@/features/emailSetup/AutomationFormPage').then((m) => ({ default: m.AutomationFormPage })))
const VoiceSettingsPage = lazy(() => import('@/features/voiceSettings/VoiceSettingsPage').then((m) => ({ default: m.VoiceSettingsPage })))
const VoiceCallsPage = lazy(() => import('@/features/voiceCalls/VoiceCallsPage').then((m) => ({ default: m.VoiceCallsPage })))
const VoiceCallPage = lazy(() => import('@/features/voiceCalls/VoiceCallPage').then((m) => ({ default: m.VoiceCallPage })))
const VoiceCampaignsPage = lazy(() => import('@/features/voiceCampaigns/VoiceCampaignsPage').then((m) => ({ default: m.VoiceCampaignsPage })))
const NewCampaignPage = lazy(() => import('@/features/voiceCampaigns/NewCampaignPage').then((m) => ({ default: m.NewCampaignPage })))
const VoiceCampaignPage = lazy(() => import('@/features/voiceCampaigns/VoiceCampaignPage').then((m) => ({ default: m.VoiceCampaignPage })))
const VoiceReportsPage = lazy(() => import('@/features/voiceCalls/VoiceReportsPage').then((m) => ({ default: m.VoiceReportsPage })))
const PurposeFormPage = lazy(() => import('@/features/voiceSettings/PurposeFormPage').then((m) => ({ default: m.PurposeFormPage })))
const AiAgentsPage = lazy(() => import('@/features/aiAgents/AiAgentsPage').then((m) => ({ default: m.AiAgentsPage })))
const AgentFormPage = lazy(() => import('@/features/aiAgents/AgentFormPage').then((m) => ({ default: m.AgentFormPage })))
const AiSettingsPage = lazy(() => import('@/features/aiSettings/AiSettingsPage').then((m) => ({ default: m.AiSettingsPage })))
const WhatsAppConnectionPage = lazy(() => import('@/features/whatsappConnection/WhatsAppConnectionPage').then((m) => ({ default: m.WhatsAppConnectionPage })))
const IntegrationsPage = lazy(() => import('@/features/integrations/IntegrationsPage').then((m) => ({ default: m.IntegrationsPage })))
const GoogleReturnPage = lazy(() => import('@/features/integrations/GoogleReturnPage').then((m) => ({ default: m.GoogleReturnPage })))
const EmailSetupPage = lazy(() => import('@/features/emailSetup/EmailSetupPage').then((m) => ({ default: m.EmailSetupPage })))
const ApiKeysPage = lazy(() => import('@/features/apiKeys/ApiKeysPage').then((m) => ({ default: m.ApiKeysPage })))
const ApiKeyFormPage = lazy(() => import('@/features/apiKeys/ApiKeyFormPage').then((m) => ({ default: m.ApiKeyFormPage })))
const BusinessesPage = lazy(() => import('@/features/account/BusinessesPage').then((m) => ({ default: m.BusinessesPage })))
const AddBusinessPage = lazy(() => import('@/features/account/AddBusinessPage').then((m) => ({ default: m.AddBusinessPage })))
const BroadcastsPage = lazy(() => import('@/features/broadcast/BroadcastsPage').then((m) => ({ default: m.BroadcastsPage })))
const CampaignReportPage = lazy(() => import('@/features/broadcast/CampaignReportPage').then((m) => ({ default: m.CampaignReportPage })))
const TemplatesPage = lazy(() => import('@/features/templates/TemplatesPage').then((m) => ({ default: m.TemplatesPage })))
const FlowViewerPage = lazy(() => import('@/features/automation/viewer/FlowViewerPage').then((m) => ({ default: m.FlowViewerPage })))
const BotActivityPage = lazy(() => import('@/features/automation/admin/BotActivityPage').then((m) => ({ default: m.BotActivityPage })))
const SchedulingPage = lazy(() => import('@/features/scheduling/admin/SchedulingPage').then((m) => ({ default: m.SchedulingPage })))
const TicketSetupPage = lazy(() => import('@/features/tickets/admin/TicketSetupPage').then((m) => ({ default: m.TicketSetupPage })))
const CollectPaymentsPage = lazy(() => import('@/features/collect/CollectPaymentsPage').then((m) => ({ default: m.CollectPaymentsPage })))
const ProductsPage = lazy(() => import('@/features/products/ProductsPage').then((m) => ({ default: m.ProductsPage })))
const PipelineFormPage = lazy(() => import('@/features/campaigns/admin/PipelineFormPage').then((m) => ({ default: m.PipelineFormPage })))
const PipelineSettingsPage = lazy(() => import('@/features/campaigns/admin/PipelineSettingsPage').then((m) => ({ default: m.PipelineSettingsPage })))
const UploadLeadsPage = lazy(() => import('@/features/campaigns/admin/UploadLeadsPage').then((m) => ({ default: m.UploadLeadsPage })))
const AddExistingLeadsPage = lazy(() => import('@/features/campaigns/admin/AddExistingLeadsPage').then((m) => ({ default: m.AddExistingLeadsPage })))
const PipelineCallLogsPage = lazy(() => import('@/features/campaigns/reports/PipelineCallLogsPage').then((m) => ({ default: m.PipelineCallLogsPage })))
const CampaignPerformancePage = lazy(() => import('@/features/campaigns/reports/CampaignPerformancePage').then((m) => ({ default: m.CampaignPerformancePage })))
const SalesDashboardPage = lazy(() => import('@/features/campaigns/reports/SalesDashboardPage').then((m) => ({ default: m.SalesDashboardPage })))
const HomePage = lazy(() => import('@/features/home/HomePage').then((m) => ({ default: m.HomePage })))
const ImportContactsPage = lazy(() => import('@/features/contacts/admin/ImportContactsPage').then((m) => ({ default: m.ImportContactsPage })))
const AddContactPage = lazy(() => import('@/features/contacts/AddContactPage').then((m) => ({ default: m.AddContactPage })))
const MenuPage = lazy(() => import('@/features/home/MenuPage').then((m) => ({ default: m.MenuPage })))
const CampaignsPage = lazy(() => import('@/features/campaigns/CampaignsPage').then((m) => ({ default: m.CampaignsPage })))
const CampaignLeadsPage = lazy(() => import('@/features/campaigns/CampaignLeadsPage').then((m) => ({ default: m.CampaignLeadsPage })))
const LeadCallingPage = lazy(() => import('@/features/calling/LeadCallingPage').then((m) => ({ default: m.LeadCallingPage })))
const FollowupsPage = lazy(() => import('@/features/followups/FollowupsPage').then((m) => ({ default: m.FollowupsPage })))
const AddFollowupPage = lazy(() => import('@/features/followups/AddFollowupPage').then((m) => ({ default: m.AddFollowupPage })))
const FollowupDetailPage = lazy(() => import('@/features/followups/FollowupDetailPage').then((m) => ({ default: m.FollowupDetailPage })))
const ContactsPage = lazy(() => import('@/features/contacts/ContactsPage').then((m) => ({ default: m.ContactsPage })))
const ContactDetailPage = lazy(() => import('@/features/contacts/ContactDetailPage').then((m) => ({ default: m.ContactDetailPage })))
const CallLogsPage = lazy(() => import('@/features/callLogs/CallLogsPage').then((m) => ({ default: m.CallLogsPage })))
const DealsPage = lazy(() => import('@/features/deals/DealsPage').then((m) => ({ default: m.DealsPage })))
const AddDealPage = lazy(() => import('@/features/deals/AddDealPage').then((m) => ({ default: m.AddDealPage })))
const DealDetailPage = lazy(() => import('@/features/deals/DealDetailPage').then((m) => ({ default: m.DealDetailPage })))
const MeetingsPage = lazy(() => import('@/features/meetings/MeetingsPage').then((m) => ({ default: m.MeetingsPage })))
const AddMeetingPage = lazy(() => import('@/features/meetings/AddMeetingPage').then((m) => ({ default: m.AddMeetingPage })))
const MeetingDetailPage = lazy(() => import('@/features/meetings/MeetingDetailPage').then((m) => ({ default: m.MeetingDetailPage })))
const EditMeetingPage = lazy(() => import('@/features/meetings/EditMeetingPage').then((m) => ({ default: m.EditMeetingPage })))
const MeetingActionPage = lazy(() => import('@/features/meetings/MeetingActionPage').then((m) => ({ default: m.MeetingActionPage })))
const BookingLinksPage = lazy(() => import('@/features/meetings/BookingLinksPage').then((m) => ({ default: m.BookingLinksPage })))
const SubscriptionsPage = lazy(() => import('@/features/subscriptions/SubscriptionsPage').then((m) => ({ default: m.SubscriptionsPage })))
const LeadBoardPage = lazy(() => import('@/features/leads/LeadBoardPage').then((m) => ({ default: m.LeadBoardPage })))
const TasksPage = lazy(() => import('@/features/tasks/TasksPage').then((m) => ({ default: m.TasksPage })))
const TaskDetailPage = lazy(() => import('@/features/tasks/TaskDetailPage').then((m) => ({ default: m.TaskDetailPage })))
const TaskFormPage = lazy(() => import('@/features/tasks/TaskFormPage').then((m) => ({ default: m.TaskFormPage })))
const TicketsPage = lazy(() => import('@/features/tickets/TicketsPage').then((m) => ({ default: m.TicketsPage })))
const TicketCreatePage = lazy(() => import('@/features/tickets/TicketCreatePage').then((m) => ({ default: m.TicketCreatePage })))
const TicketDetailPage = lazy(() => import('@/features/tickets/TicketDetailPage').then((m) => ({ default: m.TicketDetailPage })))
const TargetPage = lazy(() => import('@/features/target/TargetPage').then((m) => ({ default: m.TargetPage })))
const PaymentsPage = lazy(() => import('@/features/payments/PaymentsPage').then((m) => ({ default: m.PaymentsPage })))
const PaymentDetailPage = lazy(() => import('@/features/payments/PaymentDetailPage').then((m) => ({ default: m.PaymentDetailPage })))
const PendingPaymentPage = lazy(() => import('@/features/payments/PendingPaymentPage').then((m) => ({ default: m.PendingPaymentPage })))
const AddPaymentPage = lazy(() => import('@/features/payments/AddPaymentPage').then((m) => ({ default: m.AddPaymentPage })))
const CallRecordingSettingsPage = lazy(() =>
  import('@/features/settings/CallRecordingSettingsPage').then((m) => ({ default: m.CallRecordingSettingsPage })),
)
const InboxPage = lazy(() => import('@/features/inbox/InboxPage').then((m) => ({ default: m.InboxPage })))
const ConversationPage = lazy(() => import('@/features/inbox/ConversationPage').then((m) => ({ default: m.ConversationPage })))
const TeamChatPage = lazy(() => import('@/features/teamChat/TeamChatPage').then((m) => ({ default: m.TeamChatPage })))
const TeamChatThreadPage = lazy(() => import('@/features/teamChat/TeamChatThreadPage').then((m) => ({ default: m.TeamChatThreadPage })))
const MyPerformancePage = lazy(() => import('@/features/performance/MyPerformancePage').then((m) => ({ default: m.MyPerformancePage })))
const NotificationsPage = lazy(() => import('@/features/notifications/NotificationsPage').then((m) => ({ default: m.NotificationsPage })))

export default function App() {
  useAndroidBackButton()
  return (
    <ToastProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<RequireAuth />}>
          {/* Where Google's window ends up after signing in; it closes itself. */}
          <Route path="/control-panel/integrations" element={<GoogleReturnPage />} />
          <Route element={<AppShell />}>
            <Route path="/home" element={<HomePage />} />
            <Route path="/menu" element={<MenuPage />} />
            {/* Admin pages go inside this guard. */}
            <Route element={<RequireAdmin />}>
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/contacts/import" element={<ImportContactsPage />} />
              <Route path="/campaigns/new" element={<PipelineFormPage />} />
              <Route path="/campaigns/dashboard" element={<SalesDashboardPage />} />
              <Route path="/campaigns/performance" element={<CampaignPerformancePage />} />
              <Route path="/campaigns/:campaignId/call-logs" element={<PipelineCallLogsPage />} />
              <Route path="/campaigns/:campaignId/edit" element={<PipelineFormPage />} />
              <Route path="/campaigns/:campaignId/settings" element={<PipelineSettingsPage />} />
              <Route path="/campaigns/:campaignId/upload" element={<UploadLeadsPage />} />
              <Route path="/campaigns/:campaignId/add-existing" element={<AddExistingLeadsPage />} />
              <Route path="/admin/performance" element={<TeamPerformancePage />} />
              <Route path="/admin/performance/:staffId" element={<StaffReportPage />} />
              <Route path="/admin/overview" element={<BusinessOverviewPage />} />
              <Route path="/admin/lead-status" element={<LeadStatusPage />} />
              <Route path="/admin/flags" element={<FlagsPage />} />
              <Route path="/admin/labels" element={<LabelsPage />} />
              <Route path="/admin/groups" element={<GroupsPage />} />
              <Route path="/admin/trash" element={<ContactTrashPage />} />
              <Route path="/admin/products" element={<ProductsPage />} />
              <Route path="/admin/collect" element={<CollectPaymentsPage />} />
              <Route path="/admin/ticket-setup" element={<TicketSetupPage />} />
              <Route path="/admin/scheduling" element={<SchedulingPage />} />
              <Route path="/admin/bots" element={<BotActivityPage />} />
              <Route path="/admin/bots/replies/:replyId" element={<FlowViewerPage />} />
              <Route path="/admin/templates" element={<TemplatesPage />} />
              <Route path="/admin/sequences" element={<SequencesPage />} />
              <Route path="/admin/sequences/:sequenceId" element={<SequenceReportPage />} />
              <Route path="/admin/sequences/new" element={<SequenceFormPage />} />
              <Route path="/admin/sequences/:sequenceId/edit" element={<SequenceFormPage />} />
              <Route path="/admin/sequences/:sequenceId/rules" element={<RulesPage />} />
              <Route path="/admin/sequences/:sequenceId/rules/new" element={<RuleFormPage />} />
              <Route path="/admin/sequences/:sequenceId/rules/:ruleId" element={<RuleFormPage />} />
              <Route path="/admin/broadcasts" element={<BroadcastsPage />} />
              <Route path="/admin/broadcasts/:campaignId" element={<CampaignReportPage />} />
              <Route path="/admin/broadcasts/new" element={<CampaignFormPage />} />
              <Route path="/admin/broadcasts/email/new" element={<EmailCampaignFormPage />} />
              <Route path="/admin/broadcasts/email/:batchId" element={<EmailBatchPage />} />
              <Route path="/admin/broadcasts/:campaignId/edit" element={<CampaignFormPage />} />
              <Route path="/admin/templates/new" element={<CreateTemplatePage />} />
              <Route path="/meetings/links/new" element={<LinkEditorPage />} />
              <Route path="/meetings/links/:linkId/edit" element={<LinkEditorPage />} />
              <Route path="/admin/projects" element={<ProjectsPage />} />
              <Route path="/admin/projects/:projectId" element={<ProjectPage />} />
              <Route path="/admin/account" element={<AccountPage />} />
              <Route path="/admin/whatsapp" element={<WhatsAppConnectionPage />} />
              <Route path="/admin/ai" element={<AiSettingsPage />} />
              <Route path="/admin/ai/agents" element={<AiAgentsPage />} />
              <Route path="/admin/ai/agents/new" element={<AgentFormPage />} />
              <Route path="/admin/ai/agents/:agentId" element={<AgentFormPage />} />
              <Route path="/admin/voice" element={<VoiceSettingsPage />} />
              <Route path="/admin/voice/calls" element={<VoiceCallsPage />} />
              <Route path="/admin/voice/calls/:callId" element={<VoiceCallPage />} />
              <Route path="/admin/voice/reports" element={<VoiceReportsPage />} />
              <Route path="/admin/voice/campaigns" element={<VoiceCampaignsPage />} />
              <Route path="/admin/voice/campaigns/new" element={<NewCampaignPage />} />
              <Route path="/admin/voice/campaigns/:campaignId" element={<VoiceCampaignPage />} />
              <Route path="/admin/voice/purposes/new" element={<PurposeFormPage />} />
              <Route path="/admin/voice/purposes/:purposeId/edit" element={<PurposeFormPage />} />
              <Route path="/admin/integrations" element={<IntegrationsPage />} />
              <Route path="/admin/email" element={<EmailSetupPage />} />
              <Route path="/admin/email/automations/new" element={<AutomationFormPage />} />
              <Route path="/admin/email/automations/:automationId/edit" element={<AutomationFormPage />} />
              <Route path="/admin/api-keys" element={<ApiKeysPage />} />
              <Route path="/admin/api-keys/new" element={<ApiKeyFormPage />} />
              <Route path="/admin/api-keys/:keyId/edit" element={<ApiKeyFormPage />} />
              <Route path="/admin/businesses" element={<BusinessesPage />} />
              <Route path="/admin/businesses/new" element={<AddBusinessPage />} />
              <Route path="/admin/staff" element={<StaffListPage />} />
              <Route path="/admin/staff/new" element={<StaffAddPage />} />
              <Route path="/admin/staff/:staffId" element={<StaffEditPage />} />
              <Route path="/admin/roles" element={<RolesPage />} />
              <Route path="/admin/roles/:roleId" element={<RolePermissionsPage />} />
            </Route>
            <Route path="/campaigns" element={<CampaignsPage />} />
            <Route path="/campaigns/:campaignId/leads" element={<CampaignLeadsPage />} />
            <Route path="/campaigns/:campaignId/call/:leadId" element={<LeadCallingPage />} />
            <Route path="/contacts" element={<ContactsPage />} />
            <Route path="/contacts/new" element={<AddContactPage />} />
            <Route path="/flags" element={<FlagRequestsPage />} />
            <Route path="/contacts/:leadId" element={<ContactDetailPage />} />
            <Route path="/inbox" element={<InboxPage />} />
            <Route path="/inbox/:conversationId" element={<ConversationPage />} />
            <Route path="/followups" element={<FollowupsPage />} />
            <Route path="/followups/new" element={<AddFollowupPage />} />
            <Route path="/followups/:followupId" element={<FollowupDetailPage />} />
            <Route path="/call-logs" element={<CallLogsPage />} />
            <Route path="/deals" element={<DealsPage />} />
            <Route path="/deals/new" element={<AddDealPage />} />
            <Route path="/deals/:dealId" element={<DealDetailPage />} />
            <Route path="/meetings" element={<MeetingsPage />} />
            <Route path="/meetings/links" element={<BookingLinksPage />} />
            <Route path="/meetings/new" element={<AddMeetingPage />} />
            <Route path="/meetings/:meetingId" element={<MeetingDetailPage />} />
            <Route path="/meetings/:meetingId/edit" element={<EditMeetingPage />} />
            <Route path="/meetings/:meetingId/complete" element={<MeetingActionPage kind="complete" />} />
            <Route path="/meetings/:meetingId/reschedule" element={<MeetingActionPage kind="reschedule" />} />
            <Route path="/meetings/:meetingId/transfer" element={<MeetingActionPage kind="transfer" />} />
            <Route path="/subscriptions" element={<SubscriptionsPage />} />
            <Route path="/lead-board" element={<LeadBoardPage />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/tasks/board" element={<TaskBoardPage />} />
            <Route path="/tasks/projects/:projectId/notes" element={<ProjectNotesPage />} />
            <Route path="/tasks/new" element={<TaskFormPage />} />
            <Route path="/tasks/:taskId/edit" element={<TaskFormPage />} />
            <Route path="/tasks/:taskId" element={<TaskDetailPage />} />
            <Route path="/tickets" element={<TicketsPage />} />
            <Route path="/tickets/new" element={<TicketCreatePage />} />
            <Route path="/tickets/:ticketId" element={<TicketDetailPage />} />
            <Route path="/target" element={<TargetPage />} />
            <Route path="/payments" element={<PaymentsPage />} />
            <Route path="/payments/new" element={<AddPaymentPage />} />
            <Route path="/payments/pending/:pendingKey" element={<PendingPaymentPage />} />
            <Route path="/payments/:paymentId" element={<PaymentDetailPage />} />
            <Route path="/team-chat" element={<TeamChatPage />} />
            <Route path="/team-chat/:channelId" element={<TeamChatThreadPage />} />
            <Route path="/performance" element={<MyPerformancePage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/settings/call-recording" element={<CallRecordingSettingsPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </ToastProvider>
  )
}
