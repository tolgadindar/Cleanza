import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/provider_rating_resolver.dart';
import 'package:cleanza/models/user_model.dart';

void main() {
  group('ProviderRatingResolver', () {
    test('defaults to 5.0 for new provider without rating', () {
      final rating = ProviderRatingResolver.resolve(
        UserModel(
          uid: 'p1',
          email: 'p@test.com',
          userType: 'provider',
          createdAt: DateTime(2024),
        ),
      );

      expect(rating.average, 5.0);
      expect(rating.reviewCount, 0);
      expect(rating.isNewProvider, isTrue);
      expect(rating.sublabel, 'Yeni usta');
    });

    test('uses stored rating when available', () {
      final rating = ProviderRatingResolver.resolve(
        UserModel(
          uid: 'p1',
          email: 'p@test.com',
          userType: 'provider',
          rating: 4.6,
          reviewCount: 12,
          createdAt: DateTime(2024),
        ),
      );

      expect(rating.average, 4.6);
      expect(rating.reviewCount, 12);
      expect(rating.isNewProvider, isFalse);
      expect(rating.sublabel, isNull);
    });

    test('completed jobs alone do not count as reviews (regression: '
        'previously showed totalJobs instead of the real review count)', () {
      final rating = ProviderRatingResolver.resolve(
        UserModel(
          uid: 'p1',
          email: 'p@test.com',
          userType: 'provider',
          rating: 4.6,
          totalJobs: 50,
          createdAt: DateTime(2024),
        ),
      );

      expect(rating.reviewCount, 0);
      expect(rating.isNewProvider, isTrue);
    });

    test('formats Turkish decimal score', () {
      expect(ProviderRatingResolver.formatScore(5.0), '5,0');
      expect(ProviderRatingResolver.formatScore(4.8), '4,8');
    });
  });
}
