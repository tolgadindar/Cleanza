import 'package:flutter/foundation.dart';

import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../../utils/turkish_cities.dart';
import 'job_kind.dart';
import 'job_status_mapper.dart';

/// Result of provider ↔ job visibility check.
class ProviderJobMatchResult {
  const ProviderJobMatchResult({required this.visible, this.hiddenReason});

  final bool visible;
  final String? hiddenReason;
}

/// Central matching for provider job feed visibility and offer eligibility.
class ProviderJobMatcher {
  ProviderJobMatcher._();

  static const int listingWindowDays = 7;

  static const openJobStatuses = {
    'open',
    'pending',
    'waiting_offers',
    'offer_received',
    'offer_submitted',
    'pending_offers',
    'published',
  };

  static DateTime listingCutoff({DateTime? now}) {
    final anchor = now ?? DateTime.now();
    return anchor.subtract(const Duration(days: listingWindowDays));
  }

  static DateTime resolveListingDate(JobCard job) {
    return job.createdAt;
  }

  static int listingAgeDays(JobCard job, {DateTime? now}) {
    final anchor = now ?? DateTime.now();
    return anchor.difference(resolveListingDate(job)).inDays;
  }

  static bool isWithinListingWindow(JobCard job, {DateTime? now}) {
    return !resolveListingDate(job).isBefore(listingCutoff(now: now));
  }

  static bool isOpenJobStatus(String? raw) {
    final normalized = raw?.trim().toLowerCase() ?? '';
    if (normalized.isEmpty) return true;
    return openJobStatuses.contains(normalized);
  }

  static bool canProviderSeeJob(UserModel provider, JobCard job) {
    return explainHiddenReason(provider, job) == null;
  }

  /// Returns null when the provider may see the job; otherwise a short reason code/message.
  static String? explainHiddenReason(UserModel provider, JobCard job) {
    if (!provider.isProviderRole) {
      return 'provider role missing';
    }

    if (!provider.isApprovedProvider) {
      return 'provider not approved (providerStatus=${provider.providerStatus})';
    }

    if (!provider.resolvedCanReceiveJobs) {
      return 'canReceiveJobs is false';
    }

    if (!provider.resolvedCanSubmitOffers) {
      return 'canSubmitOffers is false';
    }

    if (!job.isOpenForOffers) {
      return 'job not open (status=${job.firestoreStatus}, offerStatus=${job.offerStatus})';
    }

    if (job.firestoreStatus == JobStatusValue.pendingPhoneVerification) {
      return 'pending_phone_verification';
    }

    if (!isWithinListingWindow(job)) {
      return 'older_than_7_days';
    }

    if (!categoryMatches(provider, job)) {
      return 'category mismatch (job=${job.category}, provider=${resolveProviderCategories(provider)})';
    }

    if (!hasServiceAreaConfigured(provider)) {
      return 'service area missing — configure city/district or serviceAreas';
    }

    if (!locationMatches(provider, job)) {
      return 'location mismatch (job=${job.district}/${job.city}, provider districts=${resolveServiceDistricts(provider)} city=${resolveServiceCity(provider)})';
    }

    if (!_isEmergencyJob(job) &&
        !_isDiscoveryJob(job) &&
        !provider.resolvedCanReceiveScheduledJobs) {
      return 'scheduled jobs locked (canReceiveScheduledJobs=false)';
    }

    return null;
  }

  static ProviderJobMatchResult evaluate(UserModel provider, JobCard job) {
    final reason = explainHiddenReason(provider, job);
    return ProviderJobMatchResult(visible: reason == null, hiddenReason: reason);
  }

  static List<JobCard> filterVisibleJobs({
    required UserModel? provider,
    required List<JobCard> rawJobs,
    DateTime? now,
  }) {
    if (provider == null) return const [];
    final recentJobs = filterRecentOpenJobs(rawJobs, now: now);
    return recentJobs
        .where((job) => canProviderSeeJob(provider, job))
        .toList(growable: false);
  }

  static List<JobCard> filterRecentOpenJobs(List<JobCard> rawJobs, {DateTime? now}) {
    final anchor = now ?? DateTime.now();
    final cutoff = listingCutoff(now: anchor);

    if (kDebugMode) {
      debugPrint('[ProviderFeed] now=$anchor');
      debugPrint('[ProviderFeed] sevenDaysAgo=$cutoff');
    }

    final filtered = <JobCard>[];
    for (final job in rawJobs) {
      final listingDate = resolveListingDate(job);
      final ageDays = listingAgeDays(job, now: anchor);
      if (!isWithinListingWindow(job, now: anchor)) {
        if (kDebugMode) {
          debugPrint('[ProviderFeed] jobId=${job.id} createdAt=$listingDate ageDays=$ageDays hiddenReason=older_than_7_days');
        }
        continue;
      }
      if (JobStatusMapper.isTerminal(job.firestoreStatus, job: job)) {
        continue;
      }
      if (!job.isOpenForOffers || !isOpenJobStatus(job.firestoreStatus)) {
        continue;
      }
      filtered.add(job);
    }

    filtered.sort((a, b) => resolveListingDate(b).compareTo(resolveListingDate(a)));
    return filtered;
  }

  static List<String> resolveProviderCategories(UserModel provider) {
    final values = <String>{
      ...?(provider.serviceCategories?.map(_normalizeToken)),
      ...?_parseLegacyList(provider.legacyCategories),
      ...?_parseLegacyList(provider.legacyServiceTypes),
      if (provider.primaryCategory != null)
        _normalizeToken(provider.primaryCategory!),
      if (provider.profession != null) _normalizeToken(provider.profession!),
    }..removeWhere((value) => value.isEmpty);
    return values.toList(growable: false);
  }

  static String? resolveServiceCity(UserModel provider) {
    final candidates = [
      provider.serviceCity,
      provider.city,
      ...?_parseLegacyList(provider.legacyCities),
    ];
    for (final value in candidates) {
      if (value == null || value.trim().isEmpty) continue;
      return TurkishCities.normalizeCity(value.trim()) ?? value.trim();
    }
    return null;
  }

  static List<String> resolveServiceDistricts(UserModel provider) {
    final city = resolveServiceCity(provider);
    final districts = <String>{};

    void addDistricts(Iterable<String>? source) {
      if (source == null) return;
      for (final raw in source) {
        final normalized = city == null
            ? raw.trim()
            : TurkishCities.normalizeDistrict(city, raw.trim()) ?? raw.trim();
        if (normalized.isNotEmpty) districts.add(normalized.toLowerCase());
      }
    }

    addDistricts(provider.serviceDistricts);
    addDistricts(provider.legacyApprovedDistricts);
    addDistricts(provider.legacyDistricts);
    if (provider.district != null && provider.district!.trim().isNotEmpty) {
      addDistricts([provider.district!]);
    }

    if (districts.isEmpty && provider.serviceAreas != null) {
      for (final area in provider.serviceAreas!) {
        final token = area.trim().toLowerCase();
        if (token.isNotEmpty) districts.add(token);
      }
    }

    return districts.toList(growable: false);
  }

  static bool hasServiceAreaConfigured(UserModel provider) {
    if (resolveServiceCity(provider) != null) {
      return true;
    }
    if (provider.serviceAreas != null && provider.serviceAreas!.isNotEmpty) {
      return true;
    }
    if (resolveServiceDistricts(provider).isNotEmpty) {
      return true;
    }
    return false;
  }

  static bool categoryMatches(UserModel provider, JobCard job) {
    final jobCategory = _normalizeCategory(job.category);
    if (jobCategory.isEmpty) return false;

    final providerCategories = resolveProviderCategories(provider);
    if (providerCategories.isEmpty) {
      return false;
    }

    for (final category in providerCategories) {
      if (category == jobCategory) return true;
      if (category.contains(jobCategory) || jobCategory.contains(category)) {
        return true;
      }
    }
    return false;
  }

  static bool locationMatches(UserModel provider, JobCard job) {
    final jobCity = _normalizeCity(job.city);
    final jobDistrict = _normalizeDistrict(jobCity, job.district);
    final providerCity = _normalizeCity(resolveServiceCity(provider));
    final providerDistricts = resolveServiceDistricts(provider);

    if (provider.serviceAreas != null && provider.serviceAreas!.isNotEmpty) {
      final cityOk = jobCity == null ||
          jobCity.isEmpty ||
          provider.serviceAreas!.any(
            (area) => area.toLowerCase().contains(jobCity),
          );
      final districtOk = jobDistrict == null ||
          jobDistrict.isEmpty ||
          provider.serviceAreas!.any(
            (area) => area.toLowerCase().contains(jobDistrict),
          );
      return cityOk && districtOk;
    }

    if (providerCity != null &&
        providerCity.isNotEmpty &&
        jobCity != null &&
        jobCity.isNotEmpty &&
        providerCity != jobCity) {
      return false;
    }

    if (providerDistricts.isNotEmpty) {
      if (jobDistrict == null || jobDistrict.isEmpty) return false;
      return providerDistricts.contains(jobDistrict);
    }

    return provider.servesJobLocation(city: job.city, district: job.district);
  }

  static void logFeedDiagnostics({
    required UserModel? provider,
    required List<JobCard> rawJobs,
    required List<JobCard> visibleJobs,
  }) {
    if (!kDebugMode) return;

    debugPrint('[ProviderFeed] providerUid=${provider?.uid ?? 'null'}');
    debugPrint('[ProviderFeed] providerStatus=${provider?.providerStatus ?? 'null'}');
    debugPrint('[ProviderFeed] canReceiveJobs=${provider?.resolvedCanReceiveJobs}');
    debugPrint('[ProviderFeed] canSubmitOffers=${provider?.resolvedCanSubmitOffers}');
    debugPrint('[ProviderFeed] providerCategories=${provider == null ? 'null' : resolveProviderCategories(provider)}');
    debugPrint('[ProviderFeed] providerDistricts=${provider == null ? 'null' : resolveServiceDistricts(provider)}');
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
    if (!provider.resolvedCanReceiveJobs || !provider.resolvedCanSubmitOffers) {
      return 'İş alma veya teklif verme iznin henüz açık değil.';
    }
    if (!hasServiceAreaConfigured(provider)) {
      return 'Hizmet bölgen tanımlı değil. Profilden il/ilçe bilgini güncelle.';
    }
    if (rawJobs.isEmpty) {
      return 'Son 7 gün içinde sana uygun açık ilan yok.';
    }
    final recent = filterRecentOpenJobs(rawJobs);
    if (recent.isEmpty) {
      return 'Son 7 gün içinde sana uygun açık ilan yok.';
    }
    return 'Son 7 gün içinde sana uygun açık ilan yok.';
  }

  static List<String> devEmptyStateHints({
    required UserModel? provider,
    required List<JobCard> rawJobs,
  }) {
    if (!kDebugMode || provider == null) return const [];

    final hints = <String>[];
    if (!provider.isApprovedProvider) hints.add('provider not approved');
    if (!provider.resolvedCanReceiveJobs) hints.add('canReceiveJobs=false');
    if (!provider.resolvedCanSubmitOffers) hints.add('canSubmitOffers=false');
    if (!hasServiceAreaConfigured(provider)) hints.add('service area missing');
    if (rawJobs.isEmpty) {
      hints.add('Firestore query returned 0');
    } else if (filterVisibleJobs(provider: provider, rawJobs: rawJobs).isEmpty) {
      hints.add('category/location mismatch on ${rawJobs.length} loaded jobs');
    }
    return hints;
  }

  static bool _isEmergencyJob(JobCard job) {
    return JobKind.isEmergency(job);
  }

  static bool _isDiscoveryJob(JobCard job) {
    return job.jobType == JobType.kesif || job.physicalDiscoveryRequested;
  }

  static Iterable<String>? _parseLegacyList(List<String>? values) {
    if (values == null || values.isEmpty) return null;
    return values.map(_normalizeToken).where((value) => value.isNotEmpty);
  }

  static String _normalizeCategory(String value) => value.trim().toLowerCase();

  static String _normalizeToken(String value) => value.trim().toLowerCase();

  static String? _normalizeCity(String? value) {
    if (value == null || value.trim().isEmpty) return null;
    return (TurkishCities.normalizeCity(value.trim()) ?? value.trim()).toLowerCase();
  }

  static String? _normalizeDistrict(String? city, String? district) {
    if (district == null || district.trim().isEmpty) return null;
    final normalized = city == null
        ? district.trim()
        : TurkishCities.normalizeDistrict(city, district.trim()) ?? district.trim();
    return normalized.toLowerCase();
  }
}
