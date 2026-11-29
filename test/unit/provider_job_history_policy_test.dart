import 'package:cleanza/core/marketplace/provider_job_history_policy.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:flutter_test/flutter_test.dart';

JobCard _job({
  required String id,
  required JobStatus status,
  PaymentStage paymentStage = PaymentStage.inProgress,
  DateTime? completedDate,
}) {
  return JobCard(
    id: id,
    customerId: 'customer',
    providerId: 'provider',
    title: id,
    description: 'Test işi',
    category: 'temizlik',
    status: status,
    priority: JobPriority.normal,
    jobType: JobType.onarim,
    urgency: JobUrgency.planli,
    materialStatus: MaterialStatus.malzemesiz,
    equipmentNeed: EquipmentNeed.gereksiz,
    paymentStatus: PaymentStatus.odemeAlinmadi,
    paymentStage: paymentStage,
    riskTags: const [],
    location: 'İzmir',
    createdAt: DateTime(2026, 1, 1),
    completedDate: completedDate,
  );
}

void main() {
  test('keeps only completed and legacy released jobs', () {
    final result = ProviderJobHistoryPolicy.completedOnly([
      _job(id: 'active', status: JobStatus.active),
      _job(id: 'completed', status: JobStatus.completed),
      _job(
        id: 'legacy-released',
        status: JobStatus.inProgress,
        paymentStage: PaymentStage.released,
      ),
      _job(id: 'cancelled', status: JobStatus.cancelled),
    ]);

    expect(
      result.map((job) => job.id),
      containsAll(['completed', 'legacy-released']),
    );
    expect(result, hasLength(2));
  });

  test('sorts newest completed work first', () {
    final result = ProviderJobHistoryPolicy.completedOnly([
      _job(
        id: 'older',
        status: JobStatus.completed,
        completedDate: DateTime(2026, 1, 1),
      ),
      _job(
        id: 'newer',
        status: JobStatus.completed,
        completedDate: DateTime(2026, 2, 1),
      ),
    ]);

    expect(result.map((job) => job.id).toList(), ['newer', 'older']);
  });
}
