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

  bool isEmergencyJob(JobCard job) {
    return job.isUrgent ||
        job.jobType == JobType.ariza ||
        job.urgency == JobUrgency.hemen;
  }

  bool isDiscoveryJob(JobCard job) {
    return job.jobType == JobType.kesif || job.physicalDiscoveryRequested;
  }

  bool isScheduledJob(JobCard job) {
    return !isEmergencyJob(job) && !isDiscoveryJob(job);
  }

  /// Onaylı usta + kategori + bölge + iş türü izinleri.
  bool canProviderMatchJob(UserModel provider, JobCard job) {
    if (!provider.isApprovedProvider) return false;

    if (provider.serviceCategories == null ||
        provider.serviceCategories!.isEmpty ||
        !provider.serviceCategories!.contains(job.category)) {
      return false;
    }

    if (!provider.servesJobLocation(city: job.city, district: job.district)) {
      return false;
    }

    if (isEmergencyJob(job)) {
      return provider.resolvedCanReceiveEmergencyJobs;
    }
    if (isDiscoveryJob(job)) {
      return provider.resolvedCanDoDiscovery;
    }
    return provider.resolvedCanBid && provider.resolvedCanReceiveScheduledJobs;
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
      return 0.5; // veri yoksa orta değer
    }
    final matchesCategory = provider.serviceCategories!.contains(job.category);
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
    // 1-5 arası rating'i 0-1 aralığına getir
    return (rating / 5).clamp(0.0, 1.0);
  }
}
