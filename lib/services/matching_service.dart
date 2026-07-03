import '../models/job_card.dart';
import '../models/user_model.dart';

/// Basit usta skorlama motoru (MVP)
/// Ağırlıklar:
/// - Branş & iş türü uyumu: %30
/// - Lokasyon uygunluğu: %20
/// - Hız (ortalama dönüş): %15
/// - Kalite (puan / şikayet): %25
/// - Güven (iptal geçmişi vb.): %10 (şimdilik sadece performans skorunu kullanıyoruz)
class MatchingService {
  const MatchingService();

  static String normalizeCategory(String value) =>
      value.trim().toLowerCase();

  static bool categoryMatches(UserModel provider, JobCard job) {
    final jobCategory = normalizeCategory(job.category);
    if (jobCategory.isEmpty) return false;

    final providerCategories = <String>{
      ...?(provider.serviceCategories?.map(normalizeCategory)),
      if (provider.primaryCategory != null)
        normalizeCategory(provider.primaryCategory!),
    }..removeWhere((value) => value.isEmpty);

    return providerCategories.contains(jobCategory);
  }

  /// Acil iş: yalnızca gerçek acil bayraklar. JobType.ariza normal onarım işleridir.
  bool isEmergencyJob(JobCard job) {
    return job.isUrgent || job.urgency == JobUrgency.hemen;
  }

  bool isDiscoveryJob(JobCard job) {
    return job.jobType == JobType.kesif || job.physicalDiscoveryRequested;
  }

  bool isScheduledJob(JobCard job) {
    return !isEmergencyJob(job) && !isDiscoveryJob(job);
  }

  /// Onaylı usta + kategori + bölge + iş türü izinleri.
  bool canProviderMatchJob(UserModel provider, JobCard job) {
    return explainProviderJobMismatch(provider, job) == null;
  }

  /// Returns null when provider can see/bid on the job; otherwise human-readable reason.
  String? explainProviderJobMismatch(UserModel provider, JobCard job) {
    if (!provider.isApprovedProvider) {
      return 'provider not approved (providerStatus=${provider.providerStatus}, isProviderApproved=${provider.isProviderApproved})';
    }

    if (!provider.resolvedCanBid) {
      return 'provider canBid is false';
    }

    if (!job.isOpenForOffers) {
      return 'job is not open for offers (status=${job.status.name}, offerStatus=${job.offerStatus})';
    }

    if (!categoryMatches(provider, job)) {
      return 'category mismatch (job=${job.category}, provider categories=${provider.serviceCategories}, primary=${provider.primaryCategory})';
    }

    if (provider.serviceCity == null || provider.serviceCity!.trim().isEmpty) {
      return 'provider serviceCity not configured';
    }

    if (!provider.servesJobLocation(city: job.city, district: job.district)) {
      return 'location mismatch (job city=${job.city} district=${job.district}, provider city=${provider.serviceCity} districts=${provider.serviceDistricts})';
    }

    if (isEmergencyJob(job) && !provider.resolvedCanReceiveEmergencyJobs) {
      return 'emergency job requires canReceiveEmergencyJobs';
    }
    if (isDiscoveryJob(job) && !provider.resolvedCanDoDiscovery) {
      return 'discovery job requires canDoDiscovery';
    }
    if (!isEmergencyJob(job) &&
        !isDiscoveryJob(job) &&
        (!provider.resolvedCanBid || !provider.resolvedCanReceiveScheduledJobs)) {
      return 'scheduled job requires canBid and canReceiveScheduledJobs';
    }

    return null;
  }

  double scoreProvider({
    required UserModel provider,
    required JobCard job,
  }) {
    if (!canProviderMatchJob(provider, job)) return 0;

    double score = 0;

    // 1) Branş & iş türü uyumu (%30)
    final branchMatch = _branchScore(provider, job);
    score += branchMatch * 0.30;

    // 2) Lokasyon uygunluğu (%20) - basit şehir/equal kontrolü
    final locationMatch = _locationScore(provider, job);
    score += locationMatch * 0.20;

    // 3) Hız (%15) - avgResponseMinutes düşükse yüksek skor
    final speedScore = _speedScore(provider);
    score += speedScore * 0.15;

    // 4) Kalite (%25) - rating
    final qualityScore = _qualityScore(provider);
    score += qualityScore * 0.25;

    // 5) Güven (%10) - performans skoru kullanılıyor
    final trustScore = (provider.performanceScore ?? 50) / 100;
    score += trustScore * 0.10;

    return double.parse(score.toStringAsFixed(3));
  }

  List<UserModel> sortProviders(List<UserModel> providers, JobCard job) {
    final eligible = providers.where((p) => canProviderMatchJob(p, job)).toList();
    final scored = eligible
        .map((p) => MapEntry(p, scoreProvider(provider: p, job: job)))
        .toList();
    scored.sort((a, b) => b.value.compareTo(a.value));
    return scored.map((e) => e.key).toList();
  }

  double _branchScore(UserModel provider, JobCard job) {
    if (provider.serviceCategories == null || provider.serviceCategories!.isEmpty) {
      return 0.5;
    }
    final matchesCategory = categoryMatches(provider, job);
    final matchesSub = provider.subSkills?.any((s) => s == job.subCategory) ?? false;
    return (matchesCategory ? 0.7 : 0.2) + (matchesSub ? 0.3 : 0);
  }

  double _locationScore(UserModel provider, JobCard job) {
    if (provider.serviceDistricts != null && provider.serviceDistricts!.isNotEmpty) {
      if (!provider.servesJobLocation(city: job.city, district: job.district)) {
        return 0.0;
      }
      return 1.0;
    }

    if (provider.serviceAreas != null && provider.serviceAreas!.isNotEmpty) {
      final cityMatch = job.city != null &&
          provider.serviceAreas!.any((area) => area.toLowerCase().contains(job.city!.toLowerCase()));
      final districtMatch = job.district != null &&
          provider.serviceAreas!.any((area) => area.toLowerCase().contains(job.district!.toLowerCase()));
      if (cityMatch && districtMatch) return 1.0;
      if (cityMatch || districtMatch) return 0.7;
    }
    return 0.4;
  }

  double _speedScore(UserModel provider) {
    final avg = provider.avgResponseMinutes ?? 60;
    if (avg <= 10) return 1.0;
    if (avg <= 30) return 0.8;
    if (avg <= 60) return 0.6;
    return 0.4;
  }

  double _qualityScore(UserModel provider) {
    final rating = provider.rating ?? 4.0;
    return (rating / 5).clamp(0.0, 1.0);
  }
}
