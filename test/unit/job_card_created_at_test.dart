import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/models/job_card.dart';

Map<String, dynamic> _minimalMap(Map<String, dynamic> overrides) {
  return {
    'id': 'job-1',
    'customerId': 'customer-1',
    'category': 'Elektrik',
    'description': 'Açıklama en az otuz karakter olmalıdır test.',
    'city': 'İzmir',
    'district': 'Konak',
    'status': 'waiting_offers',
    'paymentStatus': 'not_paid',
    ...overrides,
  };
}

void main() {
  group('JobCard.fromMap createdAt fallback', () {
    test('uses createdAt directly when present', () {
      final createdAt = DateTime(2026, 1, 1, 10);
      final job = JobCard.fromMap(_minimalMap({'createdAt': createdAt}));
      expect(job.createdAt, createdAt);
    });

    test(
      'falls back to publishedAt instead of "now" when createdAt is missing '
      '(regression: live provider feed showed an old "Phase 05" test job as '
      '"Az önce" because the fallback fabricated a fresh timestamp)',
      () {
        final publishedAt = DateTime(2026, 1, 1, 9);
        final job = JobCard.fromMap(
          _minimalMap({'publishedAt': publishedAt}),
        );
        expect(job.createdAt, publishedAt);
      },
    );

    test('falls back to updatedAt when createdAt and publishedAt are missing', () {
      final updatedAt = DateTime(2026, 1, 1, 8);
      final job = JobCard.fromMap(_minimalMap({'updatedAt': updatedAt}));
      expect(job.createdAt, updatedAt);
    });

    test('falls back to now only when no timestamp field exists at all', () {
      final before = DateTime.now();
      final job = JobCard.fromMap(_minimalMap({}));
      final after = DateTime.now();
      expect(
        job.createdAt.isAfter(before.subtract(const Duration(seconds: 1))),
        isTrue,
      );
      expect(
        job.createdAt.isBefore(after.add(const Duration(seconds: 1))),
        isTrue,
      );
    });
  });
}
