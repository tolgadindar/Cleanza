import 'package:flutter/foundation.dart';

import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../roles/cleanza_roles.dart';
import '../roles/role_resolution_service.dart';
import '../services/service_catalog.dart';
import '../super_test/super_test_gate.dart';
import '../super_test/super_test_persona.dart';
import '../super_test/super_test_persona_service.dart';
import '../super_test/test_eligibility_resolver.dart';
import '../authorization/provider_auth_context_factory.dart';
import '../authorization/provider_authorization_service.dart';
import '../authorization/provider_auth_models.dart';
import 'discovery_open_request_helper.dart';
import 'discovery_requirement_service.dart';
import 'job_kind.dart';
import 'job_status_mapper.dart';
import 'provider_job_match_helpers.dart';
import 'job_list_sorting.dart';
import 'provider_permission_resolver.dart';

class JobVisibilityResult {
  const JobVisibilityResult({required this.visible, this.reasonCode});

  final bool visible;
  final String? reasonCode;
}

/// Result of the "browse" visibility check: the job may be listed to the
/// provider even when it is outside their own category / service area.
class ProviderBrowseResult {
  const ProviderBrowseResult({
    required this.visible,
    required this.ownArea,
    this.reasonCode,
  });

  final bool visible;

  /// True when the job matches the provider's own category and service area
  /// (i.e. they may bid on it). False = listed for browsing only.
  final bool ownArea;
  final String? reasonCode;
}

/// Feed for the provider home list: every open job in the provider's city,
/// own-area jobs first.
class ProviderJobBrowseFeed {
  const ProviderJobBrowseFeed({
    required this.jobs,
    required this.ownAreaJobIds,
  });

  final List<JobCard> jobs;
  final Set<String> ownAreaJobIds;
}

/// Collects whether the lenient (browse) evaluation had to ignore an
/// area/category rejection for the job.
class _BrowseSink {
  bool outsideOwnArea = false;
}

/// Central matching engine for job visibility, offers, and role access.
///
/// Uygulama kuralları: [CLEANZA_CORE_SPEC.md](../../../CLEANZA_CORE_SPEC.md)
/// — Bölüm 3 (İş görünürlüğü), Bölüm 4 (Teklif uygunluğu), Bölüm 6 (Kilit).
class JobVisibilityService {
  JobVisibilityService._();

  static const listingWindowDays = 7;

  static const openJobStatuses = {
    'open',
    'pending',
    'waiting_offers',
    'offer_received',
    'offer_submitted',
    'pending_offers',
    'published',
    'ready_for_offers',
    'offer_waiting',
    'kesif_bekliyor',
    'discovery_required',
    'discovery_offer_pending',
  };

  static const _discoveryStatuses = {
    'discovery_required',
    'discovery_request_open',
    'discovery_payment_pending',
    'discovery_paid_assigned',
    'discovery_operator_on_the_way',
    'discovery_operator_arrived',
    'discovery_assignment_pending',
    'discovery_offer_pending',
    'discovery_offer_accepted',
    'discovery_scheduled',
    'discovery_in_progress',
    'discovery_report_submitted',
    'implementation_workplan_active',
  };

  static JobVisibilityResult checkProviderJob(UserModel provider, JobCard job) {
    debugPrint(
      'JOB_VISIBILITY_CHECK_STARTED providerId=${provider.uid} jobId=${job.id}',
    );
    final reason = _explainProviderRejection(provider, job);
    if (reason == null) {
      debugPrint(
        'JOB_VISIBILITY_MATCH_SUCCESS jobId=${job.id} providerId=${provider.uid}',
      );
      return const JobVisibilityResult(visible: true);
    }
    debugPrint(
      'JOB_VISIBILITY_REJECTED jobId=${job.id} providerId=${provider.uid} reason=$reason',
    );
    return JobVisibilityResult(visible: false, reasonCode: reason);
  }

  static bool canProviderSeeJob(UserModel provider, JobCard job) {
    return checkProviderJob(provider, job).visible;
  }

  static String? explainProviderRejection(UserModel provider, JobCard job) {
    return _explainProviderRejection(provider, job);
  }

  /// Browse visibility (2026-10-03): every approved usta sees every open job in
  /// their city so the feed is never empty, but only jobs matching their own
  /// category/area ([ProviderBrowseResult.ownArea]) are biddable. Only the
  /// category / service-area style rejections are relaxed - approval, drafts,
  /// terminal states, discovery-only, conflicts etc. still hide the job.
  /// Bidding is NOT widened: [canProviderOffer] and the server-side
  /// `assertProviderCanSubmitOffer` keep using the strict check.
  static ProviderBrowseResult checkProviderJobForBrowse(
    UserModel provider,
    JobCard job,
  ) {
    final strict = _explainProviderRejection(provider, job);
    if (strict == null) {
      return const ProviderBrowseResult(visible: true, ownArea: true);
    }
    final sink = _BrowseSink();
    final lenient = _explainProviderRejection(provider, job, browse: sink);
    if (lenient == null) {
      return ProviderBrowseResult(visible: true, ownArea: !sink.outsideOwnArea);
    }
    return ProviderBrowseResult(
      visible: false,
      ownArea: false,
      reasonCode: lenient,
    );
  }

  static ProviderJobBrowseFeed filterBrowsableJobsForProvider({
    required UserModel? provider,
    required List<JobCard> rawJobs,
    DateTime? now,
  }) {
    if (provider == null) {
      return const ProviderJobBrowseFeed(jobs: [], ownAreaJobIds: {});
    }
    // Own-area jobs: exactly the existing strict feed (ordering, super-test
    // pinning, window and terminal filters stay in one place).
    final own = filterVisibleJobsForProvider(
      provider: provider,
      rawJobs: rawJobs,
      now: now,
    );
    final ownIds = {for (final job in own) job.id};

    final others = <JobCard>[];
    for (final job in rawJobs) {
      if (ownIds.contains(job.id)) continue;
      if (!isWithinListingWindow(job, now: now)) continue;
      if (JobStatusMapper.isTerminal(job.firestoreStatus, job: job)) continue;
      if (checkProviderJobForBrowse(provider, job).visible) others.add(job);
    }
    others.sort(JobListSorting.compareByNewest);
    debugPrint('PROVIDER_BROWSE_FEED own=${own.length} other=${others.length}');
    return ProviderJobBrowseFeed(
      jobs: [...own, ...others],
      ownAreaJobIds: ownIds,
    );
  }

  static bool canProviderOffer(UserModel provider, JobCard job) {
    debugPrint(
      'PROVIDER_OFFER_ELIGIBILITY_STARTED providerId=${provider.uid} jobId=${job.id}',
    );
    final effective = _withActivePersona(provider);
    final visibility = checkProviderJob(provider, job);
    if (!visibility.visible) {
      debugPrint(
        'PROVIDER_OFFER_ELIGIBILITY_RESULT allowed=false reason=${visibility.reasonCode}',
      );
      return false;
    }

    if (!effective.documentsApproved || !effective.interviewApprovedResolved) {
      debugPrint(
        'PROVIDER_OFFER_ELIGIBILITY_RESULT allowed=false reason=documents_or_interview',
      );
      return false;
    }

    if (_isProviderLocked(effective)) {
      debugPrint(
        'PROVIDER_OFFER_ELIGIBILITY_RESULT allowed=false reason=provider_locked',
      );
      return false;
    }

    if (!ProviderPermissionResolver.canSubmitOffer(effective)) {
      debugPrint(
        'PROVIDER_OFFER_ELIGIBILITY_RESULT allowed=false '
        'reason=cannot_submit discoveryOperator=${effective.isDiscoveryOperatorRole} '
        'canSubmitNormal=${effective.canSubmitNormalOffersResolved}',
      );
      return false;
    }

    if (_isEmergencyJob(job) &&
        !ProviderPermissionResolver.canHandleEmergency(effective)) {
      debugPrint(
        'PROVIDER_OFFER_ELIGIBILITY_RESULT allowed=false reason=emergency_not_allowed',
      );
      return false;
    }

    debugPrint(
      'PROVIDER_OFFER_ELIGIBILITY_RESULT allowed=true jobId=${job.id}',
    );
    return true;
  }

  static bool canCustomerSeeOffer({
    required UserModel? customer,
    required Map<String, dynamic> offer,
    required JobCard job,
  }) {
    if (customer == null) return false;
    if (job.customerId != customer.uid) return false;
    final providerId = offer['providerId']?.toString() ?? '';
    return providerId.isNotEmpty;
  }

  static bool canAdminSeeEverything(UserModel? admin) {
    debugPrint('ADMIN_ACCESS_CHECK_STARTED uid=${admin?.uid}');
    final allowed =
        admin != null &&
        (admin.hasRole(CleanzaRoles.admin) ||
            admin.staffRole == 'admin' ||
            admin.staffRole == 'owner' ||
            admin.primaryRole == CleanzaRoles.admin);
    debugPrint('ADMIN_ACCESS_CHECK_RESULT allowed=$allowed uid=${admin?.uid}');
    return allowed;
  }

  static bool canAgentAccessJob({
    required UserModel? agent,
    required JobCard job,
    bool canViewJobs = false,
  }) {
    if (agent == null) return false;
    if (agent.staffRole != CleanzaRoles.callCenterAgent &&
        !agent.hasRole(CleanzaRoles.callCenterAgent)) {
      return false;
    }
    return canViewJobs;
  }

  static List<JobCard> filterVisibleJobsForProvider({
    required UserModel? provider,
    required List<JobCard> rawJobs,
    DateTime? now,
  }) {
    if (provider == null) return const [];

    // Süper test: aktif parent işi aday listesinin başına al.
    final prioritized = _prioritizeActiveSuperTestParent(rawJobs);

    final visible = <JobCard>[];
    for (final job in prioritized) {
      debugPrint(
        'PROVIDER_OPEN_JOBS_MATCH_CHECK jobId=${job.id} providerId=${provider.uid}',
      );
      if (!isWithinListingWindow(job, now: now)) {
        debugPrint(
          'PROVIDER_OPEN_JOBS_REJECTED_REASON jobId=${job.id} reason=older_than_7_days',
        );
        continue;
      }
      if (JobStatusMapper.isTerminal(job.firestoreStatus, job: job)) {
        debugPrint(
          'PROVIDER_OPEN_JOBS_REJECTED_REASON jobId=${job.id} reason=terminal_status',
        );
        continue;
      }
      final result = checkProviderJob(provider, job);
      if (result.visible) {
        visible.add(job);
      } else {
        debugPrint(
          'PROVIDER_OPEN_JOBS_REJECTED_REASON jobId=${job.id} reason=${result.reasonCode}',
        );
      }
    }
    visible.sort(JobListSorting.compareByNewest);
    // Aktif test parent görünürse en üste sabitle.
    final parentId = SuperTestSession.activeSuperTestParentJobId?.trim();
    if (parentId != null && parentId.isNotEmpty) {
      final idx = visible.indexWhere((j) => j.id == parentId);
      if (idx > 0) {
        final parent = visible.removeAt(idx);
        visible.insert(0, parent);
      }
    }
    debugPrint('PROVIDER_OPEN_JOBS_VISIBLE_COUNT count=${visible.length}');
    return visible;
  }

  /// Read-only preview for an usta who is registered but NOT yet approved
  /// (2026-10-03): shows that real open jobs exist in their city so the wait
  /// is not an empty screen. Deliberately narrower than the browse feed - it
  /// only lists plain, published, open marketplace jobs in the usta's city
  /// (no discovery-only, drafts, emergencies, own jobs, terminal or stale
  /// jobs). It grants NO bidding; offers still need approval server-side.
  static List<JobCard> previewJobsForPendingProvider({
    required UserModel? provider,
    required List<JobCard> rawJobs,
    DateTime? now,
  }) {
    if (provider == null || !provider.isProviderRole) return const [];
    if (provider.isApprovedProvider) return const [];
    final preview = <JobCard>[];
    for (final job in rawJobs) {
      if (job.customerId == provider.uid) continue;
      // "Cleanza Halletsin" jobs are never previewed (invitees are approved).
      if (job.cleanzaManaged) continue;
      if (!isWithinListingWindow(job, now: now)) continue;
      if (JobStatusMapper.isTerminal(job.firestoreStatus, job: job)) continue;
      if (!_normalStatusOpen(job)) continue;
      if (job.visibleToNormalProviders == false) continue;
      if (_isEmergencyJob(job)) continue;
      if (_requiresDiscovery(job) && !_discoveryCompleted(job)) continue;
      if (job.createdFromDiscoveryReport || job.isDraftFromDiscovery) continue;
      final status = JobStatusMapper.normalize(job.firestoreStatus);
      if (status == JobStatusValue.pendingPhoneVerification ||
          status == JobStatusValue.projectReviewRequired ||
          status == JobStatusValue.draftWaitingCustomerApproval ||
          status == JobStatusValue.waitingCustomerPublishApproval ||
          status == JobStatusValue.waitingDependency) {
        continue;
      }
      if (!_cityMatchesDiscovery(provider, job)) continue;
      preview.add(job);
    }
    preview.sort(JobListSorting.compareByNewest);
    return preview;
  }

  static List<JobCard> _prioritizeActiveSuperTestParent(List<JobCard> rawJobs) {
    final parentId = SuperTestSession.activeSuperTestParentJobId?.trim();
    final runId = SuperTestSession.activeSuperTestRunId?.trim();
    if ((parentId == null || parentId.isEmpty) &&
        (runId == null || runId.isEmpty)) {
      return rawJobs;
    }
    JobCard? parent;
    final rest = <JobCard>[];
    for (final job in rawJobs) {
      final byId =
          parentId != null && parentId.isNotEmpty && job.id == parentId;
      final byRun =
          runId != null &&
          runId.isNotEmpty &&
          job.isTestData == true &&
          job.testRunId == runId &&
          DiscoveryOpenRequestHelper.isOpenDiscoveryRequest(job);
      if (parent == null && (byId || byRun)) {
        parent = job;
      } else {
        rest.add(job);
      }
    }
    if (parent == null) return rawJobs;
    return [parent, ...rest];
  }

  static bool isWithinListingWindow(JobCard job, {DateTime? now}) {
    final anchor = now ?? DateTime.now();
    final cutoff = anchor.subtract(const Duration(days: listingWindowDays));
    final sortTime = job.publishedAt ?? job.createdAt;
    return !sortTime.isBefore(cutoff);
  }

  static bool isOpenJobStatus(String? raw) {
    final normalized = raw?.trim().toLowerCase() ?? '';
    if (normalized.isEmpty) return true;
    return openJobStatuses.contains(normalized);
  }

  static String? _explainProviderRejection(
    UserModel provider,
    JobCard job, {
    _BrowseSink? browse,
  }) {
    final effective = _withActivePersona(provider);
    final roles = RoleResolutionService.resolve(effective);
    final providerRole = roles.providerRole ?? CleanzaRoles.providerNormal;

    if (!effective.isProviderRole) return 'not_provider_role';
    if (!roles.isActive || !effective.resolvedIsActive) return 'inactive';
    if (!effective.isApprovedProvider) return 'not_approved';
    if (!effective.resolvedCanReceiveJobs) return 'cannot_receive_jobs';
    if (!effective.resolvedCanSubmitOffers) return 'cannot_submit_offers';
    if (!effective.documentsApproved) return 'documents_missing';
    if (!effective.interviewApprovedResolved) return 'interview_missing';

    if (UserModel.parseBool(effective.isLockedByActiveJob) == true &&
        effective.activeJobId != job.id) {
      return 'provider_locked';
    }

    if (job.customerId == effective.uid) {
      final bypass = SuperTestGate.canBypassOwnJobRestriction(
        actor: effective,
        job: job,
        activePersona:
            SuperTestSession.activePersona ??
            SuperTestPersonaX.tryParse(effective.activeTestPersona),
      );
      if (!bypass) return 'own_job';
    }

    // "Cleanza Halletsin": closed to every usta (discovery operators included)
    // except the one staff invited. The job keeps visibleToNormalProviders=false
    // so older builds stay blind; for the invitee only, treat it as open. Every
    // other gate below still applies.
    if (job.cleanzaManaged) {
      if (job.invitedProviderId != effective.uid) return 'cleanza_managed';
      job = job.copyWith(visibleToNormalProviders: true);
    }

    // Çatışma kuralı: keşfi yapan operatör dönüştürülen uygulama işine bakamaz.
    if (job.excludedProviderIds?.contains(effective.uid) == true) {
      final bypass = SuperTestGate.canBypassDiscoveryConflict(
        actor: effective,
        job: job,
        activePersona: SuperTestSession.activePersona,
      );
      if (!bypass) return 'discovery_conflict';
    }
    if (job.createdFromDiscoveryReport &&
        job.discoveryOperatorId != null &&
        job.discoveryOperatorId == effective.uid) {
      final bypass = SuperTestGate.canBypassDiscoveryConflict(
        actor: effective,
        job: job,
        activePersona: SuperTestSession.activePersona,
      );
      if (!bypass) return 'discovery_conflict';
    }

    if (job.firestoreStatus == JobStatusValue.pendingPhoneVerification) {
      return 'pending_phone_verification';
    }

    if (job.firestoreStatus == JobStatusValue.projectReviewRequired) {
      return 'project_desk_review';
    }

    if (!isWithinListingWindow(job)) {
      // Active Super Test run jobs stay listable beyond the 7-day window.
      final isolated = TestEligibilityResolver.isIsolatedTestJob(job);
      if (!isolated || !SuperTestGate.isEligibleUser(effective)) {
        return 'older_than_7_days';
      }
    }

    final discoveryJob =
        DiscoveryOpenRequestHelper.isOpenDiscoveryRequest(job) ||
        _requiresDiscovery(job);
    final discoveryOnly =
        DiscoveryOpenRequestHelper.isOpenDiscoveryRequest(job) ||
        (discoveryJob && !_discoveryCompleted(job));

    // Saha Keşif Operatörü yalnızca keşif işlerini görür; normal/uygulama işine
    // ve dönüştürülmüş işlere teklif veremez.
    if (effective.isDiscoveryOperatorRole ||
        CleanzaRoles.isDiscoveryOperatorRole(providerRole)) {
      // Açık keşif talebi: kanonik durum yeterli (requiresDiscovery zorunlu değil).
      if (DiscoveryOpenRequestHelper.isOpenDiscoveryRequest(job)) {
        final bypassCity = SuperTestGate.canBypassOwnJobRestriction(
          actor: effective,
          job: job,
          activePersona: SuperTestSession.activePersona,
        );
        if (!bypassCity && !_cityMatchesDiscovery(effective, job)) {
          return 'wrong_city';
        }
        return null;
      }
      if (!discoveryOnly) return 'not_discovery_job';
      if (!job.visibleToDiscoveryProviders) return 'discovery_only';
      if (!DiscoveryOpenRequestHelper.isOpenForOperatorRequests(job)) {
        return 'status_not_open';
      }
      // Süper test: şehir filtresi engellemesin (aynı UID izole koşu).
      final bypassCity = SuperTestGate.canBypassOwnJobRestriction(
        actor: effective,
        job: job,
        activePersona: SuperTestSession.activePersona,
      );
      if (!bypassCity && !_cityMatchesDiscovery(effective, job)) {
        return 'wrong_city';
      }
      return null;
    }

    if (discoveryOnly) return 'discovery_only';
    if (job.visibleToNormalProviders == false) return 'discovery_only';

    // Acil iş — ayrı yetki zorunlu (rozet / normal onay yeterli değil).
    if (_isEmergencyJob(job) &&
        !ProviderPermissionResolver.canHandleEmergency(effective)) {
      if (browse == null) return 'emergency_not_allowed';
      browse.outsideOwnArea = true;
    }

    final travelling = ProviderJobMatchHelpers.isInTravelCity(effective, job);

    // Merkezi yetkilendirme (capability / çatışma / ekip paketi).
    final authDecision = ProviderAuthorizationService.evaluate(
      request: ProviderAuthContextFactory.requestFromJob(
        provider: effective,
        job: job,
      ),
      context: ProviderAuthContextFactory.fromUser(
        effective,
        ignoreServiceArea: travelling,
        discoveryConflictUserIds: [
          if (job.discoveryOperatorId != null) job.discoveryOperatorId!,
          if (job.assignedDiscoveryOperatorId != null)
            job.assignedDiscoveryOperatorId!,
          if (job.selectedDiscoveryOperatorId != null)
            job.selectedDiscoveryOperatorId!,
        ],
      ),
    );
    if (!authDecision.isAuthorized) {
      final code = authDecision.primaryReasonCode;
      // Browse mode: these mean "not your area / not your license", so the
      // job stays listable (not biddable); everything else still hides it.
      const areaScopedCodes = {
        ProviderAuthReason.capabilityNotApproved,
        ProviderAuthReason.serviceNotApproved,
        ProviderAuthReason.emergencyPermissionMissing,
        ProviderAuthReason.outsideServiceArea,
        ProviderAuthReason.pestLicenseRequired,
        ProviderAuthReason.pestPermitExpired,
        ProviderAuthReason.pestScopeDenied,
      };
      if (browse != null && areaScopedCodes.contains(code)) {
        browse.outsideOwnArea = true;
      } else if (code == ProviderAuthReason.teamOnlyPackage ||
          code == ProviderAuthReason.capabilityNotApproved ||
          code == ProviderAuthReason.serviceNotApproved ||
          code == ProviderAuthReason.emergencyPermissionMissing ||
          code == ProviderAuthReason.discoveryConflictOfInterest ||
          code == ProviderAuthReason.workPackageDependencyBlocked ||
          code == ProviderAuthReason.notPublished ||
          code == ProviderAuthReason.outsideServiceArea ||
          code == ProviderAuthReason.activeAssignmentConflict ||
          code == ProviderAuthReason.pestLicenseRequired ||
          code == ProviderAuthReason.pestPermitExpired ||
          code == ProviderAuthReason.pestScopeDenied) {
        return code.toLowerCase();
      }
    }

    // Keşif sonrası taslak / onay bekleyen alt işler ustalara görünmez.
    final status = JobStatusMapper.normalize(job.firestoreStatus);
    if (status == JobStatusValue.draftWaitingCustomerApproval ||
        status == JobStatusValue.waitingCustomerPublishApproval ||
        status == JobStatusValue.waitingDependency ||
        status == JobStatusValue.workplanWaitingCustomerApproval ||
        status == JobStatusValue.workplanRevisionRequested) {
      return 'draft_not_published';
    }
    if (job.createdFromDiscoveryReport &&
        job.customerApprovedForPublishing != true &&
        status != JobStatusValue.readyForOffers) {
      return 'draft_not_published';
    }
    if (job.isDraftFromDiscovery && job.customerApprovedForPublishing != true) {
      return 'draft_not_published';
    }

    // Servis kataloğu tabanlı görünürlük (kategori-bağımsız, additive).
    final serviceReason = _serviceConfigRejection(providerRole, job);
    if (serviceReason != null) return serviceReason;

    if (!_normalStatusOpen(job)) return 'status_not_open';

    if (!ProviderJobMatchHelpers.doesProviderServeCategory(effective, job)) {
      if (browse == null) return 'wrong_category';
      browse.outsideOwnArea = true;
    }

    // Süper test kategori filtresi (yalnızca UI incelemesi).
    final filter = SuperTestSession.providerCategoryFilter;
    if (filter != null &&
        filter.isNotEmpty &&
        SuperTestGate.isEligibleUser(effective) &&
        SuperTestSession.activePersona == SuperTestPersona.providerNormal) {
      final keys = ProviderJobMatchHelpers.getJobCategoryKeys(job);
      final needle = filter.trim().toLowerCase();
      final hit = keys.any(
        (k) =>
            k.toLowerCase().contains(needle) ||
            needle.contains(k.toLowerCase()),
      );
      if (!hit) return 'super_test_category_filter';
    }

    if (!travelling && !SuperTestGate.isEligibleUser(effective)) {
      if (!ProviderJobMatchHelpers.hasServiceAreaConfigured(effective)) {
        if (browse == null) return 'service_area_missing';
        browse.outsideOwnArea = true;
      } else if (!ProviderJobMatchHelpers.doesProviderCoverJob(
        effective,
        job,
      )) {
        if (browse == null) return 'wrong_district';
        browse.outsideOwnArea = true;
      }
    }

    if (!_isEmergencyJob(job) &&
        !effective.resolvedCanReceiveScheduledJobs &&
        providerRole != CleanzaRoles.providerBadgedEmergency) {
      return 'scheduled_jobs_locked';
    }

    // Browse mode: out-of-area jobs are only listed within the usta's city
    // (the one they travel in included).
    if (browse != null &&
        !travelling &&
        browse.outsideOwnArea &&
        !_cityMatchesDiscovery(effective, job)) {
      return 'wrong_city';
    }

    return null;
  }

  static UserModel _withActivePersona(UserModel provider) {
    return SuperTestPersonaService.resolveActiveActor(provider);
  }

  /// Servis kataloğuna göre rol tabanlı reddetme (yalnızca özel aileler için).
  ///
  /// Additive: config bulunamazsa/fallback ise normal davranış korunur. Sadece
  /// şikayet/kontrol gibi operatöre özel hizmetlerde normal usta engellenir.
  static String? _serviceConfigRejection(String providerRole, JobCard job) {
    final service = ServiceCatalog.resolve(
      serviceId: job.serviceId,
      serviceName: job.serviceName ?? job.serviceType,
      categoryId: job.categoryId,
      categoryName: job.categoryName ?? job.category,
    );
    if (service == null) return null;
    if (service.family == ServiceFamily.inspectionComplaint) {
      if (!service.allowedProviderRoles.contains(providerRole)) {
        return 'complaint_operator_only';
      }
    }
    return null;
  }

  static bool _isProviderLocked(UserModel provider) {
    return UserModel.parseBool(provider.isLockedByActiveJob) == true;
  }

  static bool _requiresDiscovery(JobCard job) {
    // Açık keşif talebi durumları yeterli — alan/kategori heuristiğine bağlı kalma.
    if (DiscoveryOpenRequestHelper.isOpenDiscoveryRequest(job)) return true;
    if (job.requiresDiscovery || job.discoveryRequired) return true;
    if (job.jobType == JobType.kesif || job.physicalDiscoveryRequested) {
      return true;
    }
    final evaluated = DiscoveryRequirementService.evaluate(
      categoryId: job.categoryId,
      categoryName: job.categoryName ?? job.category,
      serviceId: job.serviceId,
      serviceName: job.serviceName ?? job.serviceType,
      physicalDiscoveryRequested: job.physicalDiscoveryRequested,
    );
    return evaluated.requiresDiscovery;
  }

  static bool _discoveryCompleted(JobCard job) {
    if (job.discoveryReportCompleted) return true;
    final status = JobStatusMapper.normalize(job.firestoreStatus);
    return !_discoveryStatuses.contains(status);
  }

  static bool _normalStatusOpen(JobCard job) {
    if (job.isOpenForOffers) return true;
    return isOpenJobStatus(job.firestoreStatus);
  }

  static bool _cityMatchesDiscovery(UserModel provider, JobCard job) {
    final jobCity = ProviderJobMatchHelpers.normalizeTr(
      ProviderJobMatchHelpers.getJobLocation(job).city,
    );
    if (jobCity.isEmpty) return true;

    final areas = ProviderJobMatchHelpers.getProviderServiceAreas(provider);
    for (final area in areas) {
      final providerCity = ProviderJobMatchHelpers.normalizeTr(area.city);
      if (providerCity.isNotEmpty && providerCity == jobCity) return true;
    }

    final fallbackCity = ProviderJobMatchHelpers.normalizeTr(
      provider.serviceCity ?? provider.city,
    );
    return fallbackCity.isNotEmpty && fallbackCity == jobCity;
  }

  static bool _isEmergencyJob(JobCard job) => JobKind.isEmergency(job);
}
