import '../../models/job_card.dart';

/// Selects the one completed job that should be promoted for customer review.
///
/// The server remains authoritative for submission eligibility and duplicate
/// protection. This policy only controls the customer-home prompt.
class CustomerReviewPromptPolicy {
  CustomerReviewPromptPolicy._();

  static JobCard? newestUnreviewed({
    required Iterable<JobCard> jobs,
    required Set<String> reviewedJobIds,
  }) {
    final candidates =
        jobs.where((job) {
          final providerId = job.acceptedProviderId ?? job.providerId;
          final completed =
              job.status == JobStatus.completed ||
              job.firestoreStatus == 'project_completed';
          return completed &&
              providerId != null &&
              providerId.trim().isNotEmpty &&
              !reviewedJobIds.contains(job.id);
        }).toList()..sort((a, b) {
          final aDate = a.completedDate ?? a.updatedAt ?? a.createdAt;
          final bDate = b.completedDate ?? b.updatedAt ?? b.createdAt;
          return bDate.compareTo(aDate);
        });
    return candidates.isEmpty ? null : candidates.first;
  }
}
