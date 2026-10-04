import 'package:flutter/foundation.dart';

import '../../models/job_card.dart';
import '../../models/user_model.dart';
import 'job_visibility_service.dart';
import 'provider_job_match_helpers.dart';

/// Result of provider ↔ job visibility check.
class ProviderJobMatchResult {
  const ProviderJobMatchResult({required this.visible, this.hiddenReason});

  final bool visible;
  final String? hiddenReason;
}

/// Backward-compatible facade over [JobVisibilityService].
class ProviderJobMatcher {
  ProviderJobMatcher._();

  static const int listingWindowDays = JobVisibilityService.listingWindowDays;

  static const openJobStatuses = JobVisibilityService.openJobStatuses;

  static DateTime listingCutoff({DateTime? now}) {
    final anchor = now ?? DateTime.now();
    return anchor.subtract(const Duration(days: listingWindowDays));
  }

  static DateTime resolveListingDate(JobCard job) => job.createdAt;

  static int listingAgeDays(JobCard job, {DateTime? now}) {
    final anchor = now ?? DateTime.now();
    return anchor.difference(resolveListingDate(job)).inDays;
  }

  static bool isWithinListingWindow(JobCard job, {DateTime? now}) {
    return JobVisibilityService.isWithinListingWindow(job, now: now);
  }

  static bool isOpenJobStatus(String? raw) {
    return JobVisibilityService.isOpenJobStatus(raw);
  }

  static bool canProviderSeeJob(UserModel provider, JobCard job) {
    return JobVisibilityService.canProviderSeeJob(provider, job);
  }

  static String? explainHiddenReason(UserModel provider, JobCard job) {
    return JobVisibilityService.explainProviderRejection(provider, job);
  }

  static ProviderJobMatchResult evaluate(UserModel provider, JobCard job) {
    final reason = explainHiddenReason(provider, job);
    return ProviderJobMatchResult(
      visible: reason == null,
      hiddenReason: reason,
    );
  }

  static List<JobCard> filterVisibleJobs({
    required UserModel? provider,
    required List<JobCard> rawJobs,
    DateTime? now,
  }) {
    if (provider == null) return const [];

    debugPrint(
      'PROVIDER_JOB_MATCH_STARTED providerId=${provider.uid} rawCount=${rawJobs.length}',
    );

    final visible = JobVisibilityService.filterVisibleJobsForProvider(
      provider: provider,
      rawJobs: rawJobs,
      now: now,
    );

    for (final job in visible) {
      debugPrint('PROVIDER_JOB_MATCH_SUCCESS jobId=${job.id}');
    }

    debugPrint('PROVIDER_JOB_FILTER_RESULT_COUNT count=${visible.length}');
    return visible;
  }

  /// Provider home feed: every open job in the provider's city, own-area jobs
  /// first and flagged in [ProviderJobBrowseFeed.ownAreaJobIds]. Bidding stays
  /// restricted to own-area jobs (see [JobVisibilityService.canProviderOffer]).
  static ProviderJobBrowseFeed filterBrowsableJobs({
    required UserModel? provider,
    required List<JobCard> rawJobs,
    DateTime? now,
  }) {
    return JobVisibilityService.filterBrowsableJobsForProvider(
      provider: provider,
      rawJobs: rawJobs,
      now: now,
    );
  }

  /// Read-only "jobs in your city" preview for a registered-but-unapproved usta.
  static List<JobCard> previewJobsForPendingProvider({
    required UserModel? provider,
    required List<JobCard> rawJobs,
    DateTime? now,
  }) {
    return JobVisibilityService.previewJobsForPendingProvider(
      provider: provider,
      rawJobs: rawJobs,
      now: now,
    );
  }

  static List<JobCard> filterRecentOpenJobs(
    List<JobCard> rawJobs, {
    DateTime? now,
  }) {
    final anchor = now ?? DateTime.now();
    final filtered = <JobCard>[];

    for (final job in rawJobs) {
      if (!isWithinListingWindow(job, now: anchor)) continue;
      if (!isOpenJobStatus(job.firestoreStatus) && !job.isOpenForOffers)
        continue;
      filtered.add(job);
    }

    filtered.sort(
      (a, b) => resolveListingDate(b).compareTo(resolveListingDate(a)),
    );
    return filtered;
  }

  static List<String> resolveProviderCategories(UserModel provider) {
    return ProviderJobMatchHelpers.getProviderCategoryKeys(provider);
  }

  static String? resolveServiceCity(UserModel provider) {
    return ProviderJobMatchHelpers.getProviderServiceAreas(
          provider,
        ).map((area) => area.city).whereType<String>().firstOrNull ??
        provider.serviceCity ??
        provider.city;
  }

  static List<String> resolveServiceDistricts(UserModel provider) {
    return ProviderJobMatchHelpers.getProviderServiceAreas(
      provider,
    ).map((area) => area.district).whereType<String>().toList(growable: false);
  }

  static bool hasServiceAreaConfigured(UserModel provider) {
    return ProviderJobMatchHelpers.hasServiceAreaConfigured(provider);
  }

  static bool categoryMatches(UserModel provider, JobCard job) {
    return ProviderJobMatchHelpers.doesProviderServeCategory(provider, job);
  }

  static bool locationMatches(UserModel provider, JobCard job) {
    return ProviderJobMatchHelpers.doesProviderCoverJob(provider, job);
  }

  static void logFeedDiagnostics({
    required UserModel? provider,
    required List<JobCard> rawJobs,
    required List<JobCard> visibleJobs,
  }) {
    if (!kDebugMode) return;

    debugPrint('[ProviderFeed] providerUid=${provider?.uid ?? 'null'}');
    debugPrint(
      '[ProviderFeed] providerStatus=${provider?.providerStatus ?? 'null'}',
    );
    debugPrint(
      '[ProviderFeed] providerRole=${provider?.resolvedProviderRoleKey ?? 'null'}',
    );
    debugPrint(
      '[ProviderFeed] canReceiveJobs=${provider?.resolvedCanReceiveJobs}',
    );
    debugPrint(
      '[ProviderFeed] canSubmitOffers=${provider?.resolvedCanSubmitOffers}',
    );
    debugPrint(
      '[ProviderFeed] providerCategories=${provider == null ? 'null' : resolveProviderCategories(provider)}',
    );
    debugPrint(
      '[ProviderFeed] providerDistricts=${provider == null ? 'null' : resolveServiceDistricts(provider)}',
    );
    debugPrint('[ProviderFeed] rawJobCount=${rawJobs.length}');
    debugPrint('[ProviderFeed] visibleJobCount=${visibleJobs.length}');

    if (provider == null) return;

    if (!provider.isApprovedProvider) {
      debugPrint('[ProviderFeed] summary=provider not approved');
      return;
    }

    if (!hasServiceAreaConfigured(provider)) {
      debugPrint('[ProviderFeed] summary=service area missing');
    }

    if (rawJobs.isEmpty) {
      debugPrint('[ProviderFeed] summary=Firestore query returned 0');
      return;
    }

    if (visibleJobs.isNotEmpty) return;

    for (final job in rawJobs.take(5)) {
      final reason = explainHiddenReason(provider, job);
      debugPrint('[ProviderFeed] hiddenReason jobId=${job.id} reason=$reason');
    }
  }

  static String emptyStateMessage({
    required UserModel? provider,
    required List<JobCard> rawJobs,
  }) {
    if (provider == null) return 'Profil yüklenemedi.';
    if (!provider.isApprovedProvider) {
      return 'Onaylı usta hesabı gerekli. Başvurun inceleniyor olabilir.';
    }
    if (provider.isProviderLockedByActiveJob) {
      return 'Aktif işiniz devam ederken yeni ilanlar gizlenir.';
    }
    if (!provider.resolvedCanReceiveJobs || !provider.resolvedCanSubmitOffers) {
      return 'İş alma veya teklif verme iznin henüz açık değil.';
    }
    if (!hasServiceAreaConfigured(provider)) {
      return 'Hizmet bölgen tanımlı değil. Profilden il/ilçe bilgini güncelle.';
    }
    if (rawJobs.isEmpty) {
      return 'Son 7 gün içinde sana uygun açık ilan yok.';
    }
    return 'Şu anda hizmet alanınıza uygun açık ilan bulunmuyor.';
  }

  static List<String> devEmptyStateHints({
    required UserModel? provider,
    required List<JobCard> rawJobs,
  }) {
    return const [];
  }
}

extension _FirstOrNull<E> on Iterable<E> {
  E? get firstOrNull {
    final iterator = this.iterator;
    if (!iterator.moveNext()) return null;
    return iterator.current;
  }
}
