import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onRequest, onCall } from 'firebase-functions/v2/https';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import {
  createIyzicoCheckoutSession,
} from './payments/iyzico_checkout';
import {
  createChangeOrderCheckoutSession,
} from './payments/change_order_checkout';
import {
  iyzicoPaymentCallback,
} from './payments/iyzico_callback';
import {
  retrieveIyzicoPaymentStatus,
} from './payments/payment_status';
import { ensureIyzicoSubMerchant } from './payments/iyzico_submerchant';
import { approveIyzicoProviderRelease, adminReleaseJobPayout } from './payments/iyzico_release';
import { setMyPaymentIdentity } from './payments/customer_payment_identity';
import { listStaffPayments, reconcileIyzicoPayment } from './payments/reconcile_iyzico_payment';
import { verifyIyzicoPaymentForJob } from './payments/payment_verification';
import { adminRefundJobPayment, reverseIyzicoPayment } from './payments/iyzico_reversal';
import {
  getProviderFinanceProfile,
  listProviderFinanceReviews,
  listAllProviderFinanceStatuses,
  saveProviderFinanceProfile,
  reviewProviderFinanceProfile,
  createProviderWithdrawalRequest,
  reviewStrictSandboxCompany,
  repairStrictSandboxFinanceIsolation,
} from './payments/provider_finance_profile';
import {createExpenseVoucher, advanceExpenseVoucher, getExpenseVoucherPrintDocument, listMyExpenseVouchers, listPayoutDocuments} from './payments/expense_voucher';
import {
  notifyJobCreated,
  notifyJobStatusChanged,
  notifyMessageReceived,
  notifyOfferAccepted,
  notifyOfferReceived,
  notifyPaymentStatus,
  notifyProviderApplicationStatus,
} from './notifications/notification_triggers_helpers';
import { offerReceivedCopy } from './notifications/offer_received_copy';
import {
  createInAppNotification,
  dispatchNotification,
  cancelNotificationReminders,
  sendTestEmailNotification,
} from './notifications/dispatch_notification_callable';
import { processNotificationReminders } from './notifications/reminder_worker';
import { providerOnboardingNurtureCron, adminRunProviderOnboardingNurture } from './marketplace/provider_onboarding_nurture';
import { providerOutreachAutomation } from './marketplace/provider_outreach';
import { providerReviewAutomation, providerReviewDocsAutomation } from './admin/provider_review_automation';
import { providerDocumentNudgeCron } from './marketplace/provider_document_nudge';
import { providerLeadFirstCall, providerLeadFollowUpCron, providerLeadFollowUpDigestCron } from './marketplace/provider_lead_follow_up';
import { providerFinanceNurtureCron, adminRunProviderFinanceNurture } from './payments/provider_finance_nurture';
import { customerOnboardingNurtureCron, adminRunCustomerOnboardingNurture } from './marketplace/customer_onboarding_nurture';
import { repairAllUserNotificationSettings } from './notifications/repair_notification_settings_callable';
import { NOTIFICATION_CHANNEL_SECRETS } from './notifications/notification_secrets';
import { notifyStaffOfEvent } from './notifications/staff_alert';
import { notifyStaffOfProviderDocuments } from './notifications/provider_submission_alert';
import { sendPushToUser } from './notifications/push_provider';
import { notifyJobStatusStep } from './notifications/job_status_notice';
import { isCancelledJobStatus } from './marketplace/job_cancelled_statuses';
import { releaseProviderFromJob } from './marketplace/provider_job_lock';
import { refreshUstaTierQuietly, ustaTierCron } from './marketplace/usta_tier';
import { createOfferAdminFinancials } from './pricing/offer_admin_financials';
import {
  seedSimpleTestAccounts,
  seedTestAccounts,
  verifyTestAccounts,
  checkTestAccountsHealth,
  checkSimpleTestAccountsHealth,
} from './test_accounts/seed_test_accounts_callable';
import { createTestLoginToken } from './test_accounts/create_test_login_token';
import {
  createOrRepairSuperTestAccount,
  ensureSuperTestAccount,
  startSuperTestRun,
  repairSuperTestRun,
  repairSuperTestPrimaryCategory,
  resetSuperTestRun,
  cleanupSuperTestData,
  diagnoseSuperTestRun,
  clearOwnTestAccountFlag,
} from './test_accounts/super_test_account';
import { announcesToProviders, providersToAlert } from './marketplace/new_job_alert';
import { loadApprovedProviders } from './marketplace/resolve_service_availability';
import { createCustomerJobRequest } from './marketplace/create_customer_job_request';
import {
  cancelCustomerJob,
  reconcileCustomerActiveFlow,
} from './marketplace/customer_job_cancellation';
import { releaseCustomerActiveFlow } from './marketplace/customer_active_flow';
import { CUSTOMER_JOB_TERMINAL_STATUSES } from './marketplace/customer_open_jobs_policy';
import { submitProviderOffer } from './marketplace/submit_provider_offer';
import { submitProviderQuickLead } from './marketplace/provider_quick_lead';
import { submitCustomerQuickLead } from './marketplace/customer_quick_lead';
import { customerLeadFollowUpCron } from './marketplace/customer_lead_follow_up';
import { customerRequestLink, customerRequestLinkCron } from './marketplace/customer_request_link';
import { updateProviderOffer } from './marketplace/update_provider_offer';
import { announceFixedPriceOrder, settleFixedPriceOrder } from './marketplace/fixed_price_orders';
import { inviteProviderToCleanzaJob } from './marketplace/cleanza_job_invite';
import {
  CLEANZA_QUOTE_OFFER,
  closeCleanzaQuotes,
  declineCleanzaQuote,
  presentCleanzaQuotes,
  requestCleanzaQuotes,
  submitCleanzaQuote,
} from './marketplace/cleanza_quote_requests';
import {
  assignStrategicFieldAdvisor,
  decideProjectDeskCase,
  getCustomerProjectDeskStatus,
  getProjectDeskCard,
  listProjectDeskQueue,
  proposeProjectStagedPaymentPlan,
  publishProjectDeskJob,
  submitAdvisorRecommendation,
} from './marketplace/project_desk_system';
import { searchMarketplaceProviders } from './marketplace/marketplace_search';
import {
  claimVerifiedPhone,
  auditPhoneIdentityConflicts,
  separateBuyerOwnerUid,
} from './identity/phone_identity_registry';
import { sendPhoneOtp, verifyPhoneOtp } from './identity/phone_otp';
import {
  saveCustomerPriceEstimate,
  listCustomerPriceEstimates,
  getCustomerPriceEstimateRecord,
} from './customer/customer_price_estimate_history';
import {
  submitCustomerPriceResearch,
  listCustomerPriceResearch,
  getCustomerPriceResearch,
  cancelCustomerPriceResearch,
  listProviderPriceResearchFeed,
  submitProviderPriceIndication,
  convertPriceResearchToJob,
} from './marketplace/customer_price_research';
import {
  listCustomerSavedAddresses,
  upsertCustomerSavedAddress,
  archiveCustomerSavedAddress,
} from './customer/customer_address_system';
import {
  sendPlatformMessage,
  markPlatformMessagesRead,
  reportPlatformMessage,
  blockPlatformParticipant,
  getPlatformUnreadCount,
} from './messaging/platform_message_system';
import { checkCustomerServiceAvailability } from './marketplace/check_customer_service_availability_callable';
import { acceptOfferForJob } from './marketplace/accept_offer_for_job';
import { markMockPaymentReceived } from './payments/mark_mock_payment_received';
import { completeMockJobPayment } from './payments/complete_mock_job_payment';
import { confirmJobOtp } from './payments/confirm_job_otp';
import { advanceProviderWorkflow } from './marketplace/advance_provider_workflow';
import {
  recordJobEvidenceStage,
  approveJobQualityReview,
  requestJobCorrection,
  submitJobCorrection,
  createJobIncident,
  resolveJobIncident,
  acceptContractChangeOrder,
  activateContractChangeOrderMockPayment,
  rejectContractChangeOrder,
  markJobCancellationMockState,
  adminForceCompleteJob,
  resendJobOtp,
} from './marketplace/phase10_closure';
import {
  createBroadcastCampaign,
  sendBroadcastCampaign,
} from './notifications/broadcast_campaign';
import {
  seedLegalTestTemplates,
  generateLegalDocumentInstance,
  acceptLegalDocument,
  verifyLegalDocumentHash,
  createContractChangeOrder,
  createLegalDisputeCase,
} from './legal/contract_engine';
import {
  recordLegalReleaseAcceptance,
  withdrawLegalReleaseConsent,
} from './legal/legal_release';
import { resetPrelaunchTransactionalData } from './test_accounts/reset_prelaunch_transactional';
import { resetSandboxCustomerJobTestState } from './test_accounts/reset_sandbox_customer_job_test_state';
import {
  submitDiscoveryOperatorRequest,
  selectDiscoveryOperator,
  advanceDiscoveryWorkflow,
  repairStuckDiscoveryJobs,
} from './marketplace/discovery_operator_requests';
import {
  submitDiscoveryReportWithWorkplan,
  approveWorkPlanJobsForPublishing,
  requestWorkPlanRevision,
  selectCustomerExecutionModel,
  approveChildJobScope,
  regenerateWorkPlanDrafts,
  repairStuckImplementationWorkplan,
} from './marketplace/discovery_workplan';
import {
  createTeam,
  inviteTeamMember,
  respondTeamInvitation,
  submitTeamForReview,
  adminReviewTeam,
  publishTeamProjectPackage,
  submitTeamProjectOffer,
  acceptTeamProjectOffer,
  ensureSuperTestTeam,
  transferTeamLeadership,
  evaluateTeamPackageEligibility,
  repairActiveSuperTestPackageEligibility,
  repairSubmittedTeamOfferCustomerVisibility,
  createProjectExecutionModelChangeRequest,
} from './marketplace/team_system';
import {
  markTeamProjectMockPayment,
  assignTeamProjectMember,
  updateTeamAssignmentFieldStatus,
  createTeamProjectEvidence,
  leaderReviewTeamAssignment,
  customerApproveTeamMilestone,
  resendTeamMilestoneOtp,
  createTeamProjectIssue,
  finalizeTeamProject,
  submitTeamProjectRating,
  diagnoseTeamFlow,
} from './marketplace/team_execution';
import {
  listDiscoverableTeams,
  getPublicTeamProfile,
  updateTeamRecruitmentStatus,
  submitTeamMembershipRequest,
  withdrawTeamMembershipRequest,
  resolveTeamMembershipRequest,
  leaveTeam,
  removeTeamMember,
  updateMemberRosterRole,
  updateMemberAvailability,
  sendTeamChannelMessage,
  countMyTeamMemberships,
} from './marketplace/team_membership_network';
import { createOrganization, inviteOrganizationMember } from './marketplace/organization_system';
import { getCorporateJobInvoiceData } from './marketplace/corporate_invoice';
import { getJobInvoiceRecord } from './marketplace/job_invoice';
import { listCustomerInvoiceHelperItems, markCustomerInvoiceHandled } from './marketplace/customer_invoice_helper';
import {
  createMaintenancePlan,
  setMaintenancePlanStatus,
  generateMaintenanceOccurrence,
  createCorporateRequest,
  approveCorporateRequest,
  recordCorporateServiceReport,
} from './marketplace/corporate_recurring_system';
import { markCorporateMockPayment } from './marketplace/corporate_payment';
import { checkCorporateSlaBreaches } from './marketplace/corporate_sla_monitor';
import { evaluateRegulatedProviderEligibility } from './marketplace/regulated_credentials';
import { submitProviderCapabilityRequest } from './marketplace/regulated_work_gate';
import { submitJobReview } from './marketplace/job_reviews';
import {
  autoConfirmProductOrders,
  cancelProductOrder,
  createProductOrder,
  expireProductOrders,
  markProductInstalled,
  quoteProductOrder,
  respondProductOrder,
} from './marketplace/product_orders';
import { declareProductWithdrawal } from './marketplace/product_withdrawal';
import {
  reviewProductListing,
  setProductListingAvailability,
  setProductListingFeatured,
  setProviderInstallZones,
  upsertProductListing,
  productSellerTerms,
} from './marketplace/product_catalog';
import { attachProductInvoice, getProductInvoiceInfo } from './marketplace/product_invoice';
import { listCommissionInvoices, markCommissionInvoice } from './payments/commission_invoices';
import { institutionJobReminders, institutionJobs } from './marketplace/institution_jobs';
import { getProductSalesPage } from './marketplace/product_sales_page';
import {
  fixedPriceReminder,
  getFixedPriceComparison,
  getMyFixedPrices,
  getPublicProviderProfile,
  listProviderFixedPrices,
  markFixedPriceContact,
  setMyFixedPrices,
  suggestFixedPriceJob,
} from './marketplace/fixed_price_catalog';
import { providerServiceArea, reviewProviderServiceArea } from './marketplace/provider_service_area';
import { listUstaFollowUps, recordUstaFollowUp } from './marketplace/usta_follow_up';
import { setProviderTravelCity } from './marketplace/provider_travel_city';
import {
  setProviderCapabilityStatus,
  listProviderCapabilityRequests,
  setRegulatedWorkGateMode,
  setProviderAccountStatus,
  adminBackfillPendingProviderStatus,
  closeProviderAccount,
  setVerificationDocumentStatus,
  adminReleaseProviderActiveJobLock,
} from './admin/provider_capability_admin';
import { dispatchJobToInternalTeam, isDispatchableJob, reassignInternalTeamJob, setInternalTeamMembership, updateInternalTeamOfferPrice } from './admin/internal_team_dispatch';
import { purgeTestAccounts } from './test_accounts/purge_test_accounts';
import { listTeamPayoutOverview, markTeamPayoutSharePaid, setTeamPayoutShares } from './admin/team_payout_shares';
import { systemHealthMonitor } from './admin/system_health_monitor';
import {
  sendDailyAgentActivityReport,
  sendAgentActivityReportNow,
} from './admin/agent_activity_report';
import {
  sendCrmWeeklyRedTeamReport,
  sendCrmWeeklyRedTeamReportNow,
} from './admin/crm_weekly_report';
import { adCoverageReportCron, sendAdCoverageReportNow } from './growth/ad_coverage_report';
import { processPendingProviderApplicationCases } from './admin/crm_backlog_sweep';
import {
  applyLeaderboardRewardsCron,
  getProviderLeaderboard,
  listPendingLeaderboardRewards,
  markLeaderboardRebateSettled,
  markLeaderboardRewardPaid,
  providerLeaderboardCron,
  settleLeaderboardRebatesCron,
} from './growth/provider_leaderboard';
import { trackMetaServerEvent } from './growth/meta_conversions_api';
import { getGrowthDashboardSnapshot } from './growth/growth_dashboard';
import { sendDailyGrowthReport, sendDailyGrowthReportNow } from './growth/daily_growth_report';
import { logLandingFunnelStep } from './growth/landing_funnel_steps';
import {
  acknowledgeRegulatedReport,
  submitMaintenanceVisitReport,
  submitPestApplicationReport,
  submitReportCorrection,
} from './marketplace/regulated_reports';
import {
  getAdminControlCenterSnapshot,
  executeAdminControlAction,
} from './admin/admin_control_center';
import {
  adminGlobalSearch,
  listAdminApprovedProviders,
  listAdminCustomers,
  listAdminAllUsers,
  getAdminProviderMap,
  getAdminEmergencyCandidates,
  correctAdminCustomerIdentity,
  adminRevertAccidentalProviderRegistration,
  sendAdminEmergencyInvitation,
  getAdminOperationalLocation,
  repairAdminJobTestDataFlag,
} from './admin/admin_operations';

export { listIncompleteSignups } from './admin/incomplete_signups';
export { onUserNameWritten, userNameCleanup } from './admin/user_name_cleanup';
export { createCustomerAppHandoff, redeemCustomerAppHandoff } from './identity/customer_app_handoff';
export { createProviderSignupLink, providerSignupLink } from './identity/provider_signup_link';
export { sendProviderSignupSms, providerSignupSmsCron } from './identity/provider_signup_sms';
export {
  fixedPriceOrderExpiryCron,
  listMyFixedPriceOrders,
  quoteFixedPriceOrder,
  respondFixedPriceOrder,
} from './marketplace/fixed_price_orders';
export { firstProductSmsCron } from './marketplace/first_product_sms';
export { taxInfoSmsCron } from './marketplace/tax_info_sms';
export { sellerProspectAutomation, sellerProspectOutreachCron } from './marketplace/seller_prospect_outreach';
export { getCrmSellerApplications, updateCrmSellerApplication } from './admin/seller_applications';
export { listSellerProspectQueue, recordSellerProspectOutcome } from './marketplace/seller_prospect_queue';
import {
  ensureProtectedSuperAdmin,
  getAdminStaffList,
  getAdminStaffDetail,
  createStaffAccount,
  updateStaffProfile,
  updateStaffPermissions,
  suspendStaffAccount,
  reactivateStaffAccount,
  terminateStaffAccount,
  revokeStaffSessions,
  generateStaffPasswordResetLink,
  setStaffPassword,
} from './admin/staff_management';
import {
  getAdminMarketLocations,
  getAdminMarketLocationDetail,
  updateMarketLocationSettings,
  setCategoryAvailabilityOverride,
  getMarketEligibility,
  getIzmirPilotStatus,
  bulkOpenCityAllCategories,
} from './admin/market_location_management';
import {
  getAgentCrmDashboard,
  getAdminCustomer360,
  getAdminProvider360,
  createCrmCase,
  updateCrmCase,
  assignCrmCase,
  addCrmCaseNote,
  resolveCrmCase,
  reopenCrmCase,
  getCrmCaseDetail,
  logCaseManualContact,
  listCrmCases,
  createCrmTask,
  completeCrmTask,
  listCrmTasks,
  reassignSuspendedAgentWork,
  getSupervisorCrmSnapshot,
  createProviderApplicationCase,
  createCorporateOnboardingCase,
  createCustomerSatisfactionCase,
  adminTriggerSatisfactionCall,
  adminTriggerCustomAiCall,
  resolveCrmCaseAutomation,
} from './admin/crm_workspace';
import {
  getProviderCalendar,
  updateProviderAvailability,
  getJobSchedulingOptions,
  assignScheduledProvider,
  rescheduleJob,
  getProviderCapacity,
  getBackupProviderCandidates,
  activateBackupProvider,
  reportProviderNoShow,
  disputeProviderNoShowReport,
  getAdminScheduleOverview,
  resolveScheduleConflict,
  getCustomerAppointment,
} from './marketplace/scheduling_system';
import {
  getProviderTrustProfile,
  recalculateProviderTrust,
  recordProviderTrustEvent,
  getAdminProviderQualityQueue,
  getAdminProviderQualityDetail,
  applyProviderQualityAction,
  getCustomerProviderTrustBadges,
} from './marketplace/provider_trust_system';
import {
  listAcademyCourses,
  getAcademyCourse,
  enrollProviderInCourse,
  submitAcademyAssessment,
  getProviderAcademyStatus,
  issueProviderCertification,
  revokeProviderCertification,
  getProviderCompetencyEligibility,
  createAcademyCourse,
  updateAcademyCourse,
  listAcademyCoursesForAdmin,
} from './marketplace/provider_academy_system';
import {
  getJobWarrantyStatus,
  submitWarrantyClaim,
  submitDamageReport,
  getDisputeCase,
  listDisputeCases,
  addDisputeEvidence,
  submitDisputeStatement,
  updateDisputeStatus,
  makeDisputeDecision,
  createCorrectionJob,
  scheduleCorrectionJob,
  completeCorrectionJob,
  applyProviderReleaseHold,
  removeProviderReleaseHold,
  requestDisputeRefund,
  approveDisputeRefund,
  createCompensationRecord,
  approveCompensation,
  appealDisputeDecision,
  getCustomerDisputeProjection,
  getProviderDisputeProjection,
  getAdminDisputeOverview,
} from './marketplace/dispute_system';
import {
  submitCustomerSupportCase,
  listCustomerSupportCases,
  processPendingCustomerSupportCases,
} from './support/customer_support_case';
import { customerSupportCallbackCron } from './support/customer_support_callback';
import { backfillVoiceRecordingUrls, elevenlabsPostCallWebhook } from './support/voice_call_webhook';
import { ELEVENLABS_API_KEY } from './support/voice_outbound_satisfaction_call';
import {
  elevenLabsListVoices,
  elevenLabsSynthesizeNarration,
} from './support/marketing_narration_tts';
import { adminCorrectProviderCategories } from './admin/provider_category_correction';
import {
  recordVerifiedPriceObservation,
  calculatePriceEstimate,
  getCustomerPriceEstimate,
  getProviderPriceGuidance,
  getAdminPriceSegments,
  getAdminPriceSegmentDetail,
  reviewPriceOutlier,
  getFixedPriceCandidates,
  approveFixedPricePilot,
  pauseFixedPricePackage,
  createCampaign,
  updateCampaign,
  approveCampaign,
  validateCampaignEligibility,
  applyCampaignRedemption,
  createReferralCode,
  validateReferralCode,
  finalizeReferralReward,
  getAdminGrowthOverview,
} from './pricing/pricing_system';
import {
  createCustomerAiDraft,
  continueCustomerAiDraft,
  confirmCustomerAiDraft,
  getProviderAiBrief,
  createProviderMessageDraft,
  getAgentAiCaseSummary,
  getAgentAiNextAction,
  createAgentAiMessageDraft,
  moderatePlatformMessage,
  reviewModerationEvent,
  submitAiFeedback,
  getAiRunDetail,
  getPilotReadinessOverview,
  evaluatePilotReadiness,
  approvePilotLaunch,
  getPilotMonitoringOverview,
} from './ai/ai_system';
import { sendCleanzaRehberMessage } from './ai/cleanza_rehber_chat';
import { sendProviderRehberMessage } from './ai/provider_rehber_chat';
import { sendCrmRehberMessage } from './ai/crm_rehber_chat';
import { requestAccountDeletion } from './account/account_deletion';

export {
  requestAccountDeletion,
  getAdminControlCenterSnapshot,
  executeAdminControlAction,
  adminGlobalSearch,
  listAdminApprovedProviders,
  listAdminCustomers,
  listAdminAllUsers,
  getAdminProviderMap,
  getAdminEmergencyCandidates,
  correctAdminCustomerIdentity,
  adminRevertAccidentalProviderRegistration,
  sendAdminEmergencyInvitation,
  getAdminOperationalLocation,
  repairAdminJobTestDataFlag,
  ensureProtectedSuperAdmin,
  getAdminStaffList,
  getAdminStaffDetail,
  createStaffAccount,
  updateStaffProfile,
  updateStaffPermissions,
  suspendStaffAccount,
  reactivateStaffAccount,
  terminateStaffAccount,
  revokeStaffSessions,
  generateStaffPasswordResetLink,
  setStaffPassword,
  getAdminMarketLocations,
  getAdminMarketLocationDetail,
  updateMarketLocationSettings,
  setCategoryAvailabilityOverride,
  getMarketEligibility,
  getIzmirPilotStatus,
  bulkOpenCityAllCategories,
  getAgentCrmDashboard,
  getAdminCustomer360,
  getAdminProvider360,
  createCrmCase,
  updateCrmCase,
  assignCrmCase,
  addCrmCaseNote,
  resolveCrmCase,
  reopenCrmCase,
  getCrmCaseDetail,
  logCaseManualContact,
  listCrmCases,
  createCrmTask,
  completeCrmTask,
  listCrmTasks,
  reassignSuspendedAgentWork,
  getSupervisorCrmSnapshot,
  adminTriggerSatisfactionCall,
  adminTriggerCustomAiCall,
  resolveCrmCaseAutomation,
  providerOutreachAutomation,
  providerReviewAutomation,
  providerReviewDocsAutomation,
  elevenLabsListVoices,
  elevenLabsSynthesizeNarration,
  adminCorrectProviderCategories,
  getProviderCalendar,
  updateProviderAvailability,
  getJobSchedulingOptions,
  assignScheduledProvider,
  rescheduleJob,
  getProviderCapacity,
  getBackupProviderCandidates,
  activateBackupProvider,
  reportProviderNoShow,
  disputeProviderNoShowReport,
  getAdminScheduleOverview,
  resolveScheduleConflict,
  getCustomerAppointment,
  getProviderTrustProfile,
  recalculateProviderTrust,
  recordProviderTrustEvent,
  getAdminProviderQualityQueue,
  getAdminProviderQualityDetail,
  applyProviderQualityAction,
  getCustomerProviderTrustBadges,
  listAcademyCourses,
  getAcademyCourse,
  enrollProviderInCourse,
  submitAcademyAssessment,
  getProviderAcademyStatus,
  issueProviderCertification,
  revokeProviderCertification,
  getProviderCompetencyEligibility,
  createAcademyCourse,
  updateAcademyCourse,
  listAcademyCoursesForAdmin,
  getJobWarrantyStatus,
  submitWarrantyClaim,
  submitDamageReport,
  getDisputeCase,
  listDisputeCases,
  addDisputeEvidence,
  submitDisputeStatement,
  updateDisputeStatus,
  makeDisputeDecision,
  createCorrectionJob,
  scheduleCorrectionJob,
  completeCorrectionJob,
  applyProviderReleaseHold,
  removeProviderReleaseHold,
  requestDisputeRefund,
  approveDisputeRefund,
  createCompensationRecord,
  approveCompensation,
  appealDisputeDecision,
  getCustomerDisputeProjection,
  getProviderDisputeProjection,
  submitCustomerSupportCase,
  listCustomerSupportCases,
  processPendingCustomerSupportCases,
  getAdminDisputeOverview,
  recordVerifiedPriceObservation,
  calculatePriceEstimate,
  getCustomerPriceEstimate,
  getProviderPriceGuidance,
  getAdminPriceSegments,
  getAdminPriceSegmentDetail,
  reviewPriceOutlier,
  getFixedPriceCandidates,
  approveFixedPricePilot,
  pauseFixedPricePackage,
  createCampaign,
  updateCampaign,
  approveCampaign,
  validateCampaignEligibility,
  applyCampaignRedemption,
  createReferralCode,
  validateReferralCode,
  finalizeReferralReward,
  getAdminGrowthOverview,
  createCustomerAiDraft,
  continueCustomerAiDraft,
  confirmCustomerAiDraft,
  getProviderAiBrief,
  createProviderMessageDraft,
  getAgentAiCaseSummary,
  getAgentAiNextAction,
  createAgentAiMessageDraft,
  moderatePlatformMessage,
  reviewModerationEvent,
  submitAiFeedback,
  getAiRunDetail,
  getPilotReadinessOverview,
  evaluatePilotReadiness,
  approvePilotLaunch,
  getPilotMonitoringOverview,
  sendCleanzaRehberMessage,
  sendProviderRehberMessage,
  sendCrmRehberMessage,
  createIyzicoCheckoutSession,
  createChangeOrderCheckoutSession,
  iyzicoPaymentCallback,
  elevenlabsPostCallWebhook,
  backfillVoiceRecordingUrls,
  retrieveIyzicoPaymentStatus,
  ensureIyzicoSubMerchant,
  approveIyzicoProviderRelease,
  adminReleaseJobPayout,
  setMyPaymentIdentity,
  reconcileIyzicoPayment,
  listStaffPayments,
  verifyIyzicoPaymentForJob,
  reverseIyzicoPayment,
  adminRefundJobPayment,
  getProviderFinanceProfile,
  listProviderFinanceReviews,
  listAllProviderFinanceStatuses,
  saveProviderFinanceProfile,
  reviewProviderFinanceProfile,
  createProviderWithdrawalRequest,
  reviewStrictSandboxCompany,
  repairStrictSandboxFinanceIsolation,
  createExpenseVoucher,
  advanceExpenseVoucher,
  getExpenseVoucherPrintDocument,
  listMyExpenseVouchers,
  listPayoutDocuments,
  createInAppNotification,
  dispatchNotification,
  cancelNotificationReminders,
  processNotificationReminders,
  providerOnboardingNurtureCron,
  providerDocumentNudgeCron,
  providerLeadFirstCall,
  providerLeadFollowUpCron,
  providerLeadFollowUpDigestCron,
  adminRunProviderOnboardingNurture,
  providerFinanceNurtureCron,
  adminRunProviderFinanceNurture,
  customerOnboardingNurtureCron,
  adminRunCustomerOnboardingNurture,
  repairAllUserNotificationSettings,
  sendTestEmailNotification,
  seedSimpleTestAccounts,
  purgeTestAccounts,
  seedTestAccounts,
  verifyTestAccounts,
  checkTestAccountsHealth,
  checkSimpleTestAccountsHealth,
  createTestLoginToken,
  createOrRepairSuperTestAccount,
  ensureSuperTestAccount,
  startSuperTestRun,
  repairSuperTestRun,
  repairSuperTestPrimaryCategory,
  resetSuperTestRun,
  cleanupSuperTestData,
  diagnoseSuperTestRun,
  clearOwnTestAccountFlag,
  createCustomerJobRequest,
  cancelCustomerJob,
  reconcileCustomerActiveFlow,
  submitProviderOffer,
  submitProviderQuickLead,
  submitCustomerQuickLead,
  customerLeadFollowUpCron,
  customerSupportCallbackCron,
  customerRequestLink,
  customerRequestLinkCron,
  updateProviderOffer,
  inviteProviderToCleanzaJob,
  requestCleanzaQuotes,
  submitCleanzaQuote,
  declineCleanzaQuote,
  presentCleanzaQuotes,
  listProjectDeskQueue,
  getProjectDeskCard,
  assignStrategicFieldAdvisor,
  submitAdvisorRecommendation,
  decideProjectDeskCase,
  proposeProjectStagedPaymentPlan,
  publishProjectDeskJob,
  getCustomerProjectDeskStatus,
  searchMarketplaceProviders,
  claimVerifiedPhone,
  auditPhoneIdentityConflicts,
  sendPhoneOtp,
  verifyPhoneOtp,
  saveCustomerPriceEstimate,
  listCustomerPriceEstimates,
  getCustomerPriceEstimateRecord,
  submitCustomerPriceResearch,
  listCustomerPriceResearch,
  getCustomerPriceResearch,
  cancelCustomerPriceResearch,
  listProviderPriceResearchFeed,
  submitProviderPriceIndication,
  convertPriceResearchToJob,
  listCustomerSavedAddresses,
  upsertCustomerSavedAddress,
  archiveCustomerSavedAddress,
  sendPlatformMessage,
  markPlatformMessagesRead,
  reportPlatformMessage,
  blockPlatformParticipant,
  getPlatformUnreadCount,
  checkCustomerServiceAvailability,
  acceptOfferForJob,
  markMockPaymentReceived,
  completeMockJobPayment,
  confirmJobOtp,
  resendJobOtp,
  createBroadcastCampaign,
  sendBroadcastCampaign,
  advanceProviderWorkflow,
  recordJobEvidenceStage,
  approveJobQualityReview,
  requestJobCorrection,
  submitJobCorrection,
  adminForceCompleteJob,
  createJobIncident,
  resolveJobIncident,
  acceptContractChangeOrder,
  activateContractChangeOrderMockPayment,
  rejectContractChangeOrder,
  markJobCancellationMockState,
  createContractChangeOrder,
  createLegalDisputeCase,
  seedLegalTestTemplates,
  generateLegalDocumentInstance,
  acceptLegalDocument,
  verifyLegalDocumentHash,
  recordLegalReleaseAcceptance,
  withdrawLegalReleaseConsent,
  assignTeamProjectMember,
  createTeam,
  inviteTeamMember,
  respondTeamInvitation,
  submitTeamForReview,
  adminReviewTeam,
  publishTeamProjectPackage,
  submitTeamProjectOffer,
  acceptTeamProjectOffer,
  ensureSuperTestTeam,
  transferTeamLeadership,
  evaluateTeamPackageEligibility,
  repairActiveSuperTestPackageEligibility,
  repairSubmittedTeamOfferCustomerVisibility,
  createProjectExecutionModelChangeRequest,
  markTeamProjectMockPayment,
  updateTeamAssignmentFieldStatus,
  createTeamProjectEvidence,
  leaderReviewTeamAssignment,
  customerApproveTeamMilestone,
  resendTeamMilestoneOtp,
  createTeamProjectIssue,
  finalizeTeamProject,
  submitTeamProjectRating,
  diagnoseTeamFlow,
  listDiscoverableTeams,
  getPublicTeamProfile,
  updateTeamRecruitmentStatus,
  submitTeamMembershipRequest,
  withdrawTeamMembershipRequest,
  resolveTeamMembershipRequest,
  leaveTeam,
  removeTeamMember,
  updateMemberRosterRole,
  updateMemberAvailability,
  sendTeamChannelMessage,
  countMyTeamMemberships,
  resetPrelaunchTransactionalData,
  resetSandboxCustomerJobTestState,
  submitDiscoveryOperatorRequest,
  selectDiscoveryOperator,
  advanceDiscoveryWorkflow,
  repairStuckDiscoveryJobs,
  submitDiscoveryReportWithWorkplan,
  approveWorkPlanJobsForPublishing,
  requestWorkPlanRevision,
  selectCustomerExecutionModel,
  approveChildJobScope,
  regenerateWorkPlanDrafts,
  repairStuckImplementationWorkplan,
  createOrganization,
  inviteOrganizationMember,
  getCorporateJobInvoiceData,
  getJobInvoiceRecord,
  listCustomerInvoiceHelperItems,
  markCustomerInvoiceHandled,
  createMaintenancePlan,
  setMaintenancePlanStatus,
  generateMaintenanceOccurrence,
  createCorporateRequest,
  approveCorporateRequest,
  recordCorporateServiceReport,
  markCorporateMockPayment,
  checkCorporateSlaBreaches,
  evaluateRegulatedProviderEligibility,
  submitProviderCapabilityRequest,
  setProviderCapabilityStatus,
  listProviderCapabilityRequests,
  setRegulatedWorkGateMode,
  setProviderAccountStatus,
  adminBackfillPendingProviderStatus,
  closeProviderAccount,
  setVerificationDocumentStatus,
  adminReleaseProviderActiveJobLock,
  dispatchJobToInternalTeam,
  reassignInternalTeamJob,
  listTeamPayoutOverview,
  setTeamPayoutShares,
  markTeamPayoutSharePaid,
  setInternalTeamMembership,
  updateInternalTeamOfferPrice,
  sendDailyAgentActivityReport,
  systemHealthMonitor,
  sendAgentActivityReportNow,
  sendCrmWeeklyRedTeamReport,
  sendCrmWeeklyRedTeamReportNow,
  adCoverageReportCron,
  sendAdCoverageReportNow,
  processPendingProviderApplicationCases,
  providerLeaderboardCron,
  getProviderLeaderboard,
  ustaTierCron,
  applyLeaderboardRewardsCron,
  settleLeaderboardRebatesCron,
  listPendingLeaderboardRewards,
  markLeaderboardRewardPaid,
  markLeaderboardRebateSettled,
  trackMetaServerEvent,
  getGrowthDashboardSnapshot,
  sendDailyGrowthReport,
  sendDailyGrowthReportNow,
  logLandingFunnelStep,
  submitJobReview,
  upsertProductListing,
  productSellerTerms,
  setProductListingAvailability,
  setProviderInstallZones,
  reviewProductListing,
  quoteProductOrder,
  createProductOrder,
  respondProductOrder,
  markProductInstalled,
  cancelProductOrder,
  declareProductWithdrawal,
  expireProductOrders,
  autoConfirmProductOrders,
  submitPestApplicationReport,
  submitMaintenanceVisitReport,
  submitReportCorrection,
  acknowledgeRegulatedReport,
};
export { getProductSalesPage, setProductListingFeatured };
export {
  fixedPriceReminder,
  getFixedPriceComparison,
  getMyFixedPrices,
  getPublicProviderProfile,
  listProviderFixedPrices,
  markFixedPriceContact,
  setMyFixedPrices,
  suggestFixedPriceJob,
};
export { providerServiceArea, reviewProviderServiceArea };
export { listUstaFollowUps, recordUstaFollowUp };
export { setProviderTravelCity };
export { getProductInvoiceInfo, attachProductInvoice };
export { listCommissionInvoices, markCommissionInvoice };
export { institutionJobReminders, institutionJobs };

admin.initializeApp();
const db = admin.firestore();
const messaging = admin.messaging();

type PricingStat = {
  category: string;
  city?: string;
  windowDays: number;
  sampleSize: number;
  median: number;
  p25: number;
  p75: number;
  avg: number;
  updatedAt: FirebaseFirestore.Timestamp;
};

const WINDOWS = [30, 90, 180, 365];
const MIN_SAMPLE = 10;

const percentile = (arr: number[], p: number) => {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
};

const median = (arr: number[]) => percentile(arr, 50);

async function computeForWindow(windowDays: number) {
  const cutoff = admin.firestore.Timestamp.fromDate(
    new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000),
  );

  const snap = await db
    .collection('jobs')
    .where('status', '==', 'completed')
    .where('createdAt', '>=', cutoff)
    .get();

  const buckets = new Map<string, { category: string; city?: string; prices: number[] }>();

  snap.docs.forEach((d) => {
    const data = d.data();
    const cat = data.category as string | undefined;
    if (!cat) return;
    const city = (data.city as string | undefined) || 'all';
    const price = Number(data.price);
    if (!price || price <= 0) return;

    const key = `${cat}__${city}`;
    const bucket = buckets.get(key) || { category: cat, city, prices: [] };
    bucket.prices.push(price);
    buckets.set(key, bucket);
  });

  const writes: Promise<any>[] = [];

  for (const [, bucket] of buckets) {
    const { category, city, prices } = bucket;
    if (prices.length < MIN_SAMPLE) continue;

    const p25 = percentile(prices, 25);
    const p75 = percentile(prices, 75);
    const trimmed = prices.filter((v) => v >= p25 && v <= p75);
    const arr = trimmed.length >= MIN_SAMPLE ? trimmed : prices;

    const stat: PricingStat = {
      category,
      city: city === 'all' ? undefined : city,
      windowDays,
      sampleSize: arr.length,
      median: median(arr),
      p25: percentile(arr, 25),
      p75: percentile(arr, 75),
      avg: arr.reduce((a, b) => a + b, 0) / arr.length,
      updatedAt: admin.firestore.Timestamp.now(),
    };

    const docId = `${category}_${city}_${windowDays}`;
    writes.push(db.collection('pricing_stats').doc(docId).set(stat, { merge: true }));
  }

  if (writes.length) {
    await Promise.all(writes);
  }
}

export const pricingStatsCron = onSchedule(
  { schedule: '0 2 * * *', timeZone: 'Europe/Istanbul' },
  async () => {
    for (const w of WINDOWS) {
      await computeForWindow(w);
    }
  },
);

export const pricingStatsManual = onRequest(async (req, res) => {
  const windowParam = req.query.windowDays ? Number(req.query.windowDays) : undefined;
  const windows = windowParam ? [windowParam] : WINDOWS;
  for (const w of windows) {
    await computeForWindow(w);
  }
  res.json({ ok: true, windows });
});

export const syncAdminClaims = onRequest(async (req, res) => {
  const secret = process.env.ADMIN_SYNC_SECRET;
  if (secret && req.headers['x-admin-sync-secret'] !== secret) {
    res.status(403).json({ error: 'forbidden' });
    return;
  }

  const snap = await db.collection('admin_whitelist').get();
  const results: { email: string; status: string; roles?: string[] }[] = [];

  for (const docSnap of snap.docs) {
    const data = docSnap.data();
    const email = (data.email || '').toLowerCase();
    const roles = (data.roles as string[]) || [];
    if (!email || !roles.length) continue;

    const userRecord = await admin.auth().getUserByEmail(email).catch(() => null);
    if (!userRecord) {
      results.push({ email, status: 'user_not_found' });
      continue;
    }
    const claims = userRecord.customClaims || {};
    const nextClaims = { ...claims, roles };
    await admin.auth().setCustomUserClaims(userRecord.uid, nextClaims);
    await db.collection('admin_claim_audit').add({
      email,
      uid: userRecord.uid,
      roles,
      updatedAt: admin.firestore.Timestamp.now(),
      actor: req.headers['x-admin-actor'] || 'api',
    });
    results.push({ email, status: 'updated', roles });
  }

  res.json({ ok: true, results });
});


async function getUserFcmToken(userId: string): Promise<string | null> {
  const userDoc = await db.collection('users').doc(userId).get();
  if (!userDoc.exists) return null;
  return userDoc.data()?.fcmToken || null;
}

async function sendPushNotification(
  token: string,
  title: string,
  body: string,
  data?: Record<string, string>
): Promise<boolean> {
  try {
    await messaging.send({
      token,
      notification: { title, body },
      data: data || {},
      android: {
        priority: 'high',
        notification: {
          sound: 'default',
          channelId: 'default',
        },
      },
      apns: {
        payload: {
          aps: { sound: 'default' },
        },
      },
    });
    return true;
  } catch (error: any) {
    console.error('FCM send error:', error);
    if (error.code === 'messaging/invalid-registration-token' ||
      error.code === 'messaging/registration-token-not-registered') {
      console.log('Invalid token, will be cleaned up');
    }
    return false;
  }
}

// sendNotificationToUser / sendNotificationToSegment removed: unauthenticated
// (no auth/App Check/permission check), queried the wrong field
// (`status` instead of `accountStatus`), and had zero client callers.
// Replaced by the permission-gated broadcast_campaign.ts callables.


export const onJobCreated = onDocumentCreated(
  { document: 'jobs/{jobId}', secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async (event) => {
  const job = event.data?.data();
  if (!job) return;

  const customerId = (job.customerId as string | undefined) ?? (job.userId as string | undefined);
  // Customer "iş oluşturuldu" in-app notification suppressed — see notification_policy.

  const category = job.category;
  const city = job.city;

  // Ürün + montaj siparişi satıcıya doğrudan atanır; elektrikçilere "yeni
  // iş" bildirimi gitmez. Satıcıya bildirim ödeme alınınca (product_orders.ts).
  if (job.jobKind === 'product_install') return;

  if (job.cleanzaManaged === true) {
    await notifyStaffOfEvent(
      'Cleanza Halletsin Talebi',
      `${city || ''} ${category || ''}: ustaları arayıp fiyat sunmanız bekleniyor.`.trim(),
      { type: 'new_job', jobId: event.params.jobId },
    ).catch((error) => console.error('notifyStaffOfEvent(cleanza_managed) failed', error));
    return;
  }

  if (job.fixedPriceOrder) {
    await announceFixedPriceOrder(event.params.jobId);
    return;
  }

  // Test data never reaches a real person.
  if (job.isTestData === true) return;

  let told = 0;
  if (announcesToProviders(job)) {
    const providers = providersToAlert(
      job,
      await loadApprovedProviders(),
      await separateBuyerOwnerUid(String(job.customerId ?? '')),
    );
    const results = await Promise.all(
      providers
        .filter((provider) => typeof provider.fcmToken === 'string' && provider.fcmToken)
        .map((provider) =>
          sendPushNotification(
            provider.fcmToken as string,
            'Yeni İş İlanı',
            'Size uygun yeni iş var. Detayları inceleyin.',
            { type: 'new_job', jobId: event.params.jobId },
          ),
        ),
    );
    told = results.filter(Boolean).length;
    console.log('NEW_JOB_ALERT', { jobId: event.params.jobId, matched: providers.length, told });
  }

  await notifyStaffOfEvent(
    'Yeni İş Talebi',
    `${category || 'Yeni'} kategorisinde bir talep açıldı.${
      announcesToProviders(job) && told === 0 ? ' Hiçbir ustaya bildirim gitmedi, usta bulun.' : ''
    }`,
    { type: 'new_job', jobId: event.params.jobId },
  ).catch((error) => console.error('notifyStaffOfEvent(new_job) failed', error));
});

export const onOfferCreated = onDocumentCreated(
  { document: 'offers/{offerId}', secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async (event) => {
  const offer = event.data?.data();
  if (!offer) return;

  await createOfferAdminFinancials(event.params.offerId, offer as Record<string, unknown>).catch(
    (error) => console.error('createOfferAdminFinancials failed', error),
  );

  const jobId = offer.jobId as string | undefined;
  let customerId = offer.customerId as string | undefined;
  let jobData: Record<string, unknown> | null = null;

  if (jobId) {
    const jobDoc = await db.collection('jobs').doc(jobId).get();
    if (jobDoc.exists) {
      jobData = (jobDoc.data() ?? {}) as Record<string, unknown>;
      if (!customerId) {
        customerId =
          (jobData.customerId as string | undefined) ??
          (jobData.userId as string | undefined);
      }
    }
  }

  // Phase 09: reject offers from providers missing regulated credentials.
  try {
    const { assertPestProviderEligible, assertPeriodicSpecialistEligible, isPestJob, isPeriodicJob, isAuthorizedInspection } =
      await import('./marketplace/regulated_credentials');
    const providerId = String(offer.providerId ?? '').trim();
    if (providerId && jobData) {
      if (isPestJob(jobData)) {
        await assertPestProviderEligible({ providerId, job: jobData });
      }
      if (isPeriodicJob(jobData) && isAuthorizedInspection(jobData)) {
        await assertPeriodicSpecialistEligible({ providerId, job: jobData });
      }
    }
  } catch (credErr: unknown) {
    const message =
      credErr instanceof Error ? credErr.message : 'Yetki belgesi doğrulanamadı';
    console.error('REGULATED_OFFER_CREDENTIAL_DENIED', {
      offerId: event.params.offerId,
      message,
    });
    await db
      .collection('offers')
      .doc(event.params.offerId)
      .set(
        {
          status: 'rejected',
          rejectionReason: 'regulated_credential_denied',
          rejectionMessageTr: message,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      )
      .catch((e) => console.error('failed to reject ineligible offer', e));
    return;
  }

  if (!customerId || !jobId) {
    console.error('notifyOfferReceived skipped: missing customerId or jobId', {
      offerId: event.params.offerId,
      customerId,
      jobId,
    });
    return;
  }

  // presentCleanzaQuotes sends one message for the whole list.
  if (offer.offerType === CLEANZA_QUOTE_OFFER) return;

  await notifyOfferReceived({
    customerId,
    jobId,
    offerId: event.params.offerId,
    offer,
    job: jobData,
  }).catch((error) => console.error('notifyOfferReceived failed', error));

  const token = await getUserFcmToken(customerId);
  if (!token) return;

  // offer.price is the usta's own amount; the customer must see what they pay.
  const copy = offerReceivedCopy({ jobId, offer, job: jobData });
  await sendPushNotification(
    token,
    copy.title,
    copy.body,
    { type: 'new_offer', offerId: event.params.offerId, jobId: offer.jobId }
  );
});

export const onJobStatusUpdated = onDocumentUpdated(
  { document: 'jobs/{jobId}', secrets: [...NOTIFICATION_CHANNEL_SECRETS, ELEVENLABS_API_KEY] },
  async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!before || !after) return;

  const jobId = event.params.jobId;

  if (before.status !== after.status) {
    const newStatus = after.status;
    const customerId = after.customerId;
    const providerId = after.acceptedProviderId ?? after.providerId;

    const normalizedStatus = String(newStatus ?? '').trim().toLowerCase();
    if (
      customerId &&
      CUSTOMER_JOB_TERMINAL_STATUSES.has(normalizedStatus) &&
      !CUSTOMER_JOB_TERMINAL_STATUSES.has(
        String(before.status ?? '').trim().toLowerCase(),
      )
    ) {
      await releaseCustomerActiveFlow(String(customerId), {
        onlyIfJobId: jobId,
      }).catch((error) =>
        console.error('CUSTOMER_ACTIVE_JOB_CLEAR_FAILED', { jobId, error }),
      );
    }

    // Picked, cancelled or given to an usta another way: no more prices for this job.
    if (after.cleanzaManaged === true && !isDispatchableJob(after)) {
      await closeCleanzaQuotes(jobId, after).catch((error) =>
        console.error('CLEANZA_QUOTES_CLOSE_FAILED', { jobId, error }),
      );
    }

    if (after.fixedPriceOrder) {
      await settleFixedPriceOrder(jobId, after).catch((error) =>
        console.error('FIXED_PRICE_ORDER_SETTLE_FAILED', { jobId, error }),
      );
    }

    // Whoever ended the job (customer, staff, a clean-up run), its usta is free again.
    if (providerId && isCancelledJobStatus(newStatus) && !isCancelledJobStatus(before.status)) {
      await releaseProviderFromJob(String(providerId), jobId).catch((error) =>
        console.error('PROVIDER_JOB_LOCK_RELEASE_FAILED', { jobId, error }),
      );
    }

    if (providerId && [normalizedStatus, String(before.status ?? '').trim().toLowerCase()].includes('completed')) {
      await refreshUstaTierQuietly(providerId);
    }

    if (normalizedStatus === 'completed' && String(before.status ?? '').trim().toLowerCase() !== 'completed') {
      await createCustomerSatisfactionCase(jobId, after).catch((error) =>
        console.error('createCustomerSatisfactionCase failed', { jobId, error }),
      );
    }

    // Provider clicked "İşi Bitirdim": arm the OTP gate server-side so the
    // test code and audit timestamps are authoritative (not client-forgeable).
    if (newStatus === 'otp_pending' && before.status !== 'otp_pending') {
      const jobRef = event.data!.after.ref;
      // Re-read in a transaction: this event can arrive after the usta has
      // already typed the code, and re-arming a closed job would undo the
      // confirmation that releases the usta's money.
      await db
        .runTransaction(async (tx) => {
          const current = (await tx.get(jobRef)).data() ?? {};
          if (current.status !== 'otp_pending') return;
          const existingWorkflow =
            (current.workflow as Record<string, unknown> | undefined) ?? {};
          const isMock =
            current.isMockPayment === true ||
            String(current.paymentStatus ?? '') === 'mock_paid' ||
            String(current.paymentProvider ?? '') === 'mock';
          const serverTs = admin.firestore.FieldValue.serverTimestamp();
          tx.set(
            jobRef,
            {
              workflow: {
                ...existingWorkflow,
                otpRequired: true,
                otpConfirmed: false,
                otpPendingAt: existingWorkflow.otpPendingAt ?? serverTs,
                providerCompletedAt: existingWorkflow.providerCompletedAt ?? serverTs,
                ...(isMock ? { testOtp: existingWorkflow.testOtp ?? '123456' } : {}),
              },
              updatedAt: serverTs,
            },
            { merge: true },
          );
        })
        .catch((error) => console.error('OTP_STATE_ARM_FAILED', { jobId, error }));
    }

    // Generic jobStatusChanged spam suppressed — dedicated events handle key transitions.

    if (
      providerId &&
      (after.offerStatus === 'offerAccepted' || newStatus === 'offerAccepted') &&
      before.offerStatus !== after.offerStatus
    ) {
      await notifyOfferAccepted({
        providerId,
        jobId,
        offerId: after.acceptedOfferId,
      }).catch((error) => console.error('notifyOfferAccepted failed', error));
    }

    await notifyJobStatusStep({ jobId, before, after }).catch((error) =>
      console.error('notifyJobStatusStep failed', { jobId, error }),
    );
  }
});

export const onMessageCreated = onDocumentCreated(
  { document: 'messages/{messageId}', secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async (event) => {
  const message = event.data?.data();
  if (!message) return;

  const recipientId = message.receiverId || message.recipientId;
  if (!recipientId) return;

  await notifyMessageReceived({
    receiverId: recipientId,
    chatId: message.chatId,
  }).catch((error) => console.error('notifyMessageReceived failed', error));

  const token = await getUserFcmToken(recipientId);
  if (!token) return;

  await sendPushNotification(
    token,
    'Yeni Mesaj 💬',
    message.text?.substring(0, 100) || 'Yeni bir mesajınız var',
    { type: 'new_message', chatId: message.chatId, messageId: event.params.messageId }
  );
});

export const onUserCreated = onDocumentCreated(
  { document: 'users/{userId}', secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async (event) => {
    const user = event.data?.data();
    if (!user) return;

    const userType = user.userType as string | undefined;
    const displayName =
      (user.displayName as string | undefined) || (user.fullName as string | undefined) || '';
    const typeLabel = userType === 'provider' ? 'usta' : userType === 'customer' ? 'müşteri' : 'üye';

    await notifyStaffOfEvent(
      'Yeni Üye Kaydı',
      `Yeni bir ${typeLabel} kaydoldu${displayName ? ': ' + displayName : ''}.`,
      { type: 'new_signup', userId: event.params.userId, userType: userType ?? '' },
    ).catch((error) => console.error('notifyStaffOfEvent(new_signup) failed', error));

    if (userType === 'customer') {
      await sendPushToUser(
        event.params.userId,
        "Cleanza'ya Hoş Geldiniz! 👋",
        'Aradığınız hizmeti bulmak artık çok kolay — hemen bir talep oluşturarak başlayabilirsiniz.',
        { type: 'welcome' },
      ).catch((error) => console.error('sendPushToUser(welcome) failed', error));
    }
  },
);

export const onUserProviderStatusUpdated = onDocumentUpdated(
  { document: 'users/{userId}', secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!before || !after) return;

  await notifyStaffOfProviderDocuments(event.params.userId, before, after);

  if (before.providerStatus === after.providerStatus) return;

  await notifyProviderApplicationStatus({
    providerId: event.params.userId,
  }).catch((error) => console.error('notifyProviderApplicationStatus failed', error));

  if (after.providerStatus === 'pending_review' && before.providerStatus !== 'pending_review') {
    await createProviderApplicationCase(event.params.userId, after).catch((error) =>
      console.error('createProviderApplicationCase failed', error),
    );
  }
});

export const onOrganizationCreated = onDocumentCreated(
  { document: 'organizations/{organizationId}' },
  async (event) => {
    const org = event.data?.data();
    if (!org) return;
    await createCorporateOnboardingCase(event.params.organizationId, org).catch(
      (error) => console.error('createCorporateOnboardingCase failed', error),
    );
  },
);

export const onPaymentStatusUpdated = onDocumentUpdated(
  { document: 'payments/{paymentId}', secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!before || !after) return;

  if (before.status === after.status) return;

  const customerId =
    (after.customerId as string | undefined) ?? (after.userId as string | undefined);
  const jobId = after.jobId as string | undefined;
  if (!customerId || !jobId) return;

  await notifyPaymentStatus({
    customerId,
    jobId,
    paymentId: event.params.paymentId,
  }).catch((error) => console.error('notifyPaymentStatus failed', error));
});
