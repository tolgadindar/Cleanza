import '../../models/job_card.dart';
import 'job_cancellation.dart';
import 'job_kind.dart';
import 'job_lifecycle.dart';

/// UX helpers for emergency job customer flow.
class EmergencyJobUx {
  EmergencyJobUx._();

  static const searchAnimationDuration = Duration(seconds: 2);

  static const waitingTitle = 'Acil Talebiniz Oluşturuldu';
  static const waitingStatusLabel = 'Teklif Bekliyor';
  static const waitingPrimaryText =
      'Talebiniz bölgenizdeki uygun ustalara iletildi. Ustalar teklif verdikçe burada görebilirsiniz.';
  static const waitingSecondaryText =
      'Bu ekranı kapatsanız bile talebiniz aktif kalır.';
  static const noOffersYetText =
      'Henüz teklif gelmedi. Uygun ustalar bilgilendirildi.';

  static const cancelButtonLabel = JobCancellation.buttonLabel;
  static const cancelDialogTitle = JobCancellation.dialogTitle;
  static const cancelDialogBody = JobCancellation.dialogBody;
  static const cancelDialogDismiss = JobCancellation.dialogDismiss;
  static const cancelDialogConfirm = JobCancellation.dialogConfirm;

  static const searchStatusMessages = [
    'Konumunuz doğrulanıyor...',
    'Bölgenizdeki aktif ustalar taranıyor...',
    'Talebiniz uygun ustalara iletiliyor...',
  ];

  static bool isActiveEmergencyJob(JobCard job) {
    if (job.firestoreStatus == JobLifecycleStatus.cancelled) return false;
    if (job.firestoreStatus == JobLifecycleStatus.completed) return false;
    if (job.firestoreStatus == JobLifecycleStatus.expired) return false;
    return JobKind.isEmergency(job) && JobLifecycle.isOpenForOffers(job.firestoreStatus);
  }
}
