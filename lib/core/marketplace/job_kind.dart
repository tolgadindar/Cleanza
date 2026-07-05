import '../../models/job_card.dart';

/// Shared detection for emergency vs planned jobs.
class JobKind {
  JobKind._();

  static bool isEmergency(JobCard job) {
    if (job.title.trim().toLowerCase().startsWith('acil:')) return true;
    if (job.isUrgent) return true;
    if (job.urgency == JobUrgency.hemen) return true;
    return false;
  }
}
