import '../../models/job_card.dart';
import '../time/turkish_relative_time.dart';

/// Consistent job list ordering — newest first.
class JobListSorting {
  JobListSorting._();

  static int compareByNewest(JobCard a, JobCard b) {
    final aTime = TurkishRelativeTime.resolveJobSortTime(
      createdAt: a.createdAt,
      publishedAt: null,
      updatedAt: a.updatedAt,
    );
    final bTime = TurkishRelativeTime.resolveJobSortTime(
      createdAt: b.createdAt,
      publishedAt: null,
      updatedAt: b.updatedAt,
    );
    if (aTime == null && bTime == null) return 0;
    if (aTime == null) return 1;
    if (bTime == null) return -1;
    return bTime.compareTo(aTime);
  }

  static List<JobCard> sortNewestFirst(List<JobCard> jobs) {
    final copy = List<JobCard>.from(jobs);
    copy.sort(compareByNewest);
    return copy;
  }

  /// Urgent jobs first, then newest within each group.
  static List<JobCard> sortUrgentThenNewest(List<JobCard> jobs) {
    final copy = List<JobCard>.from(jobs);
    copy.sort((a, b) {
      final aUrgent = a.isUrgent || a.urgency.name.contains('hemen');
      final bUrgent = b.isUrgent || b.urgency.name.contains('hemen');
      if (aUrgent != bUrgent) {
        return aUrgent ? -1 : 1;
      }
      return compareByNewest(a, b);
    });
    return copy;
  }
}
