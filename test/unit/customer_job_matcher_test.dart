import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/customer_job_matcher.dart';
import 'package:cleanza/models/job_card.dart';

JobCard _job({required DateTime createdAt}) {
  return JobCard(
    id: 'j1',
    customerId: 'c1',
    title: 'Test',
    description: 'Test',
    category: 'Elektrik',
    location: 'Konak, İzmir',
    createdAt: createdAt,
  );
}

void main() {
  final now = DateTime(2026, 6, 24, 12);

  group('CustomerJobMatcher', () {
    test('active window includes jobs from last 7 days', () {
      final active = CustomerJobMatcher.filterActiveJobs(
        [
          _job(createdAt: now.subtract(const Duration(days: 2))),
          _job(createdAt: now.subtract(const Duration(days: 8))),
        ],
        now: now,
      );

      expect(active.length, 1);
    });

    test('expired window includes jobs older than 7 days', () {
      final expired = CustomerJobMatcher.filterExpiredJobs(
        [
          _job(createdAt: now.subtract(const Duration(days: 2))),
          _job(createdAt: now.subtract(const Duration(days: 8))),
        ],
        now: now,
      );

      expect(expired.length, 1);
    });

    test('formatTimeAgo returns Turkish text', () {
      expect(
        CustomerJobMatcher.formatTimeAgo(DateTime.now().subtract(const Duration(hours: 2))),
        '2 saat önce',
      );
    });
  });
}
