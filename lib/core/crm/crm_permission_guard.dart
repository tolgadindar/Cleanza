import '../../models/staff_model.dart';
import 'staff_permission_catalog.dart';

/// CRM section/action gating — server permissions are authoritative.
class CrmPermissionGuard {
  CrmPermissionGuard._();

  static bool _has(StaffModel staff, String scope) =>
      staff.hasPermission(scope);

  static bool canViewJobs(StaffModel staff) =>
      staff.canAccessCrm && (_has(staff, 'jobs.read') || staff.isAdminRole);

  static bool canManageJobs(StaffModel staff) =>
      _has(staff, 'jobs.assign') ||
      _has(staff, 'jobs.correct') ||
      staff.isAdminRole;

  static bool canEditJobDetails(StaffModel staff) =>
      _has(staff, 'jobs.correct') || staff.isAdminRole;

  /// Force-closing a job without OTP is a high-risk override — restricted to
  /// the dedicated jobs.force_closure scope, not the broader canManageJobs.
  static bool canForceCloseJobs(StaffModel staff) =>
      _has(staff, 'jobs.force_closure') || staff.isAdminRole;

  static bool canViewCustomers(StaffModel staff) =>
      _has(staff, 'customers.read') || staff.isAdminRole;

  /// "Tüm Kullanıcılar" directory — anyone who can already see either
  /// customer or provider contact details can see the combined list.
  static bool canViewAllUsers(StaffModel staff) =>
      canViewCustomers(staff) ||
      _has(staff, 'providers.read') ||
      staff.canApproveProviders ||
      staff.isAdminRole;

  static bool canViewPayments(StaffModel staff) =>
      _has(staff, 'payments.read_masked') || staff.isAdminRole;

  static bool canCloseJobs(StaffModel staff) =>
      _has(staff, 'jobs.correct') || staff.isAdminRole;

  static bool canAssignTasks(StaffModel staff) =>
      _has(staff, 'tasks.assign') ||
      _has(staff, 'jobs.assign') ||
      staff.isAdminRole;

  static bool canViewTasks(StaffModel staff) =>
      _has(staff, 'tasks.read') || canAssignTasks(staff);

  static bool canManageCases(StaffModel staff) =>
      _has(staff, 'cases.create') ||
      _has(staff, 'cases.update') ||
      _has(staff, 'cases.assign') ||
      staff.isAdminRole;

  static bool canReadCases(StaffModel staff) =>
      _has(staff, 'cases.read') || canManageCases(staff);

  static bool canSupervise(StaffModel staff) =>
      _has(staff, 'supervisor.read') ||
      _has(staff, 'supervisor.manage') ||
      staff.isAdminRole;

  static bool canManageStaff(StaffModel staff) =>
      _has(staff, 'staff.read') || staff.isProtectedSuperAdmin;

  static bool canManageLocations(StaffModel staff) =>
      _has(staff, 'market_locations.manage') || staff.isAdminRole;

  static bool canViewAuditLogs(StaffModel staff) =>
      _has(staff, 'audit.read') || staff.isAdminRole;

  static bool canViewAccounting(StaffModel staff) =>
      _has(staff, 'accounting.review') || staff.isAdminRole;

  static bool canManagePayouts(StaffModel staff) =>
      _has(staff, 'vouchers.manage') || staff.isAdminRole;

  /// "Usta Ödeme/Vergi Profilleri": the menu entry asks for vouchers.manage,
  /// the list itself for accounting.review.
  static bool canReviewProviderFinance(StaffModel staff) =>
      staff.canAccessCrm && canManagePayouts(staff) && canViewAccounting(staff);

  static bool canViewProviderMap(StaffModel staff) =>
      _has(staff, 'provider_map.read') || staff.isAdminRole;

  static bool canEmergencyInvite(StaffModel staff) =>
      _has(staff, 'emergency.invite') || staff.isAdminRole;

  static bool canEmergencyRead(StaffModel staff) =>
      _has(staff, 'emergency.read') || canEmergencyInvite(staff);

  static bool canQualityControl(StaffModel staff) =>
      _has(staff, 'quality.manage') ||
      canProviderQualityRead(staff) ||
      staff.isAdminRole;

  static bool canProviderQualityRead(StaffModel staff) =>
      _has(staff, 'provider_quality.read') ||
      _has(staff, 'quality.manage') ||
      staff.isAdminRole;

  static bool canProviderQualityRestrict(StaffModel staff) =>
      _has(staff, 'provider_quality.restrict') ||
      _has(staff, 'quality.manage') ||
      staff.isAdminRole;

  static bool canProviderQualityPromote(StaffModel staff) =>
      _has(staff, 'provider_quality.promote') || staff.isAdminRole;

  static bool canAcademyManage(StaffModel staff) =>
      _has(staff, 'academy.manage') || staff.isAdminRole;

  static bool canAcademyContentManage(StaffModel staff) =>
      _has(staff, 'academy.content.manage') ||
      _has(staff, 'academy.manage') ||
      staff.isAdminRole;

  static bool canAcademyCertificationsManage(StaffModel staff) =>
      _has(staff, 'academy.certifications.manage') ||
      _has(staff, 'academy.manage') ||
      staff.isAdminRole;

  /// Usta belge sistemi (operatör onayı 2026-08-03) — regulated-category
  /// providerCapabilities onay/red yetkisi. Backend'de aynı 'providers.approve'
  /// izniyle korunur (setProviderCapabilityStatus / listProviderCapabilityRequests).
  static bool canReviewProviderCapabilities(StaffModel staff) =>
      _has(staff, 'providers.approve') || staff.isAdminRole;

  /// CRM "Ürünler" takibi (salt okuma; onay/red ayrıca
  /// [canReviewProviderCapabilities] ister). Usta okuyabilen görür.
  static bool canViewProducts(StaffModel staff) =>
      _has(staff, 'providers.read') ||
      staff.canApproveProviders ||
      canReviewProviderCapabilities(staff);

  /// Cleanza Ekibi (il bazlı güvenilir iç ekip) üyelik yönetimi + işleri
  /// manuel fiyatla doğrudan yönlendirme. Backend'de aynı, önceden
  /// tanımlı-ama-kullanılmayan 'emergency.reassign' izniyle korunur
  /// (setInternalTeamMembership / dispatchJobToInternalTeam).
  static bool canManageInternalTeam(StaffModel staff) =>
      _has(staff, 'emergency.reassign') || staff.isAdminRole;

  static bool canDisputes(StaffModel staff) =>
      _has(staff, 'disputes.manage') ||
      canDisputesRead(staff) ||
      staff.isAdminRole;

  static bool canDisputesRead(StaffModel staff) =>
      _has(staff, 'disputes.read') ||
      _has(staff, 'disputes.manage') ||
      staff.isAdminRole;

  static bool canDisputesTriage(StaffModel staff) =>
      _has(staff, 'disputes.triage') ||
      _has(staff, 'disputes.manage') ||
      staff.isAdminRole;

  static bool canDisputesDecide(StaffModel staff) =>
      _has(staff, 'disputes.decide') || staff.isAdminRole;

  static bool canReleaseHoldManage(StaffModel staff) =>
      _has(staff, 'release_hold.manage') || staff.isAdminRole;

  static bool canRefundApprove(StaffModel staff) =>
      _has(staff, 'refunds.approve') || staff.isAdminRole;

  static bool canRefundReview(StaffModel staff) =>
      _has(staff, 'refunds.review') || staff.isAdminRole;

  static bool canCorrectionManage(StaffModel staff) =>
      _has(staff, 'correction.manage') || staff.isAdminRole;

  static bool canPricingRead(StaffModel staff) =>
      _has(staff, 'pricing.read') ||
      _has(staff, 'pricing.manage') ||
      staff.isAdminRole;

  static bool canPricingManage(StaffModel staff) =>
      _has(staff, 'pricing.manage') || staff.isAdminRole;

  static bool canCampaignsApprove(StaffModel staff) =>
      _has(staff, 'campaigns.approve') || staff.isAdminRole;

  static bool canMessagingRead(StaffModel staff) =>
      _has(staff, 'messaging.read') ||
      _has(staff, 'messaging.manage') ||
      _has(staff, 'messaging.send') ||
      staff.isAdminRole;

  static bool canMessagingSend(StaffModel staff) =>
      _has(staff, 'messaging.send') || staff.isAdminRole;

  static bool canCampaignsManage(StaffModel staff) =>
      _has(staff, 'campaigns.manage') || staff.isAdminRole;

  static bool canPricingOutliersReview(StaffModel staff) =>
      _has(staff, 'pricing.outliers.review') ||
      _has(staff, 'pricing.manage') ||
      staff.isAdminRole;

  static bool canFixedPackagesManage(StaffModel staff) =>
      _has(staff, 'pricing.fixed_packages.manage') || staff.isAdminRole;

  static bool canGrowthAnalytics(StaffModel staff) =>
      _has(staff, 'growth.analytics.read') ||
      _has(staff, 'campaigns.manage') ||
      staff.isAdminRole;

  static bool canUseAiCopilot(StaffModel staff) =>
      _has(staff, 'ai.copilot.use') || staff.isAdminRole;

  static bool canViewPilotReadiness(StaffModel staff) =>
      _has(staff, 'pilot_readiness.read') || staff.isAdminRole;

  static bool canEvaluatePilotReadiness(StaffModel staff) =>
      _has(staff, 'pilot_readiness.evaluate') || staff.isAdminRole;

  static bool canApprovePilotLaunch(StaffModel staff) =>
      _has(staff, 'pilot_launch.approve') || staff.isProtectedSuperAdmin;

  static bool canViewPilotMonitoring(StaffModel staff) =>
      _has(staff, 'pilot_monitoring.read') || canViewPilotReadiness(staff);

  static bool canViewProjectDesk(StaffModel staff) =>
      _has(staff, 'project.read') ||
      _has(staff, 'project.advisor.view_assigned') ||
      staff.isAdminRole;

  static bool canDecideProjectDesk(StaffModel staff) =>
      _has(staff, 'project.final_decide') || staff.isAdminRole;

  static bool canAssignProjectAdvisor(StaffModel staff) =>
      _has(staff, 'project.assign_advisor') || staff.isAdminRole;

  static bool canSubmitAdvisorRecommendation(StaffModel staff) =>
      _has(staff, 'project.advisor.recommend') ||
      staff.roleTemplate == 'strategic_field_advisor';

  /// CRM "Satıcı Adayları": the sales caller's queue. Mirrors the backend
  /// `seller_prospects.work` check in seller_prospect_queue.ts. A super_admin
  /// holds every scope there by role default, also when its stored permission
  /// map predates this scope; the legacy 'admin'/'owner' roles do not.
  static bool canWorkSellerProspects(StaffModel staff) =>
      _has(staff, 'seller_prospects.work') ||
      staff.effectiveRole.trim().toLowerCase() == 'super_admin';

  static bool canFollowUps(StaffModel staff) =>
      _has(staff, 'followups.read') ||
      _has(staff, 'followups.manage') ||
      canViewTasks(staff);

  static bool canViewSchedule(StaffModel staff) =>
      _has(staff, 'schedule.read') || canManageJobs(staff);

  static bool canManageSchedule(StaffModel staff) =>
      _has(staff, 'schedule.manage') ||
      _has(staff, 'schedule.reschedule') ||
      staff.isAdminRole;

  static bool canActivateBackup(StaffModel staff) =>
      _has(staff, 'schedule.backup_activate') || canManageJobs(staff);

  static bool sectionAllowed(StaffModel staff, String sectionKey) {
    if (!staff.canAccessCrm) return false;
    if (staff.isProtectedSuperAdmin) return true;
    return switch (sectionKey) {
      'dashboard' => _has(staff, 'dashboard.read'),
      // Gelen Kutusu only lists records from these sections, so it opens for
      // anyone who may open at least one of them and grants nothing by itself.
      'inbox' => const [
        'customers',
        'providers',
        'jobs',
        'supportCases',
        'products',
      ].any((section) => sectionAllowed(staff, section)),
      'myQueue' => canReadCases(staff) || canViewTasks(staff),
      'customers' => canViewCustomers(staff),
      'providers' => _has(staff, 'providers.read') || staff.canApproveProviders,
      'allUsers' => canViewAllUsers(staff),
      'providerMap' => canViewProviderMap(staff),
      'jobs' || 'offers' => canViewJobs(staff),
      'projectDesk' => canViewProjectDesk(staff),
      'emergencyDispatch' => canEmergencyRead(staff),
      'supportCases' => canReadCases(staff),
      'tasks' => canViewTasks(staff),
      'followUps' => canFollowUps(staff),
      'disputes' => canDisputes(staff) || canReadCases(staff),
      'pricingGrowth' => canPricingRead(staff),
      'conversionAnalysis' => canGrowthAnalytics(staff),
      'broadcastMessaging' => canMessagingRead(staff),
      'qualityControl' => canQualityControl(staff),
      'scheduling' => canViewSchedule(staff),
      'marketLocations' => _has(staff, 'market_locations.read'),
      'aiCopilot' => canUseAiCopilot(staff),
      'pilotReadiness' => canViewPilotReadiness(staff),
      'staffManagement' => canManageStaff(staff),
      'supervisor' => canSupervise(staff),
      'taskQueue' => canAssignTasks(staff) || canViewJobs(staff),
      'accounting' => canViewAccounting(staff),
      'payments' => canViewPayments(staff),
      'customerInvoiceHelper' => canViewAccounting(staff),
      'commissionInvoices' => canViewAccounting(staff),
      'institutionJobs' => canViewAccounting(staff),
      'securityAudit' => canViewAuditLogs(staff),
      'legalManagement' =>
        staff.isAdminRole ||
            staff.isProtectedSuperAdmin ||
            _has(staff, 'legal_publish'),
      'academyManagement' => canAcademyContentManage(staff),
      'academyCertifications' => canAcademyCertificationsManage(staff),
      'providerCapabilityReview' => canReviewProviderCapabilities(staff),
      'products' => canViewProducts(staff),
      'internalTeam' => canManageInternalTeam(staff),
      'leaderboardRewards' => canGrowthAnalytics(staff),
      'systemHealth' => staff.isAdminRole || staff.isProtectedSuperAdmin,
      'testTools' => staff.isAdminRole || staff.isProtectedSuperAdmin,
      'customAiCall' => canManageCases(staff),
      'sellerProspects' ||
      'sellerApplications' => canWorkSellerProspects(staff),
      _ => canViewJobs(staff),
    };
  }

  static List<String> enabledPermissionSummary(StaffModel staff) {
    return StaffPermissionCatalog.scopes
        .where((scope) => staff.hasPermission(scope))
        .toList();
  }
}
