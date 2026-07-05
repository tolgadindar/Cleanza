import '../../models/job_card.dart';
import '../../models/user_model.dart';
import 'emergency_provider_target.dart';
import 'provider_job_matcher.dart';
import 'provider_permission_resolver.dart';

/// Location-aware emergency provider targeting.
/// Category match increases relevance but is not required for notification.
class EmergencyProviderMatcher {
  EmergencyProviderMatcher._();

  static JobCard probeJob({
    required String category,
    String? city,
    String? district,
  }) {
    final locationParts = [district, city]
        .whereType<String>()
        .map((part) => part.trim())
        .where((part) => part.isNotEmpty)
        .toList();

    return JobCard(
      id: 'emergency_probe',
      customerId: 'probe',
      title: 'Acil',
      description: '',
      category: category,
      location: locationParts.isNotEmpty ? locationParts.join(', ') : 'Bölge',
      city: city,
      district: district,
      createdAt: DateTime.now(),
      urgency: JobUrgency.hemen,
    );
  }

  static List<EmergencyProviderTarget> selectEmergencyTargets(
    List<UserModel> providers, {
    required String category,
    String? city,
    String? district,
  }) {
    final job = probeJob(category: category, city: city, district: district);

    final areaTargets = _collectTargets(
      providers,
      job: job,
      requireLocationMatch: true,
    );
    if (areaTargets.isNotEmpty) return areaTargets;

    return _collectTargets(
      providers,
      job: job,
      requireLocationMatch: false,
    );
  }

  static List<EmergencyProviderTarget> _collectTargets(
    List<UserModel> providers, {
    required JobCard job,
    required bool requireLocationMatch,
  }) {
    final targets = <EmergencyProviderTarget>[];
    for (final provider in providers) {
      if (!_isEligibleEmergencyProvider(provider)) continue;
      if (requireLocationMatch) {
        if (!ProviderJobMatcher.hasServiceAreaConfigured(provider)) continue;
        if (!ProviderJobMatcher.locationMatches(provider, job)) continue;
      }

      final categoryMatch = ProviderJobMatcher.categoryMatches(provider, job);
      targets.add(
        EmergencyProviderTarget(
          provider: provider,
          categoryMatch: categoryMatch,
          relevanceScore: _relevanceScore(provider, categoryMatch: categoryMatch),
        ),
      );
    }

    targets.sort((a, b) => b.relevanceScore.compareTo(a.relevanceScore));
    return targets;
  }

  /// Backward-compatible helper returning providers sorted by relevance.
  static List<UserModel> filterMatchingProviders(
    List<UserModel> providers, {
    required String category,
    String? city,
    String? district,
  }) {
    return selectEmergencyTargets(
      providers,
      category: category,
      city: city,
      district: district,
    ).map((target) => target.provider).toList();
  }

  static bool _isEligibleEmergencyProvider(UserModel provider) {
    if (!provider.isApprovedProvider) return false;
    if (provider.providerStatus == 'suspended') return false;
    if (!provider.resolvedCanReceiveJobs) return false;
    return true;
  }

  static int _relevanceScore(UserModel provider, {required bool categoryMatch}) {
    var score = 0;
    if (categoryMatch) score += 10;
    if (ProviderPermissionResolver.canHandleEmergency(provider)) score += 3;
    if (provider.resolvedCanReceiveEmergencyJobs) score += 2;
    if (provider.resolvedProviderTier == ProviderTier.emergency) score += 1;
    return score;
  }
}
