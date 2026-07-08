import 'package:flutter/foundation.dart';

import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../roles/cleanza_roles.dart';
import '../roles/role_resolution_service.dart';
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
    'kesif_bekliyor',
    'discovery_required',
    'discovery_offer_pending',
  };

  static const _discoveryStatuses = {
    'discovery_required',
    'discovery_offer_pending',
    'discovery_offer_accepted',
    'discovery_scheduled',
    'discovery_in_progress',
    'discovery_report_submitted',
  };

  static JobVisibilityResult checkProviderJob(UserModel provider, JobCard job) {
    debugPrint(
      'JOB_VISIBILITY_CHECK_STARTED providerId=${provider.uid} jobId=${job.id}',
    );
    final reason = _explainProviderRejection(provider, job);
    if (reason == null) {
      debugPrint('JOB_VISIBILITY_MATCH_SUCCESS jobId=${job.id} providerId=${provider.uid}');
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

  static bool canProviderOffer(UserModel provider, JobCard job) {
    debugPrint(
      'PROVIDER_OFFER_ELIGIBILITY_STARTED providerId=${provider.uid} jobId=${job.id}',
    );
    final visibility = checkProviderJob(provider, job);
    if (!visibility.visible) {
      debugPrint(
        'PROVIDER_OFFER_ELIGIBILITY_RESULT allowed=false reason=${visibility.reasonCode}',
      );
      return false;
    }

    if (!provider.documentsApproved || !provider.interviewApprovedResolved) {
      debugPrint('PROVIDER_OFFER_ELIGIBILITY_RESULT allowed=false reason=documents_or_interview');
      return false;
    }

    if (_isProviderLocked(provider)) {
      debugPrint('PROVIDER_OFFER_ELIGIBILITY_RESULT allowed=false reason=provider_locked');
      return false;
    }

    if (!ProviderPermissionResolver.canSubmitOffer(provider)) {
      debugPrint('PROVIDER_OFFER_ELIGIBILITY_RESULT allowed=false reason=cannot_submit');
      return false;
    }

    if (_isEmergencyJob(job) && !ProviderPermissionResolver.canHandleEmergency(provider)) {
      debugPrint('PROVIDER_OFFER_ELIGIBILITY_RESULT allowed=false reason=emergency_not_allowed');
      return false;
    }

    debugPrint('PROVIDER_OFFER_ELIGIBILITY_RESULT allowed=true jobId=${job.id}');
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
    final allowed = admin != null &&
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

    final visible = <JobCard>[];
    for (final job in rawJobs) {
      debugPrint('PROVIDER_OPEN_JOBS_MATCH_CHECK jobId=${job.id} providerId=${provider.uid}');
      if (!isWithinListingWindow(job, now: now)) {
        debugPrint('PROVIDER_OPEN_JOBS_REJECTED_REASON jobId=${job.id} reason=older_than_7_days');
        continue;
      }
      if (JobStatusMapper.isTerminal(job.firestoreStatus, job: job)) {
        debugPrint('PROVIDER_OPEN_JOBS_REJECTED_REASON jobId=${job.id} reason=terminal_status');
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
    debugPrint('PROVIDER_OPEN_JOBS_VISIBLE_COUNT count=${visible.length}');
    return visible;
  }

  static bool isWithinListingWindow(JobCard job, {DateTime? now}) {
    final anchor = now ?? DateTime.now();
    final cutoff = anchor.subtract(const Duration(days: listingWindowDays));
    return !job.createdAt.isBefore(cutoff);
  }

  static bool isOpenJobStatus(String? raw) {
    final normalized = raw?.trim().toLowerCase() ?? '';
    if (normalized.isEmpty) return true;
    return openJobStatuses.contains(normalized);
  }

  static String? _explainProviderRejection(UserModel provider, JobCard job) {
    final roles = RoleResolutionService.resolve(provider);
    final providerRole = roles.providerRole ?? CleanzaRoles.providerNormal;

    if (!provider.isProviderRole) return 'not_provider_role';
    if (!roles.isActive || !provider.resolvedIsActive) return 'inactive';
    if (!provider.isApprovedProvider) return 'not_approved';
    if (!provider.resolvedCanReceiveJobs) return 'cannot_receive_jobs';
    if (!provider.resolvedCanSubmitOffers) return 'cannot_submit_offers';
    if (!provider.documentsApproved) return 'documents_missing';
    if (!provider.interviewApprovedResolved) return 'interview_missing';

    if (UserModel.parseBool(provider.isLockedByActiveJob) == true &&
        provider.activeJobId != job.id) {
      return 'provider_locked';
    }

    if (job.customerId == provider.uid) return 'own_job';

    if (job.firestoreStatus == JobStatusValue.pendingPhoneVerification) {
      return 'pending_phone_verification';
    }

    if (!isWithinListingWindow(job)) return 'older_than_7_days';

    final discoveryJob = _requiresDiscovery(job);
    final discoveryOnly = discoveryJob && !_discoveryCompleted(job);

    if (providerRole == CleanzaRoles.providerDiscovery) {
      if (!discoveryOnly) return 'not_discovery_job';
      if (!job.visibleToDiscoveryProviders) return 'discovery_only';
      if (!_discoveryStatusOpen(job)) return 'status_not_open';
      if (!_cityMatchesDiscovery(provider, job)) return 'wrong_city';
      return null;
    }

    if (discoveryOnly) return 'discovery_only';
    if (job.visibleToNormalProviders == false) return 'discovery_only';

    if (!_normalStatusOpen(job)) return 'status_not_open';

    if (!ProviderJobMatchHelpers.doesProviderServeCategory(provider, job)) {
      return 'wrong_category';
    }

    if (!ProviderJobMatchHelpers.hasServiceAreaConfigured(provider)) {
      return 'service_area_missing';
    }

    if (!ProviderJobMatchHelpers.doesProviderCoverJob(provider, job)) {
      return 'wrong_district';
    }

    if (!_isEmergencyJob(job) &&
        !provider.resolvedCanReceiveScheduledJobs &&
        providerRole != CleanzaRoles.providerBadgedEmergency) {
      return 'scheduled_jobs_locked';
    }

    return null;
  }

  static bool _isProviderLocked(UserModel provider) {
    return UserModel.parseBool(provider.isLockedByActiveJob) == true;
  }

  static bool _requiresDiscovery(JobCard job) {
    if (job.requiresDiscovery || job.discoveryRequired) return true;
    if (job.jobType == JobType.kesif || job.physicalDiscoveryRequested) return true;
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

  static bool _discoveryStatusOpen(JobCard job) {
    final status = JobStatusMapper.normalize(job.firestoreStatus);
    return status == JobStatusValue.discoveryRequired ||
        status == 'discovery_offer_pending' ||
        job.isOpenForOffers;
  }

  static bool _normalStatusOpen(JobCard job) {
    if (!job.isOpenForOffers && !isOpenJobStatus(job.firestoreStatus)) {
      return false;
    }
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
