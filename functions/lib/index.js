"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateMarketLocationSettings = exports.getAdminMarketLocationDetail = exports.getAdminMarketLocations = exports.setStaffPassword = exports.generateStaffPasswordResetLink = exports.revokeStaffSessions = exports.terminateStaffAccount = exports.reactivateStaffAccount = exports.suspendStaffAccount = exports.updateStaffPermissions = exports.updateStaffProfile = exports.createStaffAccount = exports.getAdminStaffDetail = exports.getAdminStaffList = exports.ensureProtectedSuperAdmin = exports.repairAdminJobTestDataFlag = exports.getAdminOperationalLocation = exports.sendAdminEmergencyInvitation = exports.adminRevertAccidentalProviderRegistration = exports.correctAdminCustomerIdentity = exports.getAdminEmergencyCandidates = exports.getAdminProviderMap = exports.listAdminAllUsers = exports.listAdminCustomers = exports.listAdminApprovedProviders = exports.adminGlobalSearch = exports.executeAdminControlAction = exports.getAdminControlCenterSnapshot = exports.requestAccountDeletion = exports.recordSellerProspectOutcome = exports.listSellerProspectQueue = exports.updateCrmSellerApplication = exports.getCrmSellerApplications = exports.sellerProspectOutreachCron = exports.sellerProspectAutomation = exports.taxInfoSmsCron = exports.firstProductSmsCron = exports.respondFixedPriceOrder = exports.quoteFixedPriceOrder = exports.listMyFixedPriceOrders = exports.fixedPriceOrderExpiryCron = exports.providerSignupSmsCron = exports.sendProviderSignupSms = exports.providerSignupLink = exports.createProviderSignupLink = exports.redeemCustomerAppHandoff = exports.createCustomerAppHandoff = exports.userNameCleanup = exports.onUserNameWritten = exports.listIncompleteSignups = void 0;
exports.getCustomerProviderTrustBadges = exports.applyProviderQualityAction = exports.getAdminProviderQualityDetail = exports.getAdminProviderQualityQueue = exports.recordProviderTrustEvent = exports.recalculateProviderTrust = exports.getProviderTrustProfile = exports.getCustomerAppointment = exports.resolveScheduleConflict = exports.getAdminScheduleOverview = exports.disputeProviderNoShowReport = exports.reportProviderNoShow = exports.activateBackupProvider = exports.getBackupProviderCandidates = exports.getProviderCapacity = exports.rescheduleJob = exports.assignScheduledProvider = exports.getJobSchedulingOptions = exports.updateProviderAvailability = exports.getProviderCalendar = exports.adminCorrectProviderCategories = exports.elevenLabsSynthesizeNarration = exports.elevenLabsListVoices = exports.providerReviewDocsAutomation = exports.providerReviewAutomation = exports.providerOutreachAutomation = exports.resolveCrmCaseAutomation = exports.adminTriggerCustomAiCall = exports.adminTriggerSatisfactionCall = exports.getSupervisorCrmSnapshot = exports.reassignSuspendedAgentWork = exports.listCrmTasks = exports.completeCrmTask = exports.createCrmTask = exports.listCrmCases = exports.logCaseManualContact = exports.getCrmCaseDetail = exports.reopenCrmCase = exports.resolveCrmCase = exports.addCrmCaseNote = exports.assignCrmCase = exports.updateCrmCase = exports.createCrmCase = exports.getAdminProvider360 = exports.getAdminCustomer360 = exports.getAgentCrmDashboard = exports.bulkOpenCityAllCategories = exports.getIzmirPilotStatus = exports.getMarketEligibility = exports.setCategoryAvailabilityOverride = void 0;
exports.validateCampaignEligibility = exports.approveCampaign = exports.updateCampaign = exports.createCampaign = exports.pauseFixedPricePackage = exports.approveFixedPricePilot = exports.getFixedPriceCandidates = exports.reviewPriceOutlier = exports.getAdminPriceSegmentDetail = exports.getAdminPriceSegments = exports.getProviderPriceGuidance = exports.getCustomerPriceEstimate = exports.calculatePriceEstimate = exports.recordVerifiedPriceObservation = exports.getAdminDisputeOverview = exports.processPendingCustomerSupportCases = exports.listCustomerSupportCases = exports.submitCustomerSupportCase = exports.getProviderDisputeProjection = exports.getCustomerDisputeProjection = exports.appealDisputeDecision = exports.approveCompensation = exports.createCompensationRecord = exports.approveDisputeRefund = exports.requestDisputeRefund = exports.removeProviderReleaseHold = exports.applyProviderReleaseHold = exports.completeCorrectionJob = exports.scheduleCorrectionJob = exports.createCorrectionJob = exports.makeDisputeDecision = exports.updateDisputeStatus = exports.submitDisputeStatement = exports.addDisputeEvidence = exports.listDisputeCases = exports.getDisputeCase = exports.submitDamageReport = exports.submitWarrantyClaim = exports.getJobWarrantyStatus = exports.listAcademyCoursesForAdmin = exports.updateAcademyCourse = exports.createAcademyCourse = exports.getProviderCompetencyEligibility = exports.revokeProviderCertification = exports.issueProviderCertification = exports.getProviderAcademyStatus = exports.submitAcademyAssessment = exports.enrollProviderInCourse = exports.getAcademyCourse = exports.listAcademyCourses = void 0;
exports.getExpenseVoucherPrintDocument = exports.advanceExpenseVoucher = exports.createExpenseVoucher = exports.repairStrictSandboxFinanceIsolation = exports.reviewStrictSandboxCompany = exports.createProviderWithdrawalRequest = exports.reviewProviderFinanceProfile = exports.saveProviderFinanceProfile = exports.listAllProviderFinanceStatuses = exports.listProviderFinanceReviews = exports.getProviderFinanceProfile = exports.adminRefundJobPayment = exports.reverseIyzicoPayment = exports.verifyIyzicoPaymentForJob = exports.listStaffPayments = exports.reconcileIyzicoPayment = exports.setMyPaymentIdentity = exports.adminReleaseJobPayout = exports.approveIyzicoProviderRelease = exports.ensureIyzicoSubMerchant = exports.retrieveIyzicoPaymentStatus = exports.backfillVoiceRecordingUrls = exports.elevenlabsPostCallWebhook = exports.iyzicoPaymentCallback = exports.createChangeOrderCheckoutSession = exports.createIyzicoCheckoutSession = exports.sendCrmRehberMessage = exports.sendProviderRehberMessage = exports.sendCleanzaRehberMessage = exports.getPilotMonitoringOverview = exports.approvePilotLaunch = exports.evaluatePilotReadiness = exports.getPilotReadinessOverview = exports.getAiRunDetail = exports.submitAiFeedback = exports.reviewModerationEvent = exports.moderatePlatformMessage = exports.createAgentAiMessageDraft = exports.getAgentAiNextAction = exports.getAgentAiCaseSummary = exports.createProviderMessageDraft = exports.getProviderAiBrief = exports.confirmCustomerAiDraft = exports.continueCustomerAiDraft = exports.createCustomerAiDraft = exports.getAdminGrowthOverview = exports.finalizeReferralReward = exports.validateReferralCode = exports.createReferralCode = exports.applyCampaignRedemption = void 0;
exports.presentCleanzaQuotes = exports.declineCleanzaQuote = exports.submitCleanzaQuote = exports.requestCleanzaQuotes = exports.inviteProviderToCleanzaJob = exports.updateProviderOffer = exports.customerRequestLinkCron = exports.customerRequestLink = exports.customerSupportCallbackCron = exports.customerLeadFollowUpCron = exports.submitCustomerQuickLead = exports.submitProviderQuickLead = exports.submitProviderOffer = exports.reconcileCustomerActiveFlow = exports.cancelCustomerJob = exports.createCustomerJobRequest = exports.clearOwnTestAccountFlag = exports.diagnoseSuperTestRun = exports.cleanupSuperTestData = exports.resetSuperTestRun = exports.repairSuperTestPrimaryCategory = exports.repairSuperTestRun = exports.startSuperTestRun = exports.ensureSuperTestAccount = exports.createOrRepairSuperTestAccount = exports.createTestLoginToken = exports.checkSimpleTestAccountsHealth = exports.checkTestAccountsHealth = exports.verifyTestAccounts = exports.seedTestAccounts = exports.purgeTestAccounts = exports.seedSimpleTestAccounts = exports.sendTestEmailNotification = exports.repairAllUserNotificationSettings = exports.adminRunCustomerOnboardingNurture = exports.customerOnboardingNurtureCron = exports.adminRunProviderFinanceNurture = exports.providerFinanceNurtureCron = exports.adminRunProviderOnboardingNurture = exports.providerLeadFollowUpDigestCron = exports.providerLeadFollowUpCron = exports.providerLeadFirstCall = exports.providerDocumentNudgeCron = exports.providerOnboardingNurtureCron = exports.processNotificationReminders = exports.cancelNotificationReminders = exports.dispatchNotification = exports.createInAppNotification = exports.listPayoutDocuments = exports.listMyExpenseVouchers = void 0;
exports.rejectContractChangeOrder = exports.activateContractChangeOrderMockPayment = exports.acceptContractChangeOrder = exports.resolveJobIncident = exports.createJobIncident = exports.adminForceCompleteJob = exports.submitJobCorrection = exports.requestJobCorrection = exports.approveJobQualityReview = exports.recordJobEvidenceStage = exports.advanceProviderWorkflow = exports.sendBroadcastCampaign = exports.createBroadcastCampaign = exports.resendJobOtp = exports.confirmJobOtp = exports.completeMockJobPayment = exports.markMockPaymentReceived = exports.acceptOfferForJob = exports.checkCustomerServiceAvailability = exports.getPlatformUnreadCount = exports.blockPlatformParticipant = exports.reportPlatformMessage = exports.markPlatformMessagesRead = exports.sendPlatformMessage = exports.archiveCustomerSavedAddress = exports.upsertCustomerSavedAddress = exports.listCustomerSavedAddresses = exports.convertPriceResearchToJob = exports.submitProviderPriceIndication = exports.listProviderPriceResearchFeed = exports.cancelCustomerPriceResearch = exports.getCustomerPriceResearch = exports.listCustomerPriceResearch = exports.submitCustomerPriceResearch = exports.getCustomerPriceEstimateRecord = exports.listCustomerPriceEstimates = exports.saveCustomerPriceEstimate = exports.verifyPhoneOtp = exports.sendPhoneOtp = exports.auditPhoneIdentityConflicts = exports.claimVerifiedPhone = exports.searchMarketplaceProviders = exports.getCustomerProjectDeskStatus = exports.publishProjectDeskJob = exports.proposeProjectStagedPaymentPlan = exports.decideProjectDeskCase = exports.submitAdvisorRecommendation = exports.assignStrategicFieldAdvisor = exports.getProjectDeskCard = exports.listProjectDeskQueue = void 0;
exports.selectDiscoveryOperator = exports.submitDiscoveryOperatorRequest = exports.resetSandboxCustomerJobTestState = exports.resetPrelaunchTransactionalData = exports.countMyTeamMemberships = exports.sendTeamChannelMessage = exports.updateMemberAvailability = exports.updateMemberRosterRole = exports.removeTeamMember = exports.leaveTeam = exports.resolveTeamMembershipRequest = exports.withdrawTeamMembershipRequest = exports.submitTeamMembershipRequest = exports.updateTeamRecruitmentStatus = exports.getPublicTeamProfile = exports.listDiscoverableTeams = exports.diagnoseTeamFlow = exports.submitTeamProjectRating = exports.finalizeTeamProject = exports.createTeamProjectIssue = exports.resendTeamMilestoneOtp = exports.customerApproveTeamMilestone = exports.leaderReviewTeamAssignment = exports.createTeamProjectEvidence = exports.updateTeamAssignmentFieldStatus = exports.markTeamProjectMockPayment = exports.createProjectExecutionModelChangeRequest = exports.repairSubmittedTeamOfferCustomerVisibility = exports.repairActiveSuperTestPackageEligibility = exports.evaluateTeamPackageEligibility = exports.transferTeamLeadership = exports.ensureSuperTestTeam = exports.acceptTeamProjectOffer = exports.submitTeamProjectOffer = exports.publishTeamProjectPackage = exports.adminReviewTeam = exports.submitTeamForReview = exports.respondTeamInvitation = exports.inviteTeamMember = exports.createTeam = exports.assignTeamProjectMember = exports.withdrawLegalReleaseConsent = exports.recordLegalReleaseAcceptance = exports.verifyLegalDocumentHash = exports.acceptLegalDocument = exports.generateLegalDocumentInstance = exports.seedLegalTestTemplates = exports.createLegalDisputeCase = exports.createContractChangeOrder = exports.markJobCancellationMockState = void 0;
exports.getProviderLeaderboard = exports.providerLeaderboardCron = exports.processPendingProviderApplicationCases = exports.sendAdCoverageReportNow = exports.adCoverageReportCron = exports.sendCrmWeeklyRedTeamReportNow = exports.sendCrmWeeklyRedTeamReport = exports.sendAgentActivityReportNow = exports.systemHealthMonitor = exports.sendDailyAgentActivityReport = exports.updateInternalTeamOfferPrice = exports.setInternalTeamMembership = exports.markTeamPayoutSharePaid = exports.setTeamPayoutShares = exports.listTeamPayoutOverview = exports.reassignInternalTeamJob = exports.dispatchJobToInternalTeam = exports.adminReleaseProviderActiveJobLock = exports.setVerificationDocumentStatus = exports.closeProviderAccount = exports.adminBackfillPendingProviderStatus = exports.setProviderAccountStatus = exports.setRegulatedWorkGateMode = exports.listProviderCapabilityRequests = exports.setProviderCapabilityStatus = exports.submitProviderCapabilityRequest = exports.evaluateRegulatedProviderEligibility = exports.checkCorporateSlaBreaches = exports.markCorporateMockPayment = exports.recordCorporateServiceReport = exports.approveCorporateRequest = exports.createCorporateRequest = exports.generateMaintenanceOccurrence = exports.setMaintenancePlanStatus = exports.createMaintenancePlan = exports.markCustomerInvoiceHandled = exports.listCustomerInvoiceHelperItems = exports.getJobInvoiceRecord = exports.getCorporateJobInvoiceData = exports.inviteOrganizationMember = exports.createOrganization = exports.repairStuckImplementationWorkplan = exports.regenerateWorkPlanDrafts = exports.approveChildJobScope = exports.selectCustomerExecutionModel = exports.requestWorkPlanRevision = exports.approveWorkPlanJobsForPublishing = exports.submitDiscoveryReportWithWorkplan = exports.repairStuckDiscoveryJobs = exports.advanceDiscoveryWorkflow = void 0;
exports.institutionJobs = exports.institutionJobReminders = exports.markCommissionInvoice = exports.listCommissionInvoices = exports.attachProductInvoice = exports.getProductInvoiceInfo = exports.setProviderTravelCity = exports.recordUstaFollowUp = exports.listUstaFollowUps = exports.reviewProviderServiceArea = exports.providerServiceArea = exports.suggestFixedPriceJob = exports.setMyFixedPrices = exports.markFixedPriceContact = exports.listProviderFixedPrices = exports.getPublicProviderProfile = exports.getMyFixedPrices = exports.getFixedPriceComparison = exports.fixedPriceReminder = exports.setProductListingFeatured = exports.getProductSalesPage = exports.acknowledgeRegulatedReport = exports.submitReportCorrection = exports.submitMaintenanceVisitReport = exports.submitPestApplicationReport = exports.autoConfirmProductOrders = exports.expireProductOrders = exports.declareProductWithdrawal = exports.cancelProductOrder = exports.markProductInstalled = exports.respondProductOrder = exports.createProductOrder = exports.quoteProductOrder = exports.reviewProductListing = exports.setProviderInstallZones = exports.setProductListingAvailability = exports.productSellerTerms = exports.upsertProductListing = exports.submitJobReview = exports.logLandingFunnelStep = exports.sendDailyGrowthReportNow = exports.sendDailyGrowthReport = exports.getGrowthDashboardSnapshot = exports.trackMetaServerEvent = exports.markLeaderboardRebateSettled = exports.markLeaderboardRewardPaid = exports.listPendingLeaderboardRewards = exports.settleLeaderboardRebatesCron = exports.applyLeaderboardRewardsCron = exports.ustaTierCron = void 0;
exports.onPaymentStatusUpdated = exports.onOrganizationCreated = exports.onUserProviderStatusUpdated = exports.onUserCreated = exports.onMessageCreated = exports.onJobStatusUpdated = exports.onOfferCreated = exports.onJobCreated = exports.syncAdminClaims = exports.pricingStatsManual = exports.pricingStatsCron = void 0;
const admin = __importStar(require("firebase-admin"));
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-functions/v2/firestore");
const iyzico_checkout_1 = require("./payments/iyzico_checkout");
Object.defineProperty(exports, "createIyzicoCheckoutSession", { enumerable: true, get: function () { return iyzico_checkout_1.createIyzicoCheckoutSession; } });
const change_order_checkout_1 = require("./payments/change_order_checkout");
Object.defineProperty(exports, "createChangeOrderCheckoutSession", { enumerable: true, get: function () { return change_order_checkout_1.createChangeOrderCheckoutSession; } });
const iyzico_callback_1 = require("./payments/iyzico_callback");
Object.defineProperty(exports, "iyzicoPaymentCallback", { enumerable: true, get: function () { return iyzico_callback_1.iyzicoPaymentCallback; } });
const payment_status_1 = require("./payments/payment_status");
Object.defineProperty(exports, "retrieveIyzicoPaymentStatus", { enumerable: true, get: function () { return payment_status_1.retrieveIyzicoPaymentStatus; } });
const iyzico_submerchant_1 = require("./payments/iyzico_submerchant");
Object.defineProperty(exports, "ensureIyzicoSubMerchant", { enumerable: true, get: function () { return iyzico_submerchant_1.ensureIyzicoSubMerchant; } });
const iyzico_release_1 = require("./payments/iyzico_release");
Object.defineProperty(exports, "approveIyzicoProviderRelease", { enumerable: true, get: function () { return iyzico_release_1.approveIyzicoProviderRelease; } });
Object.defineProperty(exports, "adminReleaseJobPayout", { enumerable: true, get: function () { return iyzico_release_1.adminReleaseJobPayout; } });
const customer_payment_identity_1 = require("./payments/customer_payment_identity");
Object.defineProperty(exports, "setMyPaymentIdentity", { enumerable: true, get: function () { return customer_payment_identity_1.setMyPaymentIdentity; } });
const reconcile_iyzico_payment_1 = require("./payments/reconcile_iyzico_payment");
Object.defineProperty(exports, "listStaffPayments", { enumerable: true, get: function () { return reconcile_iyzico_payment_1.listStaffPayments; } });
Object.defineProperty(exports, "reconcileIyzicoPayment", { enumerable: true, get: function () { return reconcile_iyzico_payment_1.reconcileIyzicoPayment; } });
const payment_verification_1 = require("./payments/payment_verification");
Object.defineProperty(exports, "verifyIyzicoPaymentForJob", { enumerable: true, get: function () { return payment_verification_1.verifyIyzicoPaymentForJob; } });
const iyzico_reversal_1 = require("./payments/iyzico_reversal");
Object.defineProperty(exports, "adminRefundJobPayment", { enumerable: true, get: function () { return iyzico_reversal_1.adminRefundJobPayment; } });
Object.defineProperty(exports, "reverseIyzicoPayment", { enumerable: true, get: function () { return iyzico_reversal_1.reverseIyzicoPayment; } });
const provider_finance_profile_1 = require("./payments/provider_finance_profile");
Object.defineProperty(exports, "getProviderFinanceProfile", { enumerable: true, get: function () { return provider_finance_profile_1.getProviderFinanceProfile; } });
Object.defineProperty(exports, "listProviderFinanceReviews", { enumerable: true, get: function () { return provider_finance_profile_1.listProviderFinanceReviews; } });
Object.defineProperty(exports, "listAllProviderFinanceStatuses", { enumerable: true, get: function () { return provider_finance_profile_1.listAllProviderFinanceStatuses; } });
Object.defineProperty(exports, "saveProviderFinanceProfile", { enumerable: true, get: function () { return provider_finance_profile_1.saveProviderFinanceProfile; } });
Object.defineProperty(exports, "reviewProviderFinanceProfile", { enumerable: true, get: function () { return provider_finance_profile_1.reviewProviderFinanceProfile; } });
Object.defineProperty(exports, "createProviderWithdrawalRequest", { enumerable: true, get: function () { return provider_finance_profile_1.createProviderWithdrawalRequest; } });
Object.defineProperty(exports, "reviewStrictSandboxCompany", { enumerable: true, get: function () { return provider_finance_profile_1.reviewStrictSandboxCompany; } });
Object.defineProperty(exports, "repairStrictSandboxFinanceIsolation", { enumerable: true, get: function () { return provider_finance_profile_1.repairStrictSandboxFinanceIsolation; } });
const expense_voucher_1 = require("./payments/expense_voucher");
Object.defineProperty(exports, "createExpenseVoucher", { enumerable: true, get: function () { return expense_voucher_1.createExpenseVoucher; } });
Object.defineProperty(exports, "advanceExpenseVoucher", { enumerable: true, get: function () { return expense_voucher_1.advanceExpenseVoucher; } });
Object.defineProperty(exports, "getExpenseVoucherPrintDocument", { enumerable: true, get: function () { return expense_voucher_1.getExpenseVoucherPrintDocument; } });
Object.defineProperty(exports, "listMyExpenseVouchers", { enumerable: true, get: function () { return expense_voucher_1.listMyExpenseVouchers; } });
Object.defineProperty(exports, "listPayoutDocuments", { enumerable: true, get: function () { return expense_voucher_1.listPayoutDocuments; } });
const notification_triggers_helpers_1 = require("./notifications/notification_triggers_helpers");
const offer_received_copy_1 = require("./notifications/offer_received_copy");
const dispatch_notification_callable_1 = require("./notifications/dispatch_notification_callable");
Object.defineProperty(exports, "createInAppNotification", { enumerable: true, get: function () { return dispatch_notification_callable_1.createInAppNotification; } });
Object.defineProperty(exports, "dispatchNotification", { enumerable: true, get: function () { return dispatch_notification_callable_1.dispatchNotification; } });
Object.defineProperty(exports, "cancelNotificationReminders", { enumerable: true, get: function () { return dispatch_notification_callable_1.cancelNotificationReminders; } });
Object.defineProperty(exports, "sendTestEmailNotification", { enumerable: true, get: function () { return dispatch_notification_callable_1.sendTestEmailNotification; } });
const reminder_worker_1 = require("./notifications/reminder_worker");
Object.defineProperty(exports, "processNotificationReminders", { enumerable: true, get: function () { return reminder_worker_1.processNotificationReminders; } });
const provider_onboarding_nurture_1 = require("./marketplace/provider_onboarding_nurture");
Object.defineProperty(exports, "providerOnboardingNurtureCron", { enumerable: true, get: function () { return provider_onboarding_nurture_1.providerOnboardingNurtureCron; } });
Object.defineProperty(exports, "adminRunProviderOnboardingNurture", { enumerable: true, get: function () { return provider_onboarding_nurture_1.adminRunProviderOnboardingNurture; } });
const provider_outreach_1 = require("./marketplace/provider_outreach");
Object.defineProperty(exports, "providerOutreachAutomation", { enumerable: true, get: function () { return provider_outreach_1.providerOutreachAutomation; } });
const provider_review_automation_1 = require("./admin/provider_review_automation");
Object.defineProperty(exports, "providerReviewAutomation", { enumerable: true, get: function () { return provider_review_automation_1.providerReviewAutomation; } });
Object.defineProperty(exports, "providerReviewDocsAutomation", { enumerable: true, get: function () { return provider_review_automation_1.providerReviewDocsAutomation; } });
const provider_document_nudge_1 = require("./marketplace/provider_document_nudge");
Object.defineProperty(exports, "providerDocumentNudgeCron", { enumerable: true, get: function () { return provider_document_nudge_1.providerDocumentNudgeCron; } });
const provider_lead_follow_up_1 = require("./marketplace/provider_lead_follow_up");
Object.defineProperty(exports, "providerLeadFirstCall", { enumerable: true, get: function () { return provider_lead_follow_up_1.providerLeadFirstCall; } });
Object.defineProperty(exports, "providerLeadFollowUpCron", { enumerable: true, get: function () { return provider_lead_follow_up_1.providerLeadFollowUpCron; } });
Object.defineProperty(exports, "providerLeadFollowUpDigestCron", { enumerable: true, get: function () { return provider_lead_follow_up_1.providerLeadFollowUpDigestCron; } });
const provider_finance_nurture_1 = require("./payments/provider_finance_nurture");
Object.defineProperty(exports, "providerFinanceNurtureCron", { enumerable: true, get: function () { return provider_finance_nurture_1.providerFinanceNurtureCron; } });
Object.defineProperty(exports, "adminRunProviderFinanceNurture", { enumerable: true, get: function () { return provider_finance_nurture_1.adminRunProviderFinanceNurture; } });
const customer_onboarding_nurture_1 = require("./marketplace/customer_onboarding_nurture");
Object.defineProperty(exports, "customerOnboardingNurtureCron", { enumerable: true, get: function () { return customer_onboarding_nurture_1.customerOnboardingNurtureCron; } });
Object.defineProperty(exports, "adminRunCustomerOnboardingNurture", { enumerable: true, get: function () { return customer_onboarding_nurture_1.adminRunCustomerOnboardingNurture; } });
const repair_notification_settings_callable_1 = require("./notifications/repair_notification_settings_callable");
Object.defineProperty(exports, "repairAllUserNotificationSettings", { enumerable: true, get: function () { return repair_notification_settings_callable_1.repairAllUserNotificationSettings; } });
const notification_secrets_1 = require("./notifications/notification_secrets");
const staff_alert_1 = require("./notifications/staff_alert");
const provider_submission_alert_1 = require("./notifications/provider_submission_alert");
const push_provider_1 = require("./notifications/push_provider");
const job_status_notice_1 = require("./notifications/job_status_notice");
const job_cancelled_statuses_1 = require("./marketplace/job_cancelled_statuses");
const provider_job_lock_1 = require("./marketplace/provider_job_lock");
const usta_tier_1 = require("./marketplace/usta_tier");
Object.defineProperty(exports, "ustaTierCron", { enumerable: true, get: function () { return usta_tier_1.ustaTierCron; } });
const offer_admin_financials_1 = require("./pricing/offer_admin_financials");
const seed_test_accounts_callable_1 = require("./test_accounts/seed_test_accounts_callable");
Object.defineProperty(exports, "seedSimpleTestAccounts", { enumerable: true, get: function () { return seed_test_accounts_callable_1.seedSimpleTestAccounts; } });
Object.defineProperty(exports, "seedTestAccounts", { enumerable: true, get: function () { return seed_test_accounts_callable_1.seedTestAccounts; } });
Object.defineProperty(exports, "verifyTestAccounts", { enumerable: true, get: function () { return seed_test_accounts_callable_1.verifyTestAccounts; } });
Object.defineProperty(exports, "checkTestAccountsHealth", { enumerable: true, get: function () { return seed_test_accounts_callable_1.checkTestAccountsHealth; } });
Object.defineProperty(exports, "checkSimpleTestAccountsHealth", { enumerable: true, get: function () { return seed_test_accounts_callable_1.checkSimpleTestAccountsHealth; } });
const create_test_login_token_1 = require("./test_accounts/create_test_login_token");
Object.defineProperty(exports, "createTestLoginToken", { enumerable: true, get: function () { return create_test_login_token_1.createTestLoginToken; } });
const super_test_account_1 = require("./test_accounts/super_test_account");
Object.defineProperty(exports, "createOrRepairSuperTestAccount", { enumerable: true, get: function () { return super_test_account_1.createOrRepairSuperTestAccount; } });
Object.defineProperty(exports, "ensureSuperTestAccount", { enumerable: true, get: function () { return super_test_account_1.ensureSuperTestAccount; } });
Object.defineProperty(exports, "startSuperTestRun", { enumerable: true, get: function () { return super_test_account_1.startSuperTestRun; } });
Object.defineProperty(exports, "repairSuperTestRun", { enumerable: true, get: function () { return super_test_account_1.repairSuperTestRun; } });
Object.defineProperty(exports, "repairSuperTestPrimaryCategory", { enumerable: true, get: function () { return super_test_account_1.repairSuperTestPrimaryCategory; } });
Object.defineProperty(exports, "resetSuperTestRun", { enumerable: true, get: function () { return super_test_account_1.resetSuperTestRun; } });
Object.defineProperty(exports, "cleanupSuperTestData", { enumerable: true, get: function () { return super_test_account_1.cleanupSuperTestData; } });
Object.defineProperty(exports, "diagnoseSuperTestRun", { enumerable: true, get: function () { return super_test_account_1.diagnoseSuperTestRun; } });
Object.defineProperty(exports, "clearOwnTestAccountFlag", { enumerable: true, get: function () { return super_test_account_1.clearOwnTestAccountFlag; } });
const new_job_alert_1 = require("./marketplace/new_job_alert");
const resolve_service_availability_1 = require("./marketplace/resolve_service_availability");
const create_customer_job_request_1 = require("./marketplace/create_customer_job_request");
Object.defineProperty(exports, "createCustomerJobRequest", { enumerable: true, get: function () { return create_customer_job_request_1.createCustomerJobRequest; } });
const customer_job_cancellation_1 = require("./marketplace/customer_job_cancellation");
Object.defineProperty(exports, "cancelCustomerJob", { enumerable: true, get: function () { return customer_job_cancellation_1.cancelCustomerJob; } });
Object.defineProperty(exports, "reconcileCustomerActiveFlow", { enumerable: true, get: function () { return customer_job_cancellation_1.reconcileCustomerActiveFlow; } });
const customer_active_flow_1 = require("./marketplace/customer_active_flow");
const customer_open_jobs_policy_1 = require("./marketplace/customer_open_jobs_policy");
const submit_provider_offer_1 = require("./marketplace/submit_provider_offer");
Object.defineProperty(exports, "submitProviderOffer", { enumerable: true, get: function () { return submit_provider_offer_1.submitProviderOffer; } });
const provider_quick_lead_1 = require("./marketplace/provider_quick_lead");
Object.defineProperty(exports, "submitProviderQuickLead", { enumerable: true, get: function () { return provider_quick_lead_1.submitProviderQuickLead; } });
const customer_quick_lead_1 = require("./marketplace/customer_quick_lead");
Object.defineProperty(exports, "submitCustomerQuickLead", { enumerable: true, get: function () { return customer_quick_lead_1.submitCustomerQuickLead; } });
const customer_lead_follow_up_1 = require("./marketplace/customer_lead_follow_up");
Object.defineProperty(exports, "customerLeadFollowUpCron", { enumerable: true, get: function () { return customer_lead_follow_up_1.customerLeadFollowUpCron; } });
const customer_request_link_1 = require("./marketplace/customer_request_link");
Object.defineProperty(exports, "customerRequestLink", { enumerable: true, get: function () { return customer_request_link_1.customerRequestLink; } });
Object.defineProperty(exports, "customerRequestLinkCron", { enumerable: true, get: function () { return customer_request_link_1.customerRequestLinkCron; } });
const update_provider_offer_1 = require("./marketplace/update_provider_offer");
Object.defineProperty(exports, "updateProviderOffer", { enumerable: true, get: function () { return update_provider_offer_1.updateProviderOffer; } });
const fixed_price_orders_1 = require("./marketplace/fixed_price_orders");
const cleanza_job_invite_1 = require("./marketplace/cleanza_job_invite");
Object.defineProperty(exports, "inviteProviderToCleanzaJob", { enumerable: true, get: function () { return cleanza_job_invite_1.inviteProviderToCleanzaJob; } });
const cleanza_quote_requests_1 = require("./marketplace/cleanza_quote_requests");
Object.defineProperty(exports, "declineCleanzaQuote", { enumerable: true, get: function () { return cleanza_quote_requests_1.declineCleanzaQuote; } });
Object.defineProperty(exports, "presentCleanzaQuotes", { enumerable: true, get: function () { return cleanza_quote_requests_1.presentCleanzaQuotes; } });
Object.defineProperty(exports, "requestCleanzaQuotes", { enumerable: true, get: function () { return cleanza_quote_requests_1.requestCleanzaQuotes; } });
Object.defineProperty(exports, "submitCleanzaQuote", { enumerable: true, get: function () { return cleanza_quote_requests_1.submitCleanzaQuote; } });
const project_desk_system_1 = require("./marketplace/project_desk_system");
Object.defineProperty(exports, "assignStrategicFieldAdvisor", { enumerable: true, get: function () { return project_desk_system_1.assignStrategicFieldAdvisor; } });
Object.defineProperty(exports, "decideProjectDeskCase", { enumerable: true, get: function () { return project_desk_system_1.decideProjectDeskCase; } });
Object.defineProperty(exports, "getCustomerProjectDeskStatus", { enumerable: true, get: function () { return project_desk_system_1.getCustomerProjectDeskStatus; } });
Object.defineProperty(exports, "getProjectDeskCard", { enumerable: true, get: function () { return project_desk_system_1.getProjectDeskCard; } });
Object.defineProperty(exports, "listProjectDeskQueue", { enumerable: true, get: function () { return project_desk_system_1.listProjectDeskQueue; } });
Object.defineProperty(exports, "proposeProjectStagedPaymentPlan", { enumerable: true, get: function () { return project_desk_system_1.proposeProjectStagedPaymentPlan; } });
Object.defineProperty(exports, "publishProjectDeskJob", { enumerable: true, get: function () { return project_desk_system_1.publishProjectDeskJob; } });
Object.defineProperty(exports, "submitAdvisorRecommendation", { enumerable: true, get: function () { return project_desk_system_1.submitAdvisorRecommendation; } });
const marketplace_search_1 = require("./marketplace/marketplace_search");
Object.defineProperty(exports, "searchMarketplaceProviders", { enumerable: true, get: function () { return marketplace_search_1.searchMarketplaceProviders; } });
const phone_identity_registry_1 = require("./identity/phone_identity_registry");
Object.defineProperty(exports, "claimVerifiedPhone", { enumerable: true, get: function () { return phone_identity_registry_1.claimVerifiedPhone; } });
Object.defineProperty(exports, "auditPhoneIdentityConflicts", { enumerable: true, get: function () { return phone_identity_registry_1.auditPhoneIdentityConflicts; } });
const phone_otp_1 = require("./identity/phone_otp");
Object.defineProperty(exports, "sendPhoneOtp", { enumerable: true, get: function () { return phone_otp_1.sendPhoneOtp; } });
Object.defineProperty(exports, "verifyPhoneOtp", { enumerable: true, get: function () { return phone_otp_1.verifyPhoneOtp; } });
const customer_price_estimate_history_1 = require("./customer/customer_price_estimate_history");
Object.defineProperty(exports, "saveCustomerPriceEstimate", { enumerable: true, get: function () { return customer_price_estimate_history_1.saveCustomerPriceEstimate; } });
Object.defineProperty(exports, "listCustomerPriceEstimates", { enumerable: true, get: function () { return customer_price_estimate_history_1.listCustomerPriceEstimates; } });
Object.defineProperty(exports, "getCustomerPriceEstimateRecord", { enumerable: true, get: function () { return customer_price_estimate_history_1.getCustomerPriceEstimateRecord; } });
const customer_price_research_1 = require("./marketplace/customer_price_research");
Object.defineProperty(exports, "submitCustomerPriceResearch", { enumerable: true, get: function () { return customer_price_research_1.submitCustomerPriceResearch; } });
Object.defineProperty(exports, "listCustomerPriceResearch", { enumerable: true, get: function () { return customer_price_research_1.listCustomerPriceResearch; } });
Object.defineProperty(exports, "getCustomerPriceResearch", { enumerable: true, get: function () { return customer_price_research_1.getCustomerPriceResearch; } });
Object.defineProperty(exports, "cancelCustomerPriceResearch", { enumerable: true, get: function () { return customer_price_research_1.cancelCustomerPriceResearch; } });
Object.defineProperty(exports, "listProviderPriceResearchFeed", { enumerable: true, get: function () { return customer_price_research_1.listProviderPriceResearchFeed; } });
Object.defineProperty(exports, "submitProviderPriceIndication", { enumerable: true, get: function () { return customer_price_research_1.submitProviderPriceIndication; } });
Object.defineProperty(exports, "convertPriceResearchToJob", { enumerable: true, get: function () { return customer_price_research_1.convertPriceResearchToJob; } });
const customer_address_system_1 = require("./customer/customer_address_system");
Object.defineProperty(exports, "listCustomerSavedAddresses", { enumerable: true, get: function () { return customer_address_system_1.listCustomerSavedAddresses; } });
Object.defineProperty(exports, "upsertCustomerSavedAddress", { enumerable: true, get: function () { return customer_address_system_1.upsertCustomerSavedAddress; } });
Object.defineProperty(exports, "archiveCustomerSavedAddress", { enumerable: true, get: function () { return customer_address_system_1.archiveCustomerSavedAddress; } });
const platform_message_system_1 = require("./messaging/platform_message_system");
Object.defineProperty(exports, "sendPlatformMessage", { enumerable: true, get: function () { return platform_message_system_1.sendPlatformMessage; } });
Object.defineProperty(exports, "markPlatformMessagesRead", { enumerable: true, get: function () { return platform_message_system_1.markPlatformMessagesRead; } });
Object.defineProperty(exports, "reportPlatformMessage", { enumerable: true, get: function () { return platform_message_system_1.reportPlatformMessage; } });
Object.defineProperty(exports, "blockPlatformParticipant", { enumerable: true, get: function () { return platform_message_system_1.blockPlatformParticipant; } });
Object.defineProperty(exports, "getPlatformUnreadCount", { enumerable: true, get: function () { return platform_message_system_1.getPlatformUnreadCount; } });
const check_customer_service_availability_callable_1 = require("./marketplace/check_customer_service_availability_callable");
Object.defineProperty(exports, "checkCustomerServiceAvailability", { enumerable: true, get: function () { return check_customer_service_availability_callable_1.checkCustomerServiceAvailability; } });
const accept_offer_for_job_1 = require("./marketplace/accept_offer_for_job");
Object.defineProperty(exports, "acceptOfferForJob", { enumerable: true, get: function () { return accept_offer_for_job_1.acceptOfferForJob; } });
const mark_mock_payment_received_1 = require("./payments/mark_mock_payment_received");
Object.defineProperty(exports, "markMockPaymentReceived", { enumerable: true, get: function () { return mark_mock_payment_received_1.markMockPaymentReceived; } });
const complete_mock_job_payment_1 = require("./payments/complete_mock_job_payment");
Object.defineProperty(exports, "completeMockJobPayment", { enumerable: true, get: function () { return complete_mock_job_payment_1.completeMockJobPayment; } });
const confirm_job_otp_1 = require("./payments/confirm_job_otp");
Object.defineProperty(exports, "confirmJobOtp", { enumerable: true, get: function () { return confirm_job_otp_1.confirmJobOtp; } });
const advance_provider_workflow_1 = require("./marketplace/advance_provider_workflow");
Object.defineProperty(exports, "advanceProviderWorkflow", { enumerable: true, get: function () { return advance_provider_workflow_1.advanceProviderWorkflow; } });
const phase10_closure_1 = require("./marketplace/phase10_closure");
Object.defineProperty(exports, "recordJobEvidenceStage", { enumerable: true, get: function () { return phase10_closure_1.recordJobEvidenceStage; } });
Object.defineProperty(exports, "approveJobQualityReview", { enumerable: true, get: function () { return phase10_closure_1.approveJobQualityReview; } });
Object.defineProperty(exports, "requestJobCorrection", { enumerable: true, get: function () { return phase10_closure_1.requestJobCorrection; } });
Object.defineProperty(exports, "submitJobCorrection", { enumerable: true, get: function () { return phase10_closure_1.submitJobCorrection; } });
Object.defineProperty(exports, "createJobIncident", { enumerable: true, get: function () { return phase10_closure_1.createJobIncident; } });
Object.defineProperty(exports, "resolveJobIncident", { enumerable: true, get: function () { return phase10_closure_1.resolveJobIncident; } });
Object.defineProperty(exports, "acceptContractChangeOrder", { enumerable: true, get: function () { return phase10_closure_1.acceptContractChangeOrder; } });
Object.defineProperty(exports, "activateContractChangeOrderMockPayment", { enumerable: true, get: function () { return phase10_closure_1.activateContractChangeOrderMockPayment; } });
Object.defineProperty(exports, "rejectContractChangeOrder", { enumerable: true, get: function () { return phase10_closure_1.rejectContractChangeOrder; } });
Object.defineProperty(exports, "markJobCancellationMockState", { enumerable: true, get: function () { return phase10_closure_1.markJobCancellationMockState; } });
Object.defineProperty(exports, "adminForceCompleteJob", { enumerable: true, get: function () { return phase10_closure_1.adminForceCompleteJob; } });
Object.defineProperty(exports, "resendJobOtp", { enumerable: true, get: function () { return phase10_closure_1.resendJobOtp; } });
const broadcast_campaign_1 = require("./notifications/broadcast_campaign");
Object.defineProperty(exports, "createBroadcastCampaign", { enumerable: true, get: function () { return broadcast_campaign_1.createBroadcastCampaign; } });
Object.defineProperty(exports, "sendBroadcastCampaign", { enumerable: true, get: function () { return broadcast_campaign_1.sendBroadcastCampaign; } });
const contract_engine_1 = require("./legal/contract_engine");
Object.defineProperty(exports, "seedLegalTestTemplates", { enumerable: true, get: function () { return contract_engine_1.seedLegalTestTemplates; } });
Object.defineProperty(exports, "generateLegalDocumentInstance", { enumerable: true, get: function () { return contract_engine_1.generateLegalDocumentInstance; } });
Object.defineProperty(exports, "acceptLegalDocument", { enumerable: true, get: function () { return contract_engine_1.acceptLegalDocument; } });
Object.defineProperty(exports, "verifyLegalDocumentHash", { enumerable: true, get: function () { return contract_engine_1.verifyLegalDocumentHash; } });
Object.defineProperty(exports, "createContractChangeOrder", { enumerable: true, get: function () { return contract_engine_1.createContractChangeOrder; } });
Object.defineProperty(exports, "createLegalDisputeCase", { enumerable: true, get: function () { return contract_engine_1.createLegalDisputeCase; } });
const legal_release_1 = require("./legal/legal_release");
Object.defineProperty(exports, "recordLegalReleaseAcceptance", { enumerable: true, get: function () { return legal_release_1.recordLegalReleaseAcceptance; } });
Object.defineProperty(exports, "withdrawLegalReleaseConsent", { enumerable: true, get: function () { return legal_release_1.withdrawLegalReleaseConsent; } });
const reset_prelaunch_transactional_1 = require("./test_accounts/reset_prelaunch_transactional");
Object.defineProperty(exports, "resetPrelaunchTransactionalData", { enumerable: true, get: function () { return reset_prelaunch_transactional_1.resetPrelaunchTransactionalData; } });
const reset_sandbox_customer_job_test_state_1 = require("./test_accounts/reset_sandbox_customer_job_test_state");
Object.defineProperty(exports, "resetSandboxCustomerJobTestState", { enumerable: true, get: function () { return reset_sandbox_customer_job_test_state_1.resetSandboxCustomerJobTestState; } });
const discovery_operator_requests_1 = require("./marketplace/discovery_operator_requests");
Object.defineProperty(exports, "submitDiscoveryOperatorRequest", { enumerable: true, get: function () { return discovery_operator_requests_1.submitDiscoveryOperatorRequest; } });
Object.defineProperty(exports, "selectDiscoveryOperator", { enumerable: true, get: function () { return discovery_operator_requests_1.selectDiscoveryOperator; } });
Object.defineProperty(exports, "advanceDiscoveryWorkflow", { enumerable: true, get: function () { return discovery_operator_requests_1.advanceDiscoveryWorkflow; } });
Object.defineProperty(exports, "repairStuckDiscoveryJobs", { enumerable: true, get: function () { return discovery_operator_requests_1.repairStuckDiscoveryJobs; } });
const discovery_workplan_1 = require("./marketplace/discovery_workplan");
Object.defineProperty(exports, "submitDiscoveryReportWithWorkplan", { enumerable: true, get: function () { return discovery_workplan_1.submitDiscoveryReportWithWorkplan; } });
Object.defineProperty(exports, "approveWorkPlanJobsForPublishing", { enumerable: true, get: function () { return discovery_workplan_1.approveWorkPlanJobsForPublishing; } });
Object.defineProperty(exports, "requestWorkPlanRevision", { enumerable: true, get: function () { return discovery_workplan_1.requestWorkPlanRevision; } });
Object.defineProperty(exports, "selectCustomerExecutionModel", { enumerable: true, get: function () { return discovery_workplan_1.selectCustomerExecutionModel; } });
Object.defineProperty(exports, "approveChildJobScope", { enumerable: true, get: function () { return discovery_workplan_1.approveChildJobScope; } });
Object.defineProperty(exports, "regenerateWorkPlanDrafts", { enumerable: true, get: function () { return discovery_workplan_1.regenerateWorkPlanDrafts; } });
Object.defineProperty(exports, "repairStuckImplementationWorkplan", { enumerable: true, get: function () { return discovery_workplan_1.repairStuckImplementationWorkplan; } });
const team_system_1 = require("./marketplace/team_system");
Object.defineProperty(exports, "createTeam", { enumerable: true, get: function () { return team_system_1.createTeam; } });
Object.defineProperty(exports, "inviteTeamMember", { enumerable: true, get: function () { return team_system_1.inviteTeamMember; } });
Object.defineProperty(exports, "respondTeamInvitation", { enumerable: true, get: function () { return team_system_1.respondTeamInvitation; } });
Object.defineProperty(exports, "submitTeamForReview", { enumerable: true, get: function () { return team_system_1.submitTeamForReview; } });
Object.defineProperty(exports, "adminReviewTeam", { enumerable: true, get: function () { return team_system_1.adminReviewTeam; } });
Object.defineProperty(exports, "publishTeamProjectPackage", { enumerable: true, get: function () { return team_system_1.publishTeamProjectPackage; } });
Object.defineProperty(exports, "submitTeamProjectOffer", { enumerable: true, get: function () { return team_system_1.submitTeamProjectOffer; } });
Object.defineProperty(exports, "acceptTeamProjectOffer", { enumerable: true, get: function () { return team_system_1.acceptTeamProjectOffer; } });
Object.defineProperty(exports, "ensureSuperTestTeam", { enumerable: true, get: function () { return team_system_1.ensureSuperTestTeam; } });
Object.defineProperty(exports, "transferTeamLeadership", { enumerable: true, get: function () { return team_system_1.transferTeamLeadership; } });
Object.defineProperty(exports, "evaluateTeamPackageEligibility", { enumerable: true, get: function () { return team_system_1.evaluateTeamPackageEligibility; } });
Object.defineProperty(exports, "repairActiveSuperTestPackageEligibility", { enumerable: true, get: function () { return team_system_1.repairActiveSuperTestPackageEligibility; } });
Object.defineProperty(exports, "repairSubmittedTeamOfferCustomerVisibility", { enumerable: true, get: function () { return team_system_1.repairSubmittedTeamOfferCustomerVisibility; } });
Object.defineProperty(exports, "createProjectExecutionModelChangeRequest", { enumerable: true, get: function () { return team_system_1.createProjectExecutionModelChangeRequest; } });
const team_execution_1 = require("./marketplace/team_execution");
Object.defineProperty(exports, "markTeamProjectMockPayment", { enumerable: true, get: function () { return team_execution_1.markTeamProjectMockPayment; } });
Object.defineProperty(exports, "assignTeamProjectMember", { enumerable: true, get: function () { return team_execution_1.assignTeamProjectMember; } });
Object.defineProperty(exports, "updateTeamAssignmentFieldStatus", { enumerable: true, get: function () { return team_execution_1.updateTeamAssignmentFieldStatus; } });
Object.defineProperty(exports, "createTeamProjectEvidence", { enumerable: true, get: function () { return team_execution_1.createTeamProjectEvidence; } });
Object.defineProperty(exports, "leaderReviewTeamAssignment", { enumerable: true, get: function () { return team_execution_1.leaderReviewTeamAssignment; } });
Object.defineProperty(exports, "customerApproveTeamMilestone", { enumerable: true, get: function () { return team_execution_1.customerApproveTeamMilestone; } });
Object.defineProperty(exports, "resendTeamMilestoneOtp", { enumerable: true, get: function () { return team_execution_1.resendTeamMilestoneOtp; } });
Object.defineProperty(exports, "createTeamProjectIssue", { enumerable: true, get: function () { return team_execution_1.createTeamProjectIssue; } });
Object.defineProperty(exports, "finalizeTeamProject", { enumerable: true, get: function () { return team_execution_1.finalizeTeamProject; } });
Object.defineProperty(exports, "submitTeamProjectRating", { enumerable: true, get: function () { return team_execution_1.submitTeamProjectRating; } });
Object.defineProperty(exports, "diagnoseTeamFlow", { enumerable: true, get: function () { return team_execution_1.diagnoseTeamFlow; } });
const team_membership_network_1 = require("./marketplace/team_membership_network");
Object.defineProperty(exports, "listDiscoverableTeams", { enumerable: true, get: function () { return team_membership_network_1.listDiscoverableTeams; } });
Object.defineProperty(exports, "getPublicTeamProfile", { enumerable: true, get: function () { return team_membership_network_1.getPublicTeamProfile; } });
Object.defineProperty(exports, "updateTeamRecruitmentStatus", { enumerable: true, get: function () { return team_membership_network_1.updateTeamRecruitmentStatus; } });
Object.defineProperty(exports, "submitTeamMembershipRequest", { enumerable: true, get: function () { return team_membership_network_1.submitTeamMembershipRequest; } });
Object.defineProperty(exports, "withdrawTeamMembershipRequest", { enumerable: true, get: function () { return team_membership_network_1.withdrawTeamMembershipRequest; } });
Object.defineProperty(exports, "resolveTeamMembershipRequest", { enumerable: true, get: function () { return team_membership_network_1.resolveTeamMembershipRequest; } });
Object.defineProperty(exports, "leaveTeam", { enumerable: true, get: function () { return team_membership_network_1.leaveTeam; } });
Object.defineProperty(exports, "removeTeamMember", { enumerable: true, get: function () { return team_membership_network_1.removeTeamMember; } });
Object.defineProperty(exports, "updateMemberRosterRole", { enumerable: true, get: function () { return team_membership_network_1.updateMemberRosterRole; } });
Object.defineProperty(exports, "updateMemberAvailability", { enumerable: true, get: function () { return team_membership_network_1.updateMemberAvailability; } });
Object.defineProperty(exports, "sendTeamChannelMessage", { enumerable: true, get: function () { return team_membership_network_1.sendTeamChannelMessage; } });
Object.defineProperty(exports, "countMyTeamMemberships", { enumerable: true, get: function () { return team_membership_network_1.countMyTeamMemberships; } });
const organization_system_1 = require("./marketplace/organization_system");
Object.defineProperty(exports, "createOrganization", { enumerable: true, get: function () { return organization_system_1.createOrganization; } });
Object.defineProperty(exports, "inviteOrganizationMember", { enumerable: true, get: function () { return organization_system_1.inviteOrganizationMember; } });
const corporate_invoice_1 = require("./marketplace/corporate_invoice");
Object.defineProperty(exports, "getCorporateJobInvoiceData", { enumerable: true, get: function () { return corporate_invoice_1.getCorporateJobInvoiceData; } });
const job_invoice_1 = require("./marketplace/job_invoice");
Object.defineProperty(exports, "getJobInvoiceRecord", { enumerable: true, get: function () { return job_invoice_1.getJobInvoiceRecord; } });
const customer_invoice_helper_1 = require("./marketplace/customer_invoice_helper");
Object.defineProperty(exports, "listCustomerInvoiceHelperItems", { enumerable: true, get: function () { return customer_invoice_helper_1.listCustomerInvoiceHelperItems; } });
Object.defineProperty(exports, "markCustomerInvoiceHandled", { enumerable: true, get: function () { return customer_invoice_helper_1.markCustomerInvoiceHandled; } });
const corporate_recurring_system_1 = require("./marketplace/corporate_recurring_system");
Object.defineProperty(exports, "createMaintenancePlan", { enumerable: true, get: function () { return corporate_recurring_system_1.createMaintenancePlan; } });
Object.defineProperty(exports, "setMaintenancePlanStatus", { enumerable: true, get: function () { return corporate_recurring_system_1.setMaintenancePlanStatus; } });
Object.defineProperty(exports, "generateMaintenanceOccurrence", { enumerable: true, get: function () { return corporate_recurring_system_1.generateMaintenanceOccurrence; } });
Object.defineProperty(exports, "createCorporateRequest", { enumerable: true, get: function () { return corporate_recurring_system_1.createCorporateRequest; } });
Object.defineProperty(exports, "approveCorporateRequest", { enumerable: true, get: function () { return corporate_recurring_system_1.approveCorporateRequest; } });
Object.defineProperty(exports, "recordCorporateServiceReport", { enumerable: true, get: function () { return corporate_recurring_system_1.recordCorporateServiceReport; } });
const corporate_payment_1 = require("./marketplace/corporate_payment");
Object.defineProperty(exports, "markCorporateMockPayment", { enumerable: true, get: function () { return corporate_payment_1.markCorporateMockPayment; } });
const corporate_sla_monitor_1 = require("./marketplace/corporate_sla_monitor");
Object.defineProperty(exports, "checkCorporateSlaBreaches", { enumerable: true, get: function () { return corporate_sla_monitor_1.checkCorporateSlaBreaches; } });
const regulated_credentials_1 = require("./marketplace/regulated_credentials");
Object.defineProperty(exports, "evaluateRegulatedProviderEligibility", { enumerable: true, get: function () { return regulated_credentials_1.evaluateRegulatedProviderEligibility; } });
const regulated_work_gate_1 = require("./marketplace/regulated_work_gate");
Object.defineProperty(exports, "submitProviderCapabilityRequest", { enumerable: true, get: function () { return regulated_work_gate_1.submitProviderCapabilityRequest; } });
const job_reviews_1 = require("./marketplace/job_reviews");
Object.defineProperty(exports, "submitJobReview", { enumerable: true, get: function () { return job_reviews_1.submitJobReview; } });
const product_orders_1 = require("./marketplace/product_orders");
Object.defineProperty(exports, "autoConfirmProductOrders", { enumerable: true, get: function () { return product_orders_1.autoConfirmProductOrders; } });
Object.defineProperty(exports, "cancelProductOrder", { enumerable: true, get: function () { return product_orders_1.cancelProductOrder; } });
Object.defineProperty(exports, "createProductOrder", { enumerable: true, get: function () { return product_orders_1.createProductOrder; } });
Object.defineProperty(exports, "expireProductOrders", { enumerable: true, get: function () { return product_orders_1.expireProductOrders; } });
Object.defineProperty(exports, "markProductInstalled", { enumerable: true, get: function () { return product_orders_1.markProductInstalled; } });
Object.defineProperty(exports, "quoteProductOrder", { enumerable: true, get: function () { return product_orders_1.quoteProductOrder; } });
Object.defineProperty(exports, "respondProductOrder", { enumerable: true, get: function () { return product_orders_1.respondProductOrder; } });
const product_withdrawal_1 = require("./marketplace/product_withdrawal");
Object.defineProperty(exports, "declareProductWithdrawal", { enumerable: true, get: function () { return product_withdrawal_1.declareProductWithdrawal; } });
const product_catalog_1 = require("./marketplace/product_catalog");
Object.defineProperty(exports, "reviewProductListing", { enumerable: true, get: function () { return product_catalog_1.reviewProductListing; } });
Object.defineProperty(exports, "setProductListingAvailability", { enumerable: true, get: function () { return product_catalog_1.setProductListingAvailability; } });
Object.defineProperty(exports, "setProductListingFeatured", { enumerable: true, get: function () { return product_catalog_1.setProductListingFeatured; } });
Object.defineProperty(exports, "setProviderInstallZones", { enumerable: true, get: function () { return product_catalog_1.setProviderInstallZones; } });
Object.defineProperty(exports, "upsertProductListing", { enumerable: true, get: function () { return product_catalog_1.upsertProductListing; } });
Object.defineProperty(exports, "productSellerTerms", { enumerable: true, get: function () { return product_catalog_1.productSellerTerms; } });
const product_invoice_1 = require("./marketplace/product_invoice");
Object.defineProperty(exports, "attachProductInvoice", { enumerable: true, get: function () { return product_invoice_1.attachProductInvoice; } });
Object.defineProperty(exports, "getProductInvoiceInfo", { enumerable: true, get: function () { return product_invoice_1.getProductInvoiceInfo; } });
const commission_invoices_1 = require("./payments/commission_invoices");
Object.defineProperty(exports, "listCommissionInvoices", { enumerable: true, get: function () { return commission_invoices_1.listCommissionInvoices; } });
Object.defineProperty(exports, "markCommissionInvoice", { enumerable: true, get: function () { return commission_invoices_1.markCommissionInvoice; } });
const institution_jobs_1 = require("./marketplace/institution_jobs");
Object.defineProperty(exports, "institutionJobReminders", { enumerable: true, get: function () { return institution_jobs_1.institutionJobReminders; } });
Object.defineProperty(exports, "institutionJobs", { enumerable: true, get: function () { return institution_jobs_1.institutionJobs; } });
const product_sales_page_1 = require("./marketplace/product_sales_page");
Object.defineProperty(exports, "getProductSalesPage", { enumerable: true, get: function () { return product_sales_page_1.getProductSalesPage; } });
const fixed_price_catalog_1 = require("./marketplace/fixed_price_catalog");
Object.defineProperty(exports, "fixedPriceReminder", { enumerable: true, get: function () { return fixed_price_catalog_1.fixedPriceReminder; } });
Object.defineProperty(exports, "getFixedPriceComparison", { enumerable: true, get: function () { return fixed_price_catalog_1.getFixedPriceComparison; } });
Object.defineProperty(exports, "getMyFixedPrices", { enumerable: true, get: function () { return fixed_price_catalog_1.getMyFixedPrices; } });
Object.defineProperty(exports, "getPublicProviderProfile", { enumerable: true, get: function () { return fixed_price_catalog_1.getPublicProviderProfile; } });
Object.defineProperty(exports, "listProviderFixedPrices", { enumerable: true, get: function () { return fixed_price_catalog_1.listProviderFixedPrices; } });
Object.defineProperty(exports, "markFixedPriceContact", { enumerable: true, get: function () { return fixed_price_catalog_1.markFixedPriceContact; } });
Object.defineProperty(exports, "setMyFixedPrices", { enumerable: true, get: function () { return fixed_price_catalog_1.setMyFixedPrices; } });
Object.defineProperty(exports, "suggestFixedPriceJob", { enumerable: true, get: function () { return fixed_price_catalog_1.suggestFixedPriceJob; } });
const provider_service_area_1 = require("./marketplace/provider_service_area");
Object.defineProperty(exports, "providerServiceArea", { enumerable: true, get: function () { return provider_service_area_1.providerServiceArea; } });
Object.defineProperty(exports, "reviewProviderServiceArea", { enumerable: true, get: function () { return provider_service_area_1.reviewProviderServiceArea; } });
const usta_follow_up_1 = require("./marketplace/usta_follow_up");
Object.defineProperty(exports, "listUstaFollowUps", { enumerable: true, get: function () { return usta_follow_up_1.listUstaFollowUps; } });
Object.defineProperty(exports, "recordUstaFollowUp", { enumerable: true, get: function () { return usta_follow_up_1.recordUstaFollowUp; } });
const provider_travel_city_1 = require("./marketplace/provider_travel_city");
Object.defineProperty(exports, "setProviderTravelCity", { enumerable: true, get: function () { return provider_travel_city_1.setProviderTravelCity; } });
const provider_capability_admin_1 = require("./admin/provider_capability_admin");
Object.defineProperty(exports, "setProviderCapabilityStatus", { enumerable: true, get: function () { return provider_capability_admin_1.setProviderCapabilityStatus; } });
Object.defineProperty(exports, "listProviderCapabilityRequests", { enumerable: true, get: function () { return provider_capability_admin_1.listProviderCapabilityRequests; } });
Object.defineProperty(exports, "setRegulatedWorkGateMode", { enumerable: true, get: function () { return provider_capability_admin_1.setRegulatedWorkGateMode; } });
Object.defineProperty(exports, "setProviderAccountStatus", { enumerable: true, get: function () { return provider_capability_admin_1.setProviderAccountStatus; } });
Object.defineProperty(exports, "adminBackfillPendingProviderStatus", { enumerable: true, get: function () { return provider_capability_admin_1.adminBackfillPendingProviderStatus; } });
Object.defineProperty(exports, "closeProviderAccount", { enumerable: true, get: function () { return provider_capability_admin_1.closeProviderAccount; } });
Object.defineProperty(exports, "setVerificationDocumentStatus", { enumerable: true, get: function () { return provider_capability_admin_1.setVerificationDocumentStatus; } });
Object.defineProperty(exports, "adminReleaseProviderActiveJobLock", { enumerable: true, get: function () { return provider_capability_admin_1.adminReleaseProviderActiveJobLock; } });
const internal_team_dispatch_1 = require("./admin/internal_team_dispatch");
Object.defineProperty(exports, "dispatchJobToInternalTeam", { enumerable: true, get: function () { return internal_team_dispatch_1.dispatchJobToInternalTeam; } });
Object.defineProperty(exports, "reassignInternalTeamJob", { enumerable: true, get: function () { return internal_team_dispatch_1.reassignInternalTeamJob; } });
Object.defineProperty(exports, "setInternalTeamMembership", { enumerable: true, get: function () { return internal_team_dispatch_1.setInternalTeamMembership; } });
Object.defineProperty(exports, "updateInternalTeamOfferPrice", { enumerable: true, get: function () { return internal_team_dispatch_1.updateInternalTeamOfferPrice; } });
const purge_test_accounts_1 = require("./test_accounts/purge_test_accounts");
Object.defineProperty(exports, "purgeTestAccounts", { enumerable: true, get: function () { return purge_test_accounts_1.purgeTestAccounts; } });
const team_payout_shares_1 = require("./admin/team_payout_shares");
Object.defineProperty(exports, "listTeamPayoutOverview", { enumerable: true, get: function () { return team_payout_shares_1.listTeamPayoutOverview; } });
Object.defineProperty(exports, "markTeamPayoutSharePaid", { enumerable: true, get: function () { return team_payout_shares_1.markTeamPayoutSharePaid; } });
Object.defineProperty(exports, "setTeamPayoutShares", { enumerable: true, get: function () { return team_payout_shares_1.setTeamPayoutShares; } });
const system_health_monitor_1 = require("./admin/system_health_monitor");
Object.defineProperty(exports, "systemHealthMonitor", { enumerable: true, get: function () { return system_health_monitor_1.systemHealthMonitor; } });
const agent_activity_report_1 = require("./admin/agent_activity_report");
Object.defineProperty(exports, "sendDailyAgentActivityReport", { enumerable: true, get: function () { return agent_activity_report_1.sendDailyAgentActivityReport; } });
Object.defineProperty(exports, "sendAgentActivityReportNow", { enumerable: true, get: function () { return agent_activity_report_1.sendAgentActivityReportNow; } });
const crm_weekly_report_1 = require("./admin/crm_weekly_report");
Object.defineProperty(exports, "sendCrmWeeklyRedTeamReport", { enumerable: true, get: function () { return crm_weekly_report_1.sendCrmWeeklyRedTeamReport; } });
Object.defineProperty(exports, "sendCrmWeeklyRedTeamReportNow", { enumerable: true, get: function () { return crm_weekly_report_1.sendCrmWeeklyRedTeamReportNow; } });
const ad_coverage_report_1 = require("./growth/ad_coverage_report");
Object.defineProperty(exports, "adCoverageReportCron", { enumerable: true, get: function () { return ad_coverage_report_1.adCoverageReportCron; } });
Object.defineProperty(exports, "sendAdCoverageReportNow", { enumerable: true, get: function () { return ad_coverage_report_1.sendAdCoverageReportNow; } });
const crm_backlog_sweep_1 = require("./admin/crm_backlog_sweep");
Object.defineProperty(exports, "processPendingProviderApplicationCases", { enumerable: true, get: function () { return crm_backlog_sweep_1.processPendingProviderApplicationCases; } });
const provider_leaderboard_1 = require("./growth/provider_leaderboard");
Object.defineProperty(exports, "applyLeaderboardRewardsCron", { enumerable: true, get: function () { return provider_leaderboard_1.applyLeaderboardRewardsCron; } });
Object.defineProperty(exports, "getProviderLeaderboard", { enumerable: true, get: function () { return provider_leaderboard_1.getProviderLeaderboard; } });
Object.defineProperty(exports, "listPendingLeaderboardRewards", { enumerable: true, get: function () { return provider_leaderboard_1.listPendingLeaderboardRewards; } });
Object.defineProperty(exports, "markLeaderboardRebateSettled", { enumerable: true, get: function () { return provider_leaderboard_1.markLeaderboardRebateSettled; } });
Object.defineProperty(exports, "markLeaderboardRewardPaid", { enumerable: true, get: function () { return provider_leaderboard_1.markLeaderboardRewardPaid; } });
Object.defineProperty(exports, "providerLeaderboardCron", { enumerable: true, get: function () { return provider_leaderboard_1.providerLeaderboardCron; } });
Object.defineProperty(exports, "settleLeaderboardRebatesCron", { enumerable: true, get: function () { return provider_leaderboard_1.settleLeaderboardRebatesCron; } });
const meta_conversions_api_1 = require("./growth/meta_conversions_api");
Object.defineProperty(exports, "trackMetaServerEvent", { enumerable: true, get: function () { return meta_conversions_api_1.trackMetaServerEvent; } });
const growth_dashboard_1 = require("./growth/growth_dashboard");
Object.defineProperty(exports, "getGrowthDashboardSnapshot", { enumerable: true, get: function () { return growth_dashboard_1.getGrowthDashboardSnapshot; } });
const daily_growth_report_1 = require("./growth/daily_growth_report");
Object.defineProperty(exports, "sendDailyGrowthReport", { enumerable: true, get: function () { return daily_growth_report_1.sendDailyGrowthReport; } });
Object.defineProperty(exports, "sendDailyGrowthReportNow", { enumerable: true, get: function () { return daily_growth_report_1.sendDailyGrowthReportNow; } });
const landing_funnel_steps_1 = require("./growth/landing_funnel_steps");
Object.defineProperty(exports, "logLandingFunnelStep", { enumerable: true, get: function () { return landing_funnel_steps_1.logLandingFunnelStep; } });
const regulated_reports_1 = require("./marketplace/regulated_reports");
Object.defineProperty(exports, "acknowledgeRegulatedReport", { enumerable: true, get: function () { return regulated_reports_1.acknowledgeRegulatedReport; } });
Object.defineProperty(exports, "submitMaintenanceVisitReport", { enumerable: true, get: function () { return regulated_reports_1.submitMaintenanceVisitReport; } });
Object.defineProperty(exports, "submitPestApplicationReport", { enumerable: true, get: function () { return regulated_reports_1.submitPestApplicationReport; } });
Object.defineProperty(exports, "submitReportCorrection", { enumerable: true, get: function () { return regulated_reports_1.submitReportCorrection; } });
const admin_control_center_1 = require("./admin/admin_control_center");
Object.defineProperty(exports, "getAdminControlCenterSnapshot", { enumerable: true, get: function () { return admin_control_center_1.getAdminControlCenterSnapshot; } });
Object.defineProperty(exports, "executeAdminControlAction", { enumerable: true, get: function () { return admin_control_center_1.executeAdminControlAction; } });
const admin_operations_1 = require("./admin/admin_operations");
Object.defineProperty(exports, "adminGlobalSearch", { enumerable: true, get: function () { return admin_operations_1.adminGlobalSearch; } });
Object.defineProperty(exports, "listAdminApprovedProviders", { enumerable: true, get: function () { return admin_operations_1.listAdminApprovedProviders; } });
Object.defineProperty(exports, "listAdminCustomers", { enumerable: true, get: function () { return admin_operations_1.listAdminCustomers; } });
Object.defineProperty(exports, "listAdminAllUsers", { enumerable: true, get: function () { return admin_operations_1.listAdminAllUsers; } });
Object.defineProperty(exports, "getAdminProviderMap", { enumerable: true, get: function () { return admin_operations_1.getAdminProviderMap; } });
Object.defineProperty(exports, "getAdminEmergencyCandidates", { enumerable: true, get: function () { return admin_operations_1.getAdminEmergencyCandidates; } });
Object.defineProperty(exports, "correctAdminCustomerIdentity", { enumerable: true, get: function () { return admin_operations_1.correctAdminCustomerIdentity; } });
Object.defineProperty(exports, "adminRevertAccidentalProviderRegistration", { enumerable: true, get: function () { return admin_operations_1.adminRevertAccidentalProviderRegistration; } });
Object.defineProperty(exports, "sendAdminEmergencyInvitation", { enumerable: true, get: function () { return admin_operations_1.sendAdminEmergencyInvitation; } });
Object.defineProperty(exports, "getAdminOperationalLocation", { enumerable: true, get: function () { return admin_operations_1.getAdminOperationalLocation; } });
Object.defineProperty(exports, "repairAdminJobTestDataFlag", { enumerable: true, get: function () { return admin_operations_1.repairAdminJobTestDataFlag; } });
var incomplete_signups_1 = require("./admin/incomplete_signups");
Object.defineProperty(exports, "listIncompleteSignups", { enumerable: true, get: function () { return incomplete_signups_1.listIncompleteSignups; } });
var user_name_cleanup_1 = require("./admin/user_name_cleanup");
Object.defineProperty(exports, "onUserNameWritten", { enumerable: true, get: function () { return user_name_cleanup_1.onUserNameWritten; } });
Object.defineProperty(exports, "userNameCleanup", { enumerable: true, get: function () { return user_name_cleanup_1.userNameCleanup; } });
var customer_app_handoff_1 = require("./identity/customer_app_handoff");
Object.defineProperty(exports, "createCustomerAppHandoff", { enumerable: true, get: function () { return customer_app_handoff_1.createCustomerAppHandoff; } });
Object.defineProperty(exports, "redeemCustomerAppHandoff", { enumerable: true, get: function () { return customer_app_handoff_1.redeemCustomerAppHandoff; } });
var provider_signup_link_1 = require("./identity/provider_signup_link");
Object.defineProperty(exports, "createProviderSignupLink", { enumerable: true, get: function () { return provider_signup_link_1.createProviderSignupLink; } });
Object.defineProperty(exports, "providerSignupLink", { enumerable: true, get: function () { return provider_signup_link_1.providerSignupLink; } });
var provider_signup_sms_1 = require("./identity/provider_signup_sms");
Object.defineProperty(exports, "sendProviderSignupSms", { enumerable: true, get: function () { return provider_signup_sms_1.sendProviderSignupSms; } });
Object.defineProperty(exports, "providerSignupSmsCron", { enumerable: true, get: function () { return provider_signup_sms_1.providerSignupSmsCron; } });
var fixed_price_orders_2 = require("./marketplace/fixed_price_orders");
Object.defineProperty(exports, "fixedPriceOrderExpiryCron", { enumerable: true, get: function () { return fixed_price_orders_2.fixedPriceOrderExpiryCron; } });
Object.defineProperty(exports, "listMyFixedPriceOrders", { enumerable: true, get: function () { return fixed_price_orders_2.listMyFixedPriceOrders; } });
Object.defineProperty(exports, "quoteFixedPriceOrder", { enumerable: true, get: function () { return fixed_price_orders_2.quoteFixedPriceOrder; } });
Object.defineProperty(exports, "respondFixedPriceOrder", { enumerable: true, get: function () { return fixed_price_orders_2.respondFixedPriceOrder; } });
var first_product_sms_1 = require("./marketplace/first_product_sms");
Object.defineProperty(exports, "firstProductSmsCron", { enumerable: true, get: function () { return first_product_sms_1.firstProductSmsCron; } });
var tax_info_sms_1 = require("./marketplace/tax_info_sms");
Object.defineProperty(exports, "taxInfoSmsCron", { enumerable: true, get: function () { return tax_info_sms_1.taxInfoSmsCron; } });
var seller_prospect_outreach_1 = require("./marketplace/seller_prospect_outreach");
Object.defineProperty(exports, "sellerProspectAutomation", { enumerable: true, get: function () { return seller_prospect_outreach_1.sellerProspectAutomation; } });
Object.defineProperty(exports, "sellerProspectOutreachCron", { enumerable: true, get: function () { return seller_prospect_outreach_1.sellerProspectOutreachCron; } });
var seller_applications_1 = require("./admin/seller_applications");
Object.defineProperty(exports, "getCrmSellerApplications", { enumerable: true, get: function () { return seller_applications_1.getCrmSellerApplications; } });
Object.defineProperty(exports, "updateCrmSellerApplication", { enumerable: true, get: function () { return seller_applications_1.updateCrmSellerApplication; } });
var seller_prospect_queue_1 = require("./marketplace/seller_prospect_queue");
Object.defineProperty(exports, "listSellerProspectQueue", { enumerable: true, get: function () { return seller_prospect_queue_1.listSellerProspectQueue; } });
Object.defineProperty(exports, "recordSellerProspectOutcome", { enumerable: true, get: function () { return seller_prospect_queue_1.recordSellerProspectOutcome; } });
const staff_management_1 = require("./admin/staff_management");
Object.defineProperty(exports, "ensureProtectedSuperAdmin", { enumerable: true, get: function () { return staff_management_1.ensureProtectedSuperAdmin; } });
Object.defineProperty(exports, "getAdminStaffList", { enumerable: true, get: function () { return staff_management_1.getAdminStaffList; } });
Object.defineProperty(exports, "getAdminStaffDetail", { enumerable: true, get: function () { return staff_management_1.getAdminStaffDetail; } });
Object.defineProperty(exports, "createStaffAccount", { enumerable: true, get: function () { return staff_management_1.createStaffAccount; } });
Object.defineProperty(exports, "updateStaffProfile", { enumerable: true, get: function () { return staff_management_1.updateStaffProfile; } });
Object.defineProperty(exports, "updateStaffPermissions", { enumerable: true, get: function () { return staff_management_1.updateStaffPermissions; } });
Object.defineProperty(exports, "suspendStaffAccount", { enumerable: true, get: function () { return staff_management_1.suspendStaffAccount; } });
Object.defineProperty(exports, "reactivateStaffAccount", { enumerable: true, get: function () { return staff_management_1.reactivateStaffAccount; } });
Object.defineProperty(exports, "terminateStaffAccount", { enumerable: true, get: function () { return staff_management_1.terminateStaffAccount; } });
Object.defineProperty(exports, "revokeStaffSessions", { enumerable: true, get: function () { return staff_management_1.revokeStaffSessions; } });
Object.defineProperty(exports, "generateStaffPasswordResetLink", { enumerable: true, get: function () { return staff_management_1.generateStaffPasswordResetLink; } });
Object.defineProperty(exports, "setStaffPassword", { enumerable: true, get: function () { return staff_management_1.setStaffPassword; } });
const market_location_management_1 = require("./admin/market_location_management");
Object.defineProperty(exports, "getAdminMarketLocations", { enumerable: true, get: function () { return market_location_management_1.getAdminMarketLocations; } });
Object.defineProperty(exports, "getAdminMarketLocationDetail", { enumerable: true, get: function () { return market_location_management_1.getAdminMarketLocationDetail; } });
Object.defineProperty(exports, "updateMarketLocationSettings", { enumerable: true, get: function () { return market_location_management_1.updateMarketLocationSettings; } });
Object.defineProperty(exports, "setCategoryAvailabilityOverride", { enumerable: true, get: function () { return market_location_management_1.setCategoryAvailabilityOverride; } });
Object.defineProperty(exports, "getMarketEligibility", { enumerable: true, get: function () { return market_location_management_1.getMarketEligibility; } });
Object.defineProperty(exports, "getIzmirPilotStatus", { enumerable: true, get: function () { return market_location_management_1.getIzmirPilotStatus; } });
Object.defineProperty(exports, "bulkOpenCityAllCategories", { enumerable: true, get: function () { return market_location_management_1.bulkOpenCityAllCategories; } });
const crm_workspace_1 = require("./admin/crm_workspace");
Object.defineProperty(exports, "getAgentCrmDashboard", { enumerable: true, get: function () { return crm_workspace_1.getAgentCrmDashboard; } });
Object.defineProperty(exports, "getAdminCustomer360", { enumerable: true, get: function () { return crm_workspace_1.getAdminCustomer360; } });
Object.defineProperty(exports, "getAdminProvider360", { enumerable: true, get: function () { return crm_workspace_1.getAdminProvider360; } });
Object.defineProperty(exports, "createCrmCase", { enumerable: true, get: function () { return crm_workspace_1.createCrmCase; } });
Object.defineProperty(exports, "updateCrmCase", { enumerable: true, get: function () { return crm_workspace_1.updateCrmCase; } });
Object.defineProperty(exports, "assignCrmCase", { enumerable: true, get: function () { return crm_workspace_1.assignCrmCase; } });
Object.defineProperty(exports, "addCrmCaseNote", { enumerable: true, get: function () { return crm_workspace_1.addCrmCaseNote; } });
Object.defineProperty(exports, "resolveCrmCase", { enumerable: true, get: function () { return crm_workspace_1.resolveCrmCase; } });
Object.defineProperty(exports, "reopenCrmCase", { enumerable: true, get: function () { return crm_workspace_1.reopenCrmCase; } });
Object.defineProperty(exports, "getCrmCaseDetail", { enumerable: true, get: function () { return crm_workspace_1.getCrmCaseDetail; } });
Object.defineProperty(exports, "logCaseManualContact", { enumerable: true, get: function () { return crm_workspace_1.logCaseManualContact; } });
Object.defineProperty(exports, "listCrmCases", { enumerable: true, get: function () { return crm_workspace_1.listCrmCases; } });
Object.defineProperty(exports, "createCrmTask", { enumerable: true, get: function () { return crm_workspace_1.createCrmTask; } });
Object.defineProperty(exports, "completeCrmTask", { enumerable: true, get: function () { return crm_workspace_1.completeCrmTask; } });
Object.defineProperty(exports, "listCrmTasks", { enumerable: true, get: function () { return crm_workspace_1.listCrmTasks; } });
Object.defineProperty(exports, "reassignSuspendedAgentWork", { enumerable: true, get: function () { return crm_workspace_1.reassignSuspendedAgentWork; } });
Object.defineProperty(exports, "getSupervisorCrmSnapshot", { enumerable: true, get: function () { return crm_workspace_1.getSupervisorCrmSnapshot; } });
Object.defineProperty(exports, "adminTriggerSatisfactionCall", { enumerable: true, get: function () { return crm_workspace_1.adminTriggerSatisfactionCall; } });
Object.defineProperty(exports, "adminTriggerCustomAiCall", { enumerable: true, get: function () { return crm_workspace_1.adminTriggerCustomAiCall; } });
Object.defineProperty(exports, "resolveCrmCaseAutomation", { enumerable: true, get: function () { return crm_workspace_1.resolveCrmCaseAutomation; } });
const scheduling_system_1 = require("./marketplace/scheduling_system");
Object.defineProperty(exports, "getProviderCalendar", { enumerable: true, get: function () { return scheduling_system_1.getProviderCalendar; } });
Object.defineProperty(exports, "updateProviderAvailability", { enumerable: true, get: function () { return scheduling_system_1.updateProviderAvailability; } });
Object.defineProperty(exports, "getJobSchedulingOptions", { enumerable: true, get: function () { return scheduling_system_1.getJobSchedulingOptions; } });
Object.defineProperty(exports, "assignScheduledProvider", { enumerable: true, get: function () { return scheduling_system_1.assignScheduledProvider; } });
Object.defineProperty(exports, "rescheduleJob", { enumerable: true, get: function () { return scheduling_system_1.rescheduleJob; } });
Object.defineProperty(exports, "getProviderCapacity", { enumerable: true, get: function () { return scheduling_system_1.getProviderCapacity; } });
Object.defineProperty(exports, "getBackupProviderCandidates", { enumerable: true, get: function () { return scheduling_system_1.getBackupProviderCandidates; } });
Object.defineProperty(exports, "activateBackupProvider", { enumerable: true, get: function () { return scheduling_system_1.activateBackupProvider; } });
Object.defineProperty(exports, "reportProviderNoShow", { enumerable: true, get: function () { return scheduling_system_1.reportProviderNoShow; } });
Object.defineProperty(exports, "disputeProviderNoShowReport", { enumerable: true, get: function () { return scheduling_system_1.disputeProviderNoShowReport; } });
Object.defineProperty(exports, "getAdminScheduleOverview", { enumerable: true, get: function () { return scheduling_system_1.getAdminScheduleOverview; } });
Object.defineProperty(exports, "resolveScheduleConflict", { enumerable: true, get: function () { return scheduling_system_1.resolveScheduleConflict; } });
Object.defineProperty(exports, "getCustomerAppointment", { enumerable: true, get: function () { return scheduling_system_1.getCustomerAppointment; } });
const provider_trust_system_1 = require("./marketplace/provider_trust_system");
Object.defineProperty(exports, "getProviderTrustProfile", { enumerable: true, get: function () { return provider_trust_system_1.getProviderTrustProfile; } });
Object.defineProperty(exports, "recalculateProviderTrust", { enumerable: true, get: function () { return provider_trust_system_1.recalculateProviderTrust; } });
Object.defineProperty(exports, "recordProviderTrustEvent", { enumerable: true, get: function () { return provider_trust_system_1.recordProviderTrustEvent; } });
Object.defineProperty(exports, "getAdminProviderQualityQueue", { enumerable: true, get: function () { return provider_trust_system_1.getAdminProviderQualityQueue; } });
Object.defineProperty(exports, "getAdminProviderQualityDetail", { enumerable: true, get: function () { return provider_trust_system_1.getAdminProviderQualityDetail; } });
Object.defineProperty(exports, "applyProviderQualityAction", { enumerable: true, get: function () { return provider_trust_system_1.applyProviderQualityAction; } });
Object.defineProperty(exports, "getCustomerProviderTrustBadges", { enumerable: true, get: function () { return provider_trust_system_1.getCustomerProviderTrustBadges; } });
const provider_academy_system_1 = require("./marketplace/provider_academy_system");
Object.defineProperty(exports, "listAcademyCourses", { enumerable: true, get: function () { return provider_academy_system_1.listAcademyCourses; } });
Object.defineProperty(exports, "getAcademyCourse", { enumerable: true, get: function () { return provider_academy_system_1.getAcademyCourse; } });
Object.defineProperty(exports, "enrollProviderInCourse", { enumerable: true, get: function () { return provider_academy_system_1.enrollProviderInCourse; } });
Object.defineProperty(exports, "submitAcademyAssessment", { enumerable: true, get: function () { return provider_academy_system_1.submitAcademyAssessment; } });
Object.defineProperty(exports, "getProviderAcademyStatus", { enumerable: true, get: function () { return provider_academy_system_1.getProviderAcademyStatus; } });
Object.defineProperty(exports, "issueProviderCertification", { enumerable: true, get: function () { return provider_academy_system_1.issueProviderCertification; } });
Object.defineProperty(exports, "revokeProviderCertification", { enumerable: true, get: function () { return provider_academy_system_1.revokeProviderCertification; } });
Object.defineProperty(exports, "getProviderCompetencyEligibility", { enumerable: true, get: function () { return provider_academy_system_1.getProviderCompetencyEligibility; } });
Object.defineProperty(exports, "createAcademyCourse", { enumerable: true, get: function () { return provider_academy_system_1.createAcademyCourse; } });
Object.defineProperty(exports, "updateAcademyCourse", { enumerable: true, get: function () { return provider_academy_system_1.updateAcademyCourse; } });
Object.defineProperty(exports, "listAcademyCoursesForAdmin", { enumerable: true, get: function () { return provider_academy_system_1.listAcademyCoursesForAdmin; } });
const dispute_system_1 = require("./marketplace/dispute_system");
Object.defineProperty(exports, "getJobWarrantyStatus", { enumerable: true, get: function () { return dispute_system_1.getJobWarrantyStatus; } });
Object.defineProperty(exports, "submitWarrantyClaim", { enumerable: true, get: function () { return dispute_system_1.submitWarrantyClaim; } });
Object.defineProperty(exports, "submitDamageReport", { enumerable: true, get: function () { return dispute_system_1.submitDamageReport; } });
Object.defineProperty(exports, "getDisputeCase", { enumerable: true, get: function () { return dispute_system_1.getDisputeCase; } });
Object.defineProperty(exports, "listDisputeCases", { enumerable: true, get: function () { return dispute_system_1.listDisputeCases; } });
Object.defineProperty(exports, "addDisputeEvidence", { enumerable: true, get: function () { return dispute_system_1.addDisputeEvidence; } });
Object.defineProperty(exports, "submitDisputeStatement", { enumerable: true, get: function () { return dispute_system_1.submitDisputeStatement; } });
Object.defineProperty(exports, "updateDisputeStatus", { enumerable: true, get: function () { return dispute_system_1.updateDisputeStatus; } });
Object.defineProperty(exports, "makeDisputeDecision", { enumerable: true, get: function () { return dispute_system_1.makeDisputeDecision; } });
Object.defineProperty(exports, "createCorrectionJob", { enumerable: true, get: function () { return dispute_system_1.createCorrectionJob; } });
Object.defineProperty(exports, "scheduleCorrectionJob", { enumerable: true, get: function () { return dispute_system_1.scheduleCorrectionJob; } });
Object.defineProperty(exports, "completeCorrectionJob", { enumerable: true, get: function () { return dispute_system_1.completeCorrectionJob; } });
Object.defineProperty(exports, "applyProviderReleaseHold", { enumerable: true, get: function () { return dispute_system_1.applyProviderReleaseHold; } });
Object.defineProperty(exports, "removeProviderReleaseHold", { enumerable: true, get: function () { return dispute_system_1.removeProviderReleaseHold; } });
Object.defineProperty(exports, "requestDisputeRefund", { enumerable: true, get: function () { return dispute_system_1.requestDisputeRefund; } });
Object.defineProperty(exports, "approveDisputeRefund", { enumerable: true, get: function () { return dispute_system_1.approveDisputeRefund; } });
Object.defineProperty(exports, "createCompensationRecord", { enumerable: true, get: function () { return dispute_system_1.createCompensationRecord; } });
Object.defineProperty(exports, "approveCompensation", { enumerable: true, get: function () { return dispute_system_1.approveCompensation; } });
Object.defineProperty(exports, "appealDisputeDecision", { enumerable: true, get: function () { return dispute_system_1.appealDisputeDecision; } });
Object.defineProperty(exports, "getCustomerDisputeProjection", { enumerable: true, get: function () { return dispute_system_1.getCustomerDisputeProjection; } });
Object.defineProperty(exports, "getProviderDisputeProjection", { enumerable: true, get: function () { return dispute_system_1.getProviderDisputeProjection; } });
Object.defineProperty(exports, "getAdminDisputeOverview", { enumerable: true, get: function () { return dispute_system_1.getAdminDisputeOverview; } });
const customer_support_case_1 = require("./support/customer_support_case");
Object.defineProperty(exports, "submitCustomerSupportCase", { enumerable: true, get: function () { return customer_support_case_1.submitCustomerSupportCase; } });
Object.defineProperty(exports, "listCustomerSupportCases", { enumerable: true, get: function () { return customer_support_case_1.listCustomerSupportCases; } });
Object.defineProperty(exports, "processPendingCustomerSupportCases", { enumerable: true, get: function () { return customer_support_case_1.processPendingCustomerSupportCases; } });
const customer_support_callback_1 = require("./support/customer_support_callback");
Object.defineProperty(exports, "customerSupportCallbackCron", { enumerable: true, get: function () { return customer_support_callback_1.customerSupportCallbackCron; } });
const voice_call_webhook_1 = require("./support/voice_call_webhook");
Object.defineProperty(exports, "backfillVoiceRecordingUrls", { enumerable: true, get: function () { return voice_call_webhook_1.backfillVoiceRecordingUrls; } });
Object.defineProperty(exports, "elevenlabsPostCallWebhook", { enumerable: true, get: function () { return voice_call_webhook_1.elevenlabsPostCallWebhook; } });
const voice_outbound_satisfaction_call_1 = require("./support/voice_outbound_satisfaction_call");
const marketing_narration_tts_1 = require("./support/marketing_narration_tts");
Object.defineProperty(exports, "elevenLabsListVoices", { enumerable: true, get: function () { return marketing_narration_tts_1.elevenLabsListVoices; } });
Object.defineProperty(exports, "elevenLabsSynthesizeNarration", { enumerable: true, get: function () { return marketing_narration_tts_1.elevenLabsSynthesizeNarration; } });
const provider_category_correction_1 = require("./admin/provider_category_correction");
Object.defineProperty(exports, "adminCorrectProviderCategories", { enumerable: true, get: function () { return provider_category_correction_1.adminCorrectProviderCategories; } });
const pricing_system_1 = require("./pricing/pricing_system");
Object.defineProperty(exports, "recordVerifiedPriceObservation", { enumerable: true, get: function () { return pricing_system_1.recordVerifiedPriceObservation; } });
Object.defineProperty(exports, "calculatePriceEstimate", { enumerable: true, get: function () { return pricing_system_1.calculatePriceEstimate; } });
Object.defineProperty(exports, "getCustomerPriceEstimate", { enumerable: true, get: function () { return pricing_system_1.getCustomerPriceEstimate; } });
Object.defineProperty(exports, "getProviderPriceGuidance", { enumerable: true, get: function () { return pricing_system_1.getProviderPriceGuidance; } });
Object.defineProperty(exports, "getAdminPriceSegments", { enumerable: true, get: function () { return pricing_system_1.getAdminPriceSegments; } });
Object.defineProperty(exports, "getAdminPriceSegmentDetail", { enumerable: true, get: function () { return pricing_system_1.getAdminPriceSegmentDetail; } });
Object.defineProperty(exports, "reviewPriceOutlier", { enumerable: true, get: function () { return pricing_system_1.reviewPriceOutlier; } });
Object.defineProperty(exports, "getFixedPriceCandidates", { enumerable: true, get: function () { return pricing_system_1.getFixedPriceCandidates; } });
Object.defineProperty(exports, "approveFixedPricePilot", { enumerable: true, get: function () { return pricing_system_1.approveFixedPricePilot; } });
Object.defineProperty(exports, "pauseFixedPricePackage", { enumerable: true, get: function () { return pricing_system_1.pauseFixedPricePackage; } });
Object.defineProperty(exports, "createCampaign", { enumerable: true, get: function () { return pricing_system_1.createCampaign; } });
Object.defineProperty(exports, "updateCampaign", { enumerable: true, get: function () { return pricing_system_1.updateCampaign; } });
Object.defineProperty(exports, "approveCampaign", { enumerable: true, get: function () { return pricing_system_1.approveCampaign; } });
Object.defineProperty(exports, "validateCampaignEligibility", { enumerable: true, get: function () { return pricing_system_1.validateCampaignEligibility; } });
Object.defineProperty(exports, "applyCampaignRedemption", { enumerable: true, get: function () { return pricing_system_1.applyCampaignRedemption; } });
Object.defineProperty(exports, "createReferralCode", { enumerable: true, get: function () { return pricing_system_1.createReferralCode; } });
Object.defineProperty(exports, "validateReferralCode", { enumerable: true, get: function () { return pricing_system_1.validateReferralCode; } });
Object.defineProperty(exports, "finalizeReferralReward", { enumerable: true, get: function () { return pricing_system_1.finalizeReferralReward; } });
Object.defineProperty(exports, "getAdminGrowthOverview", { enumerable: true, get: function () { return pricing_system_1.getAdminGrowthOverview; } });
const ai_system_1 = require("./ai/ai_system");
Object.defineProperty(exports, "createCustomerAiDraft", { enumerable: true, get: function () { return ai_system_1.createCustomerAiDraft; } });
Object.defineProperty(exports, "continueCustomerAiDraft", { enumerable: true, get: function () { return ai_system_1.continueCustomerAiDraft; } });
Object.defineProperty(exports, "confirmCustomerAiDraft", { enumerable: true, get: function () { return ai_system_1.confirmCustomerAiDraft; } });
Object.defineProperty(exports, "getProviderAiBrief", { enumerable: true, get: function () { return ai_system_1.getProviderAiBrief; } });
Object.defineProperty(exports, "createProviderMessageDraft", { enumerable: true, get: function () { return ai_system_1.createProviderMessageDraft; } });
Object.defineProperty(exports, "getAgentAiCaseSummary", { enumerable: true, get: function () { return ai_system_1.getAgentAiCaseSummary; } });
Object.defineProperty(exports, "getAgentAiNextAction", { enumerable: true, get: function () { return ai_system_1.getAgentAiNextAction; } });
Object.defineProperty(exports, "createAgentAiMessageDraft", { enumerable: true, get: function () { return ai_system_1.createAgentAiMessageDraft; } });
Object.defineProperty(exports, "moderatePlatformMessage", { enumerable: true, get: function () { return ai_system_1.moderatePlatformMessage; } });
Object.defineProperty(exports, "reviewModerationEvent", { enumerable: true, get: function () { return ai_system_1.reviewModerationEvent; } });
Object.defineProperty(exports, "submitAiFeedback", { enumerable: true, get: function () { return ai_system_1.submitAiFeedback; } });
Object.defineProperty(exports, "getAiRunDetail", { enumerable: true, get: function () { return ai_system_1.getAiRunDetail; } });
Object.defineProperty(exports, "getPilotReadinessOverview", { enumerable: true, get: function () { return ai_system_1.getPilotReadinessOverview; } });
Object.defineProperty(exports, "evaluatePilotReadiness", { enumerable: true, get: function () { return ai_system_1.evaluatePilotReadiness; } });
Object.defineProperty(exports, "approvePilotLaunch", { enumerable: true, get: function () { return ai_system_1.approvePilotLaunch; } });
Object.defineProperty(exports, "getPilotMonitoringOverview", { enumerable: true, get: function () { return ai_system_1.getPilotMonitoringOverview; } });
const cleanza_rehber_chat_1 = require("./ai/cleanza_rehber_chat");
Object.defineProperty(exports, "sendCleanzaRehberMessage", { enumerable: true, get: function () { return cleanza_rehber_chat_1.sendCleanzaRehberMessage; } });
const provider_rehber_chat_1 = require("./ai/provider_rehber_chat");
Object.defineProperty(exports, "sendProviderRehberMessage", { enumerable: true, get: function () { return provider_rehber_chat_1.sendProviderRehberMessage; } });
const crm_rehber_chat_1 = require("./ai/crm_rehber_chat");
Object.defineProperty(exports, "sendCrmRehberMessage", { enumerable: true, get: function () { return crm_rehber_chat_1.sendCrmRehberMessage; } });
const account_deletion_1 = require("./account/account_deletion");
Object.defineProperty(exports, "requestAccountDeletion", { enumerable: true, get: function () { return account_deletion_1.requestAccountDeletion; } });
admin.initializeApp();
const db = admin.firestore();
const messaging = admin.messaging();
const WINDOWS = [30, 90, 180, 365];
const MIN_SAMPLE = 10;
const percentile = (arr, p) => {
    if (!arr.length)
        return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const idx = (p / 100) * (sorted.length - 1);
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    if (lo === hi)
        return sorted[lo];
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
};
const median = (arr) => percentile(arr, 50);
async function computeForWindow(windowDays) {
    const cutoff = admin.firestore.Timestamp.fromDate(new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000));
    const snap = await db
        .collection('jobs')
        .where('status', '==', 'completed')
        .where('createdAt', '>=', cutoff)
        .get();
    const buckets = new Map();
    snap.docs.forEach((d) => {
        const data = d.data();
        const cat = data.category;
        if (!cat)
            return;
        const city = data.city || 'all';
        const price = Number(data.price);
        if (!price || price <= 0)
            return;
        const key = `${cat}__${city}`;
        const bucket = buckets.get(key) || { category: cat, city, prices: [] };
        bucket.prices.push(price);
        buckets.set(key, bucket);
    });
    const writes = [];
    for (const [, bucket] of buckets) {
        const { category, city, prices } = bucket;
        if (prices.length < MIN_SAMPLE)
            continue;
        const p25 = percentile(prices, 25);
        const p75 = percentile(prices, 75);
        const trimmed = prices.filter((v) => v >= p25 && v <= p75);
        const arr = trimmed.length >= MIN_SAMPLE ? trimmed : prices;
        const stat = {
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
exports.pricingStatsCron = (0, scheduler_1.onSchedule)({ schedule: '0 2 * * *', timeZone: 'Europe/Istanbul' }, async () => {
    for (const w of WINDOWS) {
        await computeForWindow(w);
    }
});
exports.pricingStatsManual = (0, https_1.onRequest)(async (req, res) => {
    const windowParam = req.query.windowDays ? Number(req.query.windowDays) : undefined;
    const windows = windowParam ? [windowParam] : WINDOWS;
    for (const w of windows) {
        await computeForWindow(w);
    }
    res.json({ ok: true, windows });
});
exports.syncAdminClaims = (0, https_1.onRequest)(async (req, res) => {
    const secret = process.env.ADMIN_SYNC_SECRET;
    if (secret && req.headers['x-admin-sync-secret'] !== secret) {
        res.status(403).json({ error: 'forbidden' });
        return;
    }
    const snap = await db.collection('admin_whitelist').get();
    const results = [];
    for (const docSnap of snap.docs) {
        const data = docSnap.data();
        const email = (data.email || '').toLowerCase();
        const roles = data.roles || [];
        if (!email || !roles.length)
            continue;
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
async function getUserFcmToken(userId) {
    const userDoc = await db.collection('users').doc(userId).get();
    if (!userDoc.exists)
        return null;
    return userDoc.data()?.fcmToken || null;
}
async function sendPushNotification(token, title, body, data) {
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
    }
    catch (error) {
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
exports.onJobCreated = (0, firestore_1.onDocumentCreated)({ document: 'jobs/{jobId}', secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (event) => {
    const job = event.data?.data();
    if (!job)
        return;
    const customerId = job.customerId ?? job.userId;
    // Customer "iş oluşturuldu" in-app notification suppressed — see notification_policy.
    const category = job.category;
    const city = job.city;
    // Ürün + montaj siparişi satıcıya doğrudan atanır; elektrikçilere "yeni
    // iş" bildirimi gitmez. Satıcıya bildirim ödeme alınınca (product_orders.ts).
    if (job.jobKind === 'product_install')
        return;
    if (job.cleanzaManaged === true) {
        await (0, staff_alert_1.notifyStaffOfEvent)('Cleanza Halletsin Talebi', `${city || ''} ${category || ''}: ustaları arayıp fiyat sunmanız bekleniyor.`.trim(), { type: 'new_job', jobId: event.params.jobId }).catch((error) => console.error('notifyStaffOfEvent(cleanza_managed) failed', error));
        return;
    }
    if (job.fixedPriceOrder) {
        await (0, fixed_price_orders_1.announceFixedPriceOrder)(event.params.jobId);
        return;
    }
    // Test data never reaches a real person.
    if (job.isTestData === true)
        return;
    let told = 0;
    if ((0, new_job_alert_1.announcesToProviders)(job)) {
        const providers = (0, new_job_alert_1.providersToAlert)(job, await (0, resolve_service_availability_1.loadApprovedProviders)(), await (0, phone_identity_registry_1.separateBuyerOwnerUid)(String(job.customerId ?? '')));
        const results = await Promise.all(providers
            .filter((provider) => typeof provider.fcmToken === 'string' && provider.fcmToken)
            .map((provider) => sendPushNotification(provider.fcmToken, 'Yeni İş İlanı', 'Size uygun yeni iş var. Detayları inceleyin.', { type: 'new_job', jobId: event.params.jobId })));
        told = results.filter(Boolean).length;
        console.log('NEW_JOB_ALERT', { jobId: event.params.jobId, matched: providers.length, told });
    }
    await (0, staff_alert_1.notifyStaffOfEvent)('Yeni İş Talebi', `${category || 'Yeni'} kategorisinde bir talep açıldı.${(0, new_job_alert_1.announcesToProviders)(job) && told === 0 ? ' Hiçbir ustaya bildirim gitmedi, usta bulun.' : ''}`, { type: 'new_job', jobId: event.params.jobId }).catch((error) => console.error('notifyStaffOfEvent(new_job) failed', error));
});
exports.onOfferCreated = (0, firestore_1.onDocumentCreated)({ document: 'offers/{offerId}', secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (event) => {
    const offer = event.data?.data();
    if (!offer)
        return;
    await (0, offer_admin_financials_1.createOfferAdminFinancials)(event.params.offerId, offer).catch((error) => console.error('createOfferAdminFinancials failed', error));
    const jobId = offer.jobId;
    let customerId = offer.customerId;
    let jobData = null;
    if (jobId) {
        const jobDoc = await db.collection('jobs').doc(jobId).get();
        if (jobDoc.exists) {
            jobData = (jobDoc.data() ?? {});
            if (!customerId) {
                customerId =
                    jobData.customerId ??
                        jobData.userId;
            }
        }
    }
    // Phase 09: reject offers from providers missing regulated credentials.
    try {
        const { assertPestProviderEligible, assertPeriodicSpecialistEligible, isPestJob, isPeriodicJob, isAuthorizedInspection } = await Promise.resolve().then(() => __importStar(require('./marketplace/regulated_credentials')));
        const providerId = String(offer.providerId ?? '').trim();
        if (providerId && jobData) {
            if (isPestJob(jobData)) {
                await assertPestProviderEligible({ providerId, job: jobData });
            }
            if (isPeriodicJob(jobData) && isAuthorizedInspection(jobData)) {
                await assertPeriodicSpecialistEligible({ providerId, job: jobData });
            }
        }
    }
    catch (credErr) {
        const message = credErr instanceof Error ? credErr.message : 'Yetki belgesi doğrulanamadı';
        console.error('REGULATED_OFFER_CREDENTIAL_DENIED', {
            offerId: event.params.offerId,
            message,
        });
        await db
            .collection('offers')
            .doc(event.params.offerId)
            .set({
            status: 'rejected',
            rejectionReason: 'regulated_credential_denied',
            rejectionMessageTr: message,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true })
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
    if (offer.offerType === cleanza_quote_requests_1.CLEANZA_QUOTE_OFFER)
        return;
    await (0, notification_triggers_helpers_1.notifyOfferReceived)({
        customerId,
        jobId,
        offerId: event.params.offerId,
        offer,
        job: jobData,
    }).catch((error) => console.error('notifyOfferReceived failed', error));
    const token = await getUserFcmToken(customerId);
    if (!token)
        return;
    // offer.price is the usta's own amount; the customer must see what they pay.
    const copy = (0, offer_received_copy_1.offerReceivedCopy)({ jobId, offer, job: jobData });
    await sendPushNotification(token, copy.title, copy.body, { type: 'new_offer', offerId: event.params.offerId, jobId: offer.jobId });
});
exports.onJobStatusUpdated = (0, firestore_1.onDocumentUpdated)({ document: 'jobs/{jobId}', secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS, voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY] }, async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after)
        return;
    const jobId = event.params.jobId;
    if (before.status !== after.status) {
        const newStatus = after.status;
        const customerId = after.customerId;
        const providerId = after.acceptedProviderId ?? after.providerId;
        const normalizedStatus = String(newStatus ?? '').trim().toLowerCase();
        if (customerId &&
            customer_open_jobs_policy_1.CUSTOMER_JOB_TERMINAL_STATUSES.has(normalizedStatus) &&
            !customer_open_jobs_policy_1.CUSTOMER_JOB_TERMINAL_STATUSES.has(String(before.status ?? '').trim().toLowerCase())) {
            await (0, customer_active_flow_1.releaseCustomerActiveFlow)(String(customerId), {
                onlyIfJobId: jobId,
            }).catch((error) => console.error('CUSTOMER_ACTIVE_JOB_CLEAR_FAILED', { jobId, error }));
        }
        // Picked, cancelled or given to an usta another way: no more prices for this job.
        if (after.cleanzaManaged === true && !(0, internal_team_dispatch_1.isDispatchableJob)(after)) {
            await (0, cleanza_quote_requests_1.closeCleanzaQuotes)(jobId, after).catch((error) => console.error('CLEANZA_QUOTES_CLOSE_FAILED', { jobId, error }));
        }
        if (after.fixedPriceOrder) {
            await (0, fixed_price_orders_1.settleFixedPriceOrder)(jobId, after).catch((error) => console.error('FIXED_PRICE_ORDER_SETTLE_FAILED', { jobId, error }));
        }
        // Whoever ended the job (customer, staff, a clean-up run), its usta is free again.
        if (providerId && (0, job_cancelled_statuses_1.isCancelledJobStatus)(newStatus) && !(0, job_cancelled_statuses_1.isCancelledJobStatus)(before.status)) {
            await (0, provider_job_lock_1.releaseProviderFromJob)(String(providerId), jobId).catch((error) => console.error('PROVIDER_JOB_LOCK_RELEASE_FAILED', { jobId, error }));
        }
        if (providerId && [normalizedStatus, String(before.status ?? '').trim().toLowerCase()].includes('completed')) {
            await (0, usta_tier_1.refreshUstaTierQuietly)(providerId);
        }
        if (normalizedStatus === 'completed' && String(before.status ?? '').trim().toLowerCase() !== 'completed') {
            await (0, crm_workspace_1.createCustomerSatisfactionCase)(jobId, after).catch((error) => console.error('createCustomerSatisfactionCase failed', { jobId, error }));
        }
        // Provider clicked "İşi Bitirdim": arm the OTP gate server-side so the
        // test code and audit timestamps are authoritative (not client-forgeable).
        if (newStatus === 'otp_pending' && before.status !== 'otp_pending') {
            const jobRef = event.data.after.ref;
            // Re-read in a transaction: this event can arrive after the usta has
            // already typed the code, and re-arming a closed job would undo the
            // confirmation that releases the usta's money.
            await db
                .runTransaction(async (tx) => {
                const current = (await tx.get(jobRef)).data() ?? {};
                if (current.status !== 'otp_pending')
                    return;
                const existingWorkflow = current.workflow ?? {};
                const isMock = current.isMockPayment === true ||
                    String(current.paymentStatus ?? '') === 'mock_paid' ||
                    String(current.paymentProvider ?? '') === 'mock';
                const serverTs = admin.firestore.FieldValue.serverTimestamp();
                tx.set(jobRef, {
                    workflow: {
                        ...existingWorkflow,
                        otpRequired: true,
                        otpConfirmed: false,
                        otpPendingAt: existingWorkflow.otpPendingAt ?? serverTs,
                        providerCompletedAt: existingWorkflow.providerCompletedAt ?? serverTs,
                        ...(isMock ? { testOtp: existingWorkflow.testOtp ?? '123456' } : {}),
                    },
                    updatedAt: serverTs,
                }, { merge: true });
            })
                .catch((error) => console.error('OTP_STATE_ARM_FAILED', { jobId, error }));
        }
        // Generic jobStatusChanged spam suppressed — dedicated events handle key transitions.
        if (providerId &&
            (after.offerStatus === 'offerAccepted' || newStatus === 'offerAccepted') &&
            before.offerStatus !== after.offerStatus) {
            await (0, notification_triggers_helpers_1.notifyOfferAccepted)({
                providerId,
                jobId,
                offerId: after.acceptedOfferId,
            }).catch((error) => console.error('notifyOfferAccepted failed', error));
        }
        await (0, job_status_notice_1.notifyJobStatusStep)({ jobId, before, after }).catch((error) => console.error('notifyJobStatusStep failed', { jobId, error }));
    }
});
exports.onMessageCreated = (0, firestore_1.onDocumentCreated)({ document: 'messages/{messageId}', secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (event) => {
    const message = event.data?.data();
    if (!message)
        return;
    const recipientId = message.receiverId || message.recipientId;
    if (!recipientId)
        return;
    await (0, notification_triggers_helpers_1.notifyMessageReceived)({
        receiverId: recipientId,
        chatId: message.chatId,
    }).catch((error) => console.error('notifyMessageReceived failed', error));
    const token = await getUserFcmToken(recipientId);
    if (!token)
        return;
    await sendPushNotification(token, 'Yeni Mesaj 💬', message.text?.substring(0, 100) || 'Yeni bir mesajınız var', { type: 'new_message', chatId: message.chatId, messageId: event.params.messageId });
});
exports.onUserCreated = (0, firestore_1.onDocumentCreated)({ document: 'users/{userId}', secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (event) => {
    const user = event.data?.data();
    if (!user)
        return;
    const userType = user.userType;
    const displayName = user.displayName || user.fullName || '';
    const typeLabel = userType === 'provider' ? 'usta' : userType === 'customer' ? 'müşteri' : 'üye';
    await (0, staff_alert_1.notifyStaffOfEvent)('Yeni Üye Kaydı', `Yeni bir ${typeLabel} kaydoldu${displayName ? ': ' + displayName : ''}.`, { type: 'new_signup', userId: event.params.userId, userType: userType ?? '' }).catch((error) => console.error('notifyStaffOfEvent(new_signup) failed', error));
    if (userType === 'customer') {
        await (0, push_provider_1.sendPushToUser)(event.params.userId, "Cleanza'ya Hoş Geldiniz! 👋", 'Aradığınız hizmeti bulmak artık çok kolay — hemen bir talep oluşturarak başlayabilirsiniz.', { type: 'welcome' }).catch((error) => console.error('sendPushToUser(welcome) failed', error));
    }
});
exports.onUserProviderStatusUpdated = (0, firestore_1.onDocumentUpdated)({ document: 'users/{userId}', secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after)
        return;
    await (0, provider_submission_alert_1.notifyStaffOfProviderDocuments)(event.params.userId, before, after);
    if (before.providerStatus === after.providerStatus)
        return;
    await (0, notification_triggers_helpers_1.notifyProviderApplicationStatus)({
        providerId: event.params.userId,
    }).catch((error) => console.error('notifyProviderApplicationStatus failed', error));
    if (after.providerStatus === 'pending_review' && before.providerStatus !== 'pending_review') {
        await (0, crm_workspace_1.createProviderApplicationCase)(event.params.userId, after).catch((error) => console.error('createProviderApplicationCase failed', error));
    }
});
exports.onOrganizationCreated = (0, firestore_1.onDocumentCreated)({ document: 'organizations/{organizationId}' }, async (event) => {
    const org = event.data?.data();
    if (!org)
        return;
    await (0, crm_workspace_1.createCorporateOnboardingCase)(event.params.organizationId, org).catch((error) => console.error('createCorporateOnboardingCase failed', error));
});
exports.onPaymentStatusUpdated = (0, firestore_1.onDocumentUpdated)({ document: 'payments/{paymentId}', secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after)
        return;
    if (before.status === after.status)
        return;
    const customerId = after.customerId ?? after.userId;
    const jobId = after.jobId;
    if (!customerId || !jobId)
        return;
    await (0, notification_triggers_helpers_1.notifyPaymentStatus)({
        customerId,
        jobId,
        paymentId: event.params.paymentId,
    }).catch((error) => console.error('notifyPaymentStatus failed', error));
});
