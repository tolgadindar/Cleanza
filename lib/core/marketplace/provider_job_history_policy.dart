import '../../models/job_card.dart';

/// Read-only projection rules for a provider's completed-work history.
class ProviderJobHistoryPolicy {
  ProviderJobHistoryPolicy._();

  static bool isCompleted(JobCard job) {
    return job.status == JobStatus.completed ||
        job.paymentStage == PaymentStage.released;
  }

  static List<JobCard> completedOnly(Iterable<JobCard> jobs) {
    final result = jobs.where(isCompleted).toList();
    result.sort((a, b) {
      final aDate = a.completedDate ?? a.updatedAt ?? a.createdAt;
      final bDate = b.completedDate ?? b.updatedAt ?? b.createdAt;
      return bDate.compareTo(aDate);
    });
    return result;
  }
}
