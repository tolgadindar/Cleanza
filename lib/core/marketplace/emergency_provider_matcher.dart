import '../../models/job_card.dart';
import '../../models/user_model.dart';
import 'provider_job_matcher.dart';
import 'provider_permission_resolver.dart';

/// Category + location aware emergency provider targeting.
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

  static List<UserModel> filterMatchingProviders(
    List<UserModel> providers, {
    required String category,
    String? city,
    String? district,
  }) {
    final job = probeJob(category: category, city: city, district: district);

    final matched = providers.where((provider) {
      if (!provider.isApprovedProvider) return false;
      if (!ProviderJobMatcher.hasServiceAreaConfigured(provider)) return false;
      if (!ProviderJobMatcher.categoryMatches(provider, job)) return false;
      if (!ProviderJobMatcher.locationMatches(provider, job)) return false;
      return true;
    }).toList();

    matched.sort((a, b) => _priorityScore(b).compareTo(_priorityScore(a)));
    return matched;
  }

  static int _priorityScore(UserModel provider) {
    var score = 0;
    if (ProviderPermissionResolver.canHandleEmergency(provider)) score += 3;
    if (provider.resolvedCanReceiveEmergencyJobs) score += 2;
    if (provider.resolvedProviderTier == ProviderTier.emergency) score += 1;
    return score;
  }
}
