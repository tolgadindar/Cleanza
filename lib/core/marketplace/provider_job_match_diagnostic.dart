import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../roles/cleanza_roles.dart';
import 'job_status_mapper.dart';
import 'job_visibility_service.dart';
import 'provider_job_match_helpers.dart';

/// Human-readable labels for provider ↔ job match diagnostics.
class ProviderJobMatchDiagnosticLabels {
  ProviderJobMatchDiagnosticLabels._();

  static const Map<String, String> reasonLabels = {
    'not_provider_role': 'Usta rolü eksik',
    'inactive': 'Hesap aktif değil',
    'not_approved': 'Usta onaylı değil',
    'cannot_receive_jobs': 'canReceiveJobs kapalı',
    'cannot_submit_offers': 'canSubmitOffers kapalı',
    'documents_missing': 'Belgeler eksik / onaysız',
    'interview_missing': 'Mülakat onayı eksik',
    'provider_locked': 'Aktif iş kilidi (isLockedByActiveJob)',
    'own_job': 'Kendi işi (customerId == provider.uid)',
    'pending_phone_verification': 'Telefon doğrulaması bekleniyor',
    'older_than_7_days': 'İlan 7 günden eski',
    'discovery_only': 'Keşif işi — normal usta göremez',
    'visible_to_normal_false': 'visibleToNormalProviders false',
    'status_not_open': 'İş durumu teklife açık değil',
    'wrong_category': 'Kategori / hizmet uyuşmuyor',
    'service_area_missing': 'Hizmet bölgesi tanımlı değil',
    'wrong_district': 'İlçe / konum uyuşmuyor',
    'scheduled_jobs_locked': 'Planlı iş izni kapalı',
    'not_discovery_job': 'Keşif ustası için keşif işi değil',
    'wrong_city': 'Şehir uyuşmuyor (keşif)',
    'query_not_fetched': 'Firestore sorgusu işi getirmedi',
    'client_prefilter_removed': 'İstemci ön filtresi işi eledi',
    'mapper_missing_fields': 'SafeJobMapper eşleşme alanlarını sildi',
  };
}

class ProviderJobMatchDiagnosticResult {
  const ProviderJobMatchDiagnosticResult({
    required this.match,
    required this.rejectionReasons,
    required this.jobSummary,
    required this.providerSummary,
    required this.pipeline,
    this.job,
    this.provider,
    this.rawJobSummary,
    this.mappedJobSummary,
  });

  final bool match;
  final List<String> rejectionReasons;
  final Map<String, dynamic> jobSummary;
  final Map<String, dynamic> providerSummary;
  final Map<String, dynamic> pipeline;
  final JobCard? job;
  final UserModel? provider;
  final Map<String, dynamic>? rawJobSummary;
  final Map<String, dynamic>? mappedJobSummary;
}

class ProviderJobMatchDiagnostic {
  ProviderJobMatchDiagnostic._();

  static const matchingFieldKeys = [
    'categoryId',
    'categoryName',
    'serviceId',
    'serviceName',
    'city',
    'district',
    'neighborhood',
    'status',
    'offerStatus',
    'visibleToNormalProviders',
    'requiresDiscovery',
    'createdAt',
    'customerId',
  ];

  static ProviderJobMatchDiagnosticResult evaluate({
    required UserModel provider,
    required JobCard rawJob,
    JobCard? mappedJob,
    bool jobFetchedByProviderQuery = true,
    bool passedClientPrefilter = true,
  }) {
    final mapped = mappedJob ?? rawJob;
    final pipeline = <String, dynamic>{
      'jobFetchedByProviderQuery': jobFetchedByProviderQuery,
      'passedClientPrefilter': passedClientPrefilter,
      'mapperFieldLoss': _detectMapperFieldLoss(rawJob, mapped),
    };

    final reasons = <String>[];
    void add(String code) {
      if (!reasons.contains(code)) reasons.add(code);
    }

    if (!jobFetchedByProviderQuery) add('query_not_fetched');
    if (!passedClientPrefilter) add('client_prefilter_removed');
    if (pipeline['mapperFieldLoss'] == true) add('mapper_missing_fields');

    if (!provider.isProviderRole) add('not_provider_role');
    if (!provider.resolvedIsActive) add('inactive');
    if (!provider.isApprovedProvider) add('not_approved');
    if (!provider.resolvedCanReceiveJobs) add('cannot_receive_jobs');
    if (!provider.resolvedCanSubmitOffers) add('cannot_submit_offers');
    if (!provider.documentsApproved) add('documents_missing');
    if (!provider.interviewApprovedResolved) add('interview_missing');

    if (UserModel.parseBool(provider.isLockedByActiveJob) == true &&
        provider.activeJobId != mapped.id) {
      add('provider_locked');
    }

    if (mapped.customerId == provider.uid) add('own_job');

    if (mapped.firestoreStatus == JobStatusValue.pendingPhoneVerification) {
      add('pending_phone_verification');
    }

    final cutoff = DateTime.now().subtract(const Duration(days: 7));
    if (mapped.createdAt.isBefore(cutoff)) add('older_than_7_days');

    final providerRole = provider.resolvedProviderRoleKey ?? CleanzaRoles.providerNormal;
    final discoveryOnly = mapped.requiresDiscovery ||
        mapped.discoveryRequired ||
        mapped.visibleToNormalProviders == false;

    if (providerRole == CleanzaRoles.providerDiscovery) {
      if (!discoveryOnly) add('not_discovery_job');
    } else {
      if (discoveryOnly) add('discovery_only');
      if (mapped.visibleToNormalProviders == false) add('visible_to_normal_false');
    }

    if (!JobVisibilityService.isOpenJobStatus(mapped.firestoreStatus) &&
        !mapped.isOpenForOffers) {
      add('status_not_open');
    }

    if (providerRole != CleanzaRoles.providerDiscovery) {
      if (!ProviderJobMatchHelpers.doesProviderServeCategory(provider, mapped)) {
        add('wrong_category');
      }
      if (!ProviderJobMatchHelpers.hasServiceAreaConfigured(provider)) {
        add('service_area_missing');
      } else if (!ProviderJobMatchHelpers.doesProviderCoverJob(provider, mapped)) {
        add('wrong_district');
      }
    }

    final visibilityMatch = JobVisibilityService.canProviderSeeJob(provider, mapped);
    if (!visibilityMatch) {
      final code = JobVisibilityService.explainProviderRejection(provider, mapped);
      if (code != null) add(code);
    }

    final match = visibilityMatch &&
        !reasons.contains('query_not_fetched') &&
        !reasons.contains('client_prefilter_removed');

    return ProviderJobMatchDiagnosticResult(
      match: match,
      rejectionReasons: match ? const [] : reasons,
      job: mapped,
      provider: provider,
      jobSummary: _jobSummary(mapped),
      providerSummary: _providerSummary(provider),
      rawJobSummary: _jobSummary(rawJob),
      mappedJobSummary: _jobSummary(mapped),
      pipeline: pipeline,
    );
  }

  static bool _detectMapperFieldLoss(JobCard raw, JobCard mapped) {
    for (final key in matchingFieldKeys) {
      final before = _fieldValue(raw, key);
      final after = _fieldValue(mapped, key);
      if (before == null) continue;
      if (after == null) return true;
      if (before.toString().trim().isEmpty) continue;
      if (after.toString().trim().isEmpty) return true;
    }
    return false;
  }

  static dynamic _fieldValue(JobCard job, String key) {
    switch (key) {
      case 'categoryId':
        return job.categoryId;
      case 'categoryName':
        return job.categoryName;
      case 'serviceId':
        return job.serviceId;
      case 'serviceName':
        return job.serviceName;
      case 'city':
        return job.city;
      case 'district':
        return job.district;
      case 'neighborhood':
        return job.neighborhood;
      case 'status':
        return job.firestoreStatus;
      case 'offerStatus':
        return job.offerStatus;
      case 'visibleToNormalProviders':
        return job.visibleToNormalProviders;
      case 'requiresDiscovery':
        return job.requiresDiscovery;
      case 'createdAt':
        return job.createdAt.toIso8601String();
      case 'customerId':
        return job.customerId;
      default:
        return null;
    }
  }

  static Map<String, dynamic> _jobSummary(JobCard job) {
    return {
      'jobId': job.id,
      'status': job.firestoreStatus,
      'offerStatus': job.offerStatus,
      'categoryName': job.categoryName ?? job.category,
      'categoryId': job.categoryId,
      'serviceName': job.serviceName ?? job.serviceType,
      'serviceId': job.serviceId,
      'city': job.city,
      'district': job.district,
      'neighborhood': job.neighborhood,
      'visibleToNormalProviders': job.visibleToNormalProviders,
      'requiresDiscovery': job.requiresDiscovery,
      'customerId': job.customerId,
      'createdAt': job.createdAt.toIso8601String(),
      'isOpenForOffers': job.isOpenForOffers,
      // Every provider/admin candidate query filters on isTestData==false —
      // a wrongly-stamped real job goes invisible everywhere at once with no
      // other symptom, so this field must always be visible in this report.
      'isTestData': job.isTestData,
    };
  }

  static Map<String, dynamic> _providerSummary(UserModel provider) {
    return {
      'providerId': provider.uid,
      'email': provider.email,
      'status': provider.providerStatus,
      'isActive': provider.resolvedIsActive,
      'documentsApproved': provider.documentsApproved,
      'interviewApproved': provider.interviewApprovedResolved,
      'providerRole': provider.resolvedProviderRoleKey ?? provider.providerRole,
      'roles': provider.roles,
      'serviceNames': provider.serviceNames ?? provider.serviceCategories,
      'categoryNames': provider.categoryNames ?? provider.categoryIds,
      'serviceIds': provider.serviceIds,
      'categoryIds': provider.categoryIds,
      'serviceAreas': provider.serviceAreaObjects ?? provider.serviceAreas,
      'city': provider.city ?? provider.serviceCity,
      'district': provider.district,
      'districts': provider.serviceDistricts ?? provider.legacyDistricts,
      'isLockedByActiveJob': provider.isLockedByActiveJob,
      'activeJobId': provider.activeJobId,
      'canReceiveJobs': provider.resolvedCanReceiveJobs,
      'canSubmitOffers': provider.resolvedCanSubmitOffers,
    };
  }

  static String formatForDisplay(ProviderJobMatchDiagnosticResult result) {
    final buffer = StringBuffer();
    buffer.writeln('İŞ');
    result.jobSummary.forEach((key, value) => buffer.writeln('- $key: $value'));
    buffer.writeln('');
    buffer.writeln('USTA');
    result.providerSummary.forEach((key, value) => buffer.writeln('- $key: $value'));
    buffer.writeln('');
    buffer.writeln('PIPELINE');
    result.pipeline.forEach((key, value) => buffer.writeln('- $key: $value'));
    buffer.writeln('');
    buffer.writeln('MATCH RESULT: ${result.match ? 'true' : 'false'}');
    buffer.writeln('REJECTION REASONS:');
    if (result.rejectionReasons.isEmpty) {
      buffer.writeln('- none');
    } else {
      for (final code in result.rejectionReasons) {
        final label = ProviderJobMatchDiagnosticLabels.reasonLabels[code] ?? code;
        buffer.writeln('- $label ($code)');
      }
    }
    return buffer.toString().trim();
  }
}
