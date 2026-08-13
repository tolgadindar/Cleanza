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
import { approveIyzicoProviderRelease } from './payments/iyzico_release';
import { verifyIyzicoPaymentForJob } from './payments/payment_verification';
import { reverseIyzicoPayment } from './payments/iyzico_reversal';
import {
  getProviderFinanceProfile,
  listProviderFinanceReviews,
  saveProviderFinanceProfile,
  reviewProviderFinanceProfile,
  createProviderWithdrawalRequest,
  reviewStrictSandboxCompany,
  repairStrictSandboxFinanceIsolation,
} from './payments/provider_finance_profile';
import {createExpenseVoucher, advanceExpenseVoucher, getExpenseVoucherPrintDocument, listMyExpenseVouchers} from './payments/expense_voucher';
import {
  notifyJobCreated,
  notifyJobStatusChanged,
  notifyMessageReceived,
  notifyOfferAccepted,
  notifyOfferReceived,
  notifyPaymentStatus,
  notifyProviderApplicationStatus,
} from './notifications/notification_triggers_helpers';
import {
  createInAppNotification,
  dispatchNotification,
  cancelNotificationReminders,
  sendTestEmailNotification,
} from './notifications/dispatch_notification_callable';
import { processNotificationReminders } from './notifications/reminder_worker';
import { repairAllUserNotificationSettings } from './notifications/repair_notification_settings_callable';
import { NOTIFICATION_CHANNEL_SECRETS } from './notifications/notification_secrets';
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
} from './test_accounts/super_test_account';
import { createCustomerJobRequest } from './marketplace/create_customer_job_request';
import {
  cancelCustomerJob,
  reconcileCustomerActiveFlow,
} from './marketplace/customer_job_cancellation';
import { releaseCustomerActiveFlow } from './marketplace/customer_active_flow';
import { CUSTOMER_JOB_TERMINAL_STATUSES } from './marketplace/customer_open_jobs_policy';
import { submitProviderOffer } from './marketplace/submit_provider_offer';
import { updateProviderOffer } from './marketplace/update_provider_offer';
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
} from './marketplace/phase10_closure';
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
  setProviderCapabilityStatus,
  listProviderCapabilityRequests,
  setRegulatedWorkGateMode,
} from './admin/provider_capability_admin';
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
  getAdminProviderMap,
  getAdminEmergencyCandidates,
  correctAdminCustomerIdentity,
  sendAdminEmergencyInvitation,
  getAdminOperationalLocation,
} from './admin/admin_operations';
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
} from './admin/staff_management';
import {
  getAdminMarketLocations,
  getAdminMarketLocationDetail,
  updateMarketLocationSettings,
  setCategoryAvailabilityOverride,
  getMarketEligibility,
  getIzmirPilotStatus,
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
  listCrmCases,
  createCrmTask,
  completeCrmTask,
  listCrmTasks,
  reassignSuspendedAgentWork,
  getSupervisorCrmSnapshot,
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
} from './support/customer_support_case';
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

export {
  getAdminControlCenterSnapshot,
  executeAdminControlAction,
  adminGlobalSearch,
  listAdminApprovedProviders,
  listAdminCustomers,
  getAdminProviderMap,
  getAdminEmergencyCandidates,
  correctAdminCustomerIdentity,
  sendAdminEmergencyInvitation,
  getAdminOperationalLocation,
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
  getAdminMarketLocations,
  getAdminMarketLocationDetail,
  updateMarketLocationSettings,
  setCategoryAvailabilityOverride,
  getMarketEligibility,
  getIzmirPilotStatus,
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
  listCrmCases,
  createCrmTask,
  completeCrmTask,
  listCrmTasks,
  reassignSuspendedAgentWork,
  getSupervisorCrmSnapshot,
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
  retrieveIyzicoPaymentStatus,
  ensureIyzicoSubMerchant,
  approveIyzicoProviderRelease,
  verifyIyzicoPaymentForJob,
  reverseIyzicoPayment,
  getProviderFinanceProfile,
  listProviderFinanceReviews,
  saveProviderFinanceProfile,
  reviewProviderFinanceProfile,
  createProviderWithdrawalRequest,
  reviewStrictSandboxCompany,
  repairStrictSandboxFinanceIsolation,
  createExpenseVoucher,
  advanceExpenseVoucher,
  getExpenseVoucherPrintDocument,
  listMyExpenseVouchers,
  createInAppNotification,
  dispatchNotification,
  cancelNotificationReminders,
  processNotificationReminders,
  repairAllUserNotificationSettings,
  sendTestEmailNotification,
  seedSimpleTestAccounts,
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
  createCustomerJobRequest,
  cancelCustomerJob,
  reconcileCustomerActiveFlow,
  submitProviderOffer,
  updateProviderOffer,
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
  submitJobReview,
  submitPestApplicationReport,
  submitMaintenanceVisitReport,
  submitReportCorrection,
  acknowledgeRegulatedReport,
};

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
          aps: { sound: 'default', badge: 1 },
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

export const sendNotificationToUser = onCall(async (request) => {
  const { userId, title, body, data } = request.data;

  if (!userId || !title || !body) {
    throw new Error('Missing required fields: userId, title, body');
  }

  const token = await getUserFcmToken(userId);
  if (!token) {
    return { success: false, error: 'User has no FCM token' };
  }

  const success = await sendPushNotification(token, title, body, data);

  await db.collection('notification_logs').add({
    userId,
    title,
    body,
    data,
    success,
    createdAt: admin.firestore.Timestamp.now(),
  });

  return { success };
});

export const sendNotificationToSegment = onCall(async (request) => {
  const { title, body, segment, deeplink } = request.data;

  if (!title || !body) {
    throw new Error('Missing required fields: title, body');
  }

  let query: FirebaseFirestore.Query = db.collection('users').where('status', '==', 'active');
  const role = segment?.role || 'all';
  if (role !== 'all') {
    query = query.where('userType', '==', role);
  }
  if (segment?.city) {
    query = query.where('city', '==', segment.city);
  }

  const snap = await query.limit(500).get();

  if (snap.empty) {
    return { success: true, count: 0, message: 'No users found in segment' };
  }

  const tokens: string[] = [];
  snap.docs.forEach(doc => {
    const d = doc.data();
    if (d.fcmToken) tokens.push(d.fcmToken);
  });

  if (tokens.length === 0) {
    return { success: true, count: 0, message: 'Users found but no tokens available' };
  }

  const promises = tokens.map(token =>
    sendPushNotification(token, title, body, { type: 'marketing', deeplink: deeplink || '' })
  );

  const results = await Promise.all(promises);
  const successCount = results.filter(r => r === true).length;

  await db.collection('admin_action_logs').add({
    action: 'send_notification_segment',
    segment,
    title,
    successCount,
    totalTarget: tokens.length,
    createdAt: admin.firestore.Timestamp.now(),
    actor: request.auth?.uid || 'admin_api'
  });

  return { success: true, count: successCount, total: tokens.length };
});


export const onJobCreated = onDocumentCreated(
  { document: 'jobs/{jobId}', secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async (event) => {
  const job = event.data?.data();
  if (!job) return;

  const customerId = (job.customerId as string | undefined) ?? (job.userId as string | undefined);
  // Customer "iş oluşturuldu" in-app notification suppressed — see notification_policy.

  const category = job.category;
  const city = job.city;

  let query: FirebaseFirestore.Query = db
    .collection('users')
    .where('userType', '==', 'provider')
    .where('status', '==', 'active');

  if (category) {
    query = query.where('categories', 'array-contains', category);
  }

  const providers = await query.limit(50).get();

  const notifications: Promise<any>[] = [];

  for (const provDoc of providers.docs) {
    const provider = provDoc.data();
    const token = provider.fcmToken;
    if (!token) continue;

    if (provider.city && city && provider.city !== city) continue;

    notifications.push(
      sendPushNotification(
        token,
        'Yeni İş İlanı',
        'Size uygun yeni iş var. Detayları inceleyin.',
        { type: 'new_job', jobId: event.params.jobId }
      )
    );
  }

  await Promise.all(notifications);
  console.log(`Sent ${notifications.length} notifications for new job ${event.params.jobId}`);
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

  await notifyOfferReceived({
    customerId,
    jobId,
    offerId: event.params.offerId,
  }).catch((error) => console.error('notifyOfferReceived failed', error));

  const token = await getUserFcmToken(customerId);
  if (!token) return;

  await sendPushNotification(
    token,
    'Yeni Teklif Aldınız! 💰',
    `${offer.providerName || 'Bir usta'} iş ilanınıza ₺${offer.price} teklif verdi.`,
    { type: 'new_offer', offerId: event.params.offerId, jobId: offer.jobId }
  );
});

export const onJobStatusUpdated = onDocumentUpdated(
  { document: 'jobs/{jobId}', secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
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

    // Provider clicked "İşi Bitirdim": arm the OTP gate server-side so the
    // test code and audit timestamps are authoritative (not client-forgeable).
    if (newStatus === 'otp_pending' && before.status !== 'otp_pending') {
      const isMock =
        after.isMockPayment === true ||
        String(after.paymentStatus ?? '') === 'mock_paid' ||
        String(after.paymentProvider ?? '') === 'mock';
      const existingWorkflow =
        (after.workflow as Record<string, unknown> | undefined) ?? {};
      const serverTs = admin.firestore.FieldValue.serverTimestamp();
      const workflowPayload: Record<string, unknown> = {
        ...existingWorkflow,
        otpRequired: true,
        otpConfirmed: false,
        otpPendingAt: existingWorkflow.otpPendingAt ?? serverTs,
        providerCompletedAt: existingWorkflow.providerCompletedAt ?? serverTs,
      };
      if (isMock) {
        workflowPayload.testOtp = existingWorkflow.testOtp ?? '123456';
      }
      await event.data?.after.ref
        .set(
          {
            workflow: workflowPayload,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true },
        )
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

  if (customerId && ['inProgress', 'completed'].includes(newStatus)) {
    const token = await getUserFcmToken(customerId);
    if (token) {
      const messages: Record<string, { title: string; body: string }> = {
        inProgress: { title: 'İş Başladı! 🚀', body: 'Ustanız işe başladı.' },
        completed: { title: 'İş Tamamlandı! ✅', body: 'İşiniz başarıyla tamamlandı.' },
      };
      const msg = messages[newStatus];
      if (msg) {
        await sendPushNotification(token, msg.title, msg.body, {
          type: 'job_status',
          jobId: event.params.jobId,
          status: newStatus,
        });
      }
    }
  }

    if (providerId && ['accepted', 'cancelled'].includes(newStatus)) {
      const token = await getUserFcmToken(providerId);
      if (token) {
        const messages: Record<string, { title: string; body: string }> = {
          accepted: { title: 'Teklifiniz Kabul Edildi! 🎉', body: 'Müşteri teklifinizi kabul etti.' },
          cancelled: { title: 'İş İptal Edildi ❌', body: 'Müşteri işi iptal etti.' },
        };
        const msg = messages[newStatus];
        if (msg) {
          await sendPushNotification(token, msg.title, msg.body, {
            type: 'job_status',
            jobId: event.params.jobId,
            status: newStatus,
          });
        }
      }
    }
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

export const onUserProviderStatusUpdated = onDocumentUpdated(
  { document: 'users/{userId}', secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!before || !after) return;

  if (before.providerStatus === after.providerStatus) return;

  await notifyProviderApplicationStatus({
    providerId: event.params.userId,
  }).catch((error) => console.error('notifyProviderApplicationStatus failed', error));
});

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
