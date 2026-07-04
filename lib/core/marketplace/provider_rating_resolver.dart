import '../../models/user_model.dart';

/// Resolved star rating for customer-facing provider cards.
class ProviderRatingView {
  const ProviderRatingView({
    required this.average,
    required this.reviewCount,
    required this.isNewProvider,
    this.sublabel,
  });

  final double average;
  final int reviewCount;
  final bool isNewProvider;
  final String? sublabel;
}

class ProviderRatingResolver {
  ProviderRatingResolver._();

  static const double defaultRating = 5.0;

  static ProviderRatingView resolve(UserModel provider) {
    final reviewCount = _reviewCount(provider);
    final average = _averageRating(provider);
    final isNew = reviewCount <= 0;

    return ProviderRatingView(
      average: average,
      reviewCount: reviewCount,
      isNewProvider: isNew,
      sublabel: isNew ? 'Yeni usta' : null,
    );
  }

  static double _averageRating(UserModel provider) {
    final raw = provider.rating;
    if (raw == null || raw.isNaN || raw <= 0) {
      return defaultRating;
    }
    if (raw > 5) return 5.0;
    return raw;
  }

  static int _reviewCount(UserModel provider) {
    final totalJobs = provider.totalJobs;
    if (totalJobs != null && totalJobs > 0) {
      return totalJobs;
    }
    return 0;
  }

  /// Formats rating for Turkish UI, e.g. 5,0
  static String formatScore(double average) {
    return average.toStringAsFixed(1).replaceAll('.', ',');
  }
}
