import '../models/job_card.dart';
import '../models/user_model.dart';
import '../core/marketplace/job_visibility_service.dart';
import '../core/marketplace/provider_job_matcher.dart';

/// Basit usta skorlama motoru (MVP)
class MatchingService {
  const MatchingService();

  static String normalizeCategory(String value) =>
      value.trim().toLowerCase();

  static bool categoryMatches(UserModel provider, JobCard job) {
    return ProviderJobMatcher.categoryMatches(provider, job);
  }

  bool isEmergencyJob(JobCard job) {
    return job.isUrgent || job.urgency == JobUrgency.hemen;
  }

  bool isDiscoveryJob(JobCard job) {
    return job.jobType == JobType.kesif || job.physicalDiscoveryRequested;
  }

  bool isScheduledJob(JobCard job) {
    return !isEmergencyJob(job) && !isDiscoveryJob(job);
  }

  bool canProviderMatchJob(UserModel provider, JobCard job) {
    return JobVisibilityService.canProviderSeeJob(provider, job);
  }

  String? explainProviderJobMismatch(UserModel provider, JobCard job) {
    return JobVisibilityService.explainProviderRejection(provider, job);
  }

  double scoreProvider({
    required UserModel provider,
    required JobCard job,
  }) {
    if (!canProviderMatchJob(provider, job)) return 0;

    double score = 0;
    score += _branchScore(provider, job) * 0.30;
    score += _locationScore(provider, job) * 0.20;
    score += _speedScore(provider) * 0.15;
    score += _qualityScore(provider) * 0.25;
    score += ((provider.performanceScore ?? 50) / 100) * 0.10;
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
    final categories = ProviderJobMatcher.resolveProviderCategories(provider);
    if (categories.isEmpty) return 0.5;
    final matchesCategory = categoryMatches(provider, job);
    final matchesSub = provider.subSkills?.any((s) => s == job.subCategory) ?? false;
    return (matchesCategory ? 0.7 : 0.2) + (matchesSub ? 0.3 : 0);
  }

  double _locationScore(UserModel provider, JobCard job) {
    if (!ProviderJobMatcher.locationMatches(provider, job)) return 0.0;
    return 1.0;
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
