import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/marketplace/customer_review_prompt_policy.dart';
import 'package:cleanza/models/job_card.dart';

JobCard _job({
  required String id,
  required JobStatus status,
  required DateTime createdAt,
  String? providerId = 'provider-1',
}) {
  return JobCard(
    id: id,
    customerId: 'customer-1',
    title: 'Test işi',
    description: 'Test',
    category: 'Temizlik',
    status: status,
    priority: JobPriority.normal,
    jobType: JobType.onarim,
    urgency: JobUrgency.planli,
    materialStatus: MaterialStatus.malzemesiz,
    equipmentNeed: EquipmentNeed.gereksiz,
    paymentStatus: PaymentStatus.odemeAlinmadi,
    paymentStage: PaymentStage.inProgress,
    riskTags: const [],
    location: 'İzmir',
    providerId: providerId,
    createdAt: createdAt,
  );
}

void main() {
  test('returns newest completed job that has not been reviewed', () {
    final older = _job(
      id: 'older',
      status: JobStatus.completed,
      createdAt: DateTime(2026, 10, 1),
    );
    final newer = _job(
      id: 'newer',
      status: JobStatus.completed,
      createdAt: DateTime(2026, 10, 2),
    );

    final result = CustomerReviewPromptPolicy.newestUnreviewed(
      jobs: [older, newer],
      reviewedJobIds: {'newer'},
    );

    expect(result?.id, 'older');
  });

  test('ignores unfinished jobs and jobs without a provider', () {
    final result = CustomerReviewPromptPolicy.newestUnreviewed(
      jobs: [
        _job(
          id: 'open',
          status: JobStatus.pending,
          createdAt: DateTime(2026, 10, 2),
        ),
        _job(
          id: 'no-provider',
          status: JobStatus.completed,
          createdAt: DateTime(2026, 10, 3),
          providerId: null,
        ),
      ],
      reviewedJobIds: const {},
    );

    expect(result, isNull);
  });
}
