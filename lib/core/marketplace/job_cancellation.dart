import '../../models/job_card.dart';
import 'job_action_policy.dart';
import 'job_status_mapper.dart';

/// Customer/provider/admin job cancellation rules and Turkish UI copy.
class JobCancellation {
  JobCancellation._();

  static const buttonLabel = JobActionPolicy.cancelLabel;
  static const dialogTitle = JobActionPolicy.cancelDialogTitle;
  static const dialogBody = JobActionPolicy.cancelDialogBody;
  static const dialogDismiss = JobActionPolicy.cancelDialogDismiss;
  static const dialogConfirm = JobActionPolicy.cancelDialogConfirm;

  static const providerWithdrawLabel = 'Teklifi Geri Çek';

  static const customerBlockedMessage = JobActionPolicy.inProgressBlockedBody;

  static const providerOfferBlockedMessage =
      'Bu işe teklif verme yetkiniz bulunmuyor.';

  static bool canCustomerCancel(JobCard job, {String? actorUid}) =>
      JobActionPolicy.canCustomerCancel(job, actorUid: actorUid);

  static bool canProviderWithdrawOffer({
    required JobCard job,
    required String providerId,
    required bool hasPendingOffer,
  }) {
    if (!hasPendingOffer) return false;
    if (!JobStatusMapper.isOpenForOffersJob(job)) return false;
    final status = JobStatusMapper.resolveStatus(job);
    if (status != JobStatusValue.waitingOffers && status != JobStatusValue.offerReceived) {
      return false;
    }
    return job.providerId == null || job.providerId!.trim().isEmpty;
  }
}
