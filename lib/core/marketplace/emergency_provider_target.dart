import '../../models/user_model.dart';

/// Provider selected for emergency notification fan-out.
class EmergencyProviderTarget {
  const EmergencyProviderTarget({
    required this.provider,
    required this.categoryMatch,
    required this.relevanceScore,
  });

  final UserModel provider;
  final bool categoryMatch;
  final int relevanceScore;
}
