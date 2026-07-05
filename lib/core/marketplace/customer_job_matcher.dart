import '../../models/job_card.dart';
import 'job_status_mapper.dart';

/// Customer-side job listing window and filters (7-day active vs expired/history).
class CustomerJobMatcher {
  CustomerJobMatcher._();

  static const int activeWindowDays = 7;

  static DateTime activeCutoff({DateTime? now}) {
    final anchor = now ?? DateTime.now();
    return anchor.subtract(const Duration(days: activeWindowDays));
  }

  static bool isWithinActiveWindow(JobCard job, {DateTime? now}) {
    return !job.createdAt.isBefore(activeCutoff(now: now));
  }

  static bool isExpired(JobCard job, {DateTime? now}) {
    return !isWithinActiveWindow(job, now: now);
  }

  static bool isHistoryJob(JobCard job, {DateTime? now}) {
    if (JobStatusMapper.isTerminal(job.firestoreStatus, job: job)) return true;
    return isExpired(job, now: now);
  }

  static bool isActiveJob(JobCard job, {DateTime? now}) {
    if (isHistoryJob(job, now: now)) return false;
    return isWithinActiveWindow(job, now: now);
  }

  static List<JobCard> filterActiveJobs(List<JobCard> jobs, {DateTime? now}) {
    return jobs
        .where((job) => isActiveJob(job, now: now))
        .toList()
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
  }

  static List<JobCard> filterExpiredJobs(List<JobCard> jobs, {DateTime? now}) {
    return jobs
        .where((job) => isHistoryJob(job, now: now))
        .toList()
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
  }

  static String formatTimeAgo(DateTime dateTime) {
    final difference = DateTime.now().difference(dateTime);
    if (difference.inDays > 0) {
      return '${difference.inDays} gün önce';
    }
    if (difference.inHours > 0) {
      return '${difference.inHours} saat önce';
    }
    if (difference.inMinutes > 0) {
      return '${difference.inMinutes} dk önce';
    }
    return 'Az önce';
  }
}
