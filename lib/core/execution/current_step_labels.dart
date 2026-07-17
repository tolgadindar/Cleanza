import '../teams/team_constants.dart';
import 'current_step.dart';

/// Centralized Turkish labels for canonical execution steps.
class CurrentStepLabels {
  CurrentStepLabels._();

  static String stepLabel(String key) {
    switch (key) {
      case CurrentStepKey.paymentPending:
        return 'Müşteri ödemesi bekleniyor';
      case CurrentStepKey.assignmentRequired:
        return 'Üye ataması bekleniyor';
      case CurrentStepKey.acceptAssignment:
        return 'Görev kabulü';
      case CurrentStepKey.depart:
        return 'Yola çıkış';
      case CurrentStepKey.arrive:
        return 'Adrese varış';
      case CurrentStepKey.startWork:
        return 'İşe başlama';
      case CurrentStepKey.beforeEvidence:
        return 'Başlangıç kanıtı';
      case CurrentStepKey.afterEvidence:
        return 'Bitiriş kanıtı';
      case CurrentStepKey.completeWork:
        return 'Görev tamamlama';
      case CurrentStepKey.leaderReview:
        return 'Lider incelemesi';
      case CurrentStepKey.customerApproval:
        return 'Müşteri onayı';
      case CurrentStepKey.waitingOtherActor:
        return 'Karşı taraf bekleniyor';
      case CurrentStepKey.completed:
        return 'Tamamlandı';
      default:
        return 'Durum güncelleniyor';
    }
  }

  static String actionLabel(String actionKey) {
    switch (actionKey) {
      case CurrentStepActionKey.accept:
        return 'Görevi Kabul Et';
      case CurrentStepActionKey.enRoute:
        return 'Yola Çık';
      case CurrentStepActionKey.arrived:
        return 'Ulaştım';
      case CurrentStepActionKey.start:
        return 'Başladım';
      case CurrentStepActionKey.beforeEvidence:
        return 'Başlangıç Fotoğrafı / Videosu';
      case CurrentStepActionKey.afterEvidence:
        return 'Bitiriş Fotoğrafı / Videosu';
      case CurrentStepActionKey.complete:
        return 'Bitirdim / Lider İncelemesine Gönder';
      case CurrentStepActionKey.leaderApprove:
        return 'Çalışmayı İncele';
      case CurrentStepActionKey.customerOtp:
        return 'OTP ile Onayla';
      case CurrentStepActionKey.customerFinal:
        return 'Final Teslimi Onayla';
      case CurrentStepActionKey.pay:
        return 'Ödemeye Geç';
      default:
        return 'Devam';
    }
  }

  /// Customer / requester-facing progress copy (no worker controls).
  static String requesterProgress(String stepKey) {
    switch (stepKey) {
      case CurrentStepKey.paymentPending:
        return 'Proje ödemesi bekleniyor';
      case CurrentStepKey.assignmentRequired:
        return 'Ekip görev dağılımını hazırlıyor';
      case CurrentStepKey.acceptAssignment:
        return 'Ustanız görevi kabul etmeyi bekliyor';
      case CurrentStepKey.depart:
        return 'Ustanız yola çıkmayı bekliyor';
      case CurrentStepKey.arrive:
        return 'Ustanız yola çıktı';
      case CurrentStepKey.startWork:
        return 'Ustanız adrese ulaştı';
      case CurrentStepKey.beforeEvidence:
        return 'Çalışma başladı — başlangıç kanıtları yükleniyor';
      case CurrentStepKey.afterEvidence:
        return 'Çalışma devam ediyor';
      case CurrentStepKey.completeWork:
        return 'Bitiriş kanıtları yüklendi';
      case CurrentStepKey.leaderReview:
        return 'Ekip lideri çalışmayı inceliyor';
      case CurrentStepKey.customerApproval:
        return 'Onayınız bekleniyor';
      case CurrentStepKey.completed:
        return 'Bu aşama tamamlandı';
      case TeamProjectStatus.correctionRequired:
        return 'Düzeltme yapılıyor';
      default:
        return 'Proje durumu güncelleniyor';
    }
  }

  static String leaderReviewStatusDescription({required bool mayExecute}) {
    if (mayExecute) {
      return 'Ustanın çalışması incelemenizi bekliyor';
    }
    return 'Ekip lideri çalışmayı inceliyor';
  }

  static String leaderApprovedCustomerState() =>
      'Ekip lideri çalışmayı onayladı';

  static String nextStagePreparingState() => 'Sonraki aşama hazırlanıyor';

  static String correctionInProgressState() => 'Düzeltme yapılıyor';

  static String assignmentStatusTurkish(String? raw) {
    switch ((raw ?? '').trim()) {
      case TeamAssignmentStatus.assigned:
        return 'Atandı — kabul bekleniyor';
      case TeamAssignmentStatus.accepted:
        return 'Kabul edildi';
      case TeamAssignmentStatus.inProgress:
        return 'Sahada devam ediyor';
      case TeamAssignmentStatus.completed:
        return 'Tamamlandı';
      case TeamAssignmentStatus.rejected:
        return 'Reddedildi';
      case TeamAssignmentStatus.cancelled:
        return 'İptal';
      case TeamAssignmentStatus.replaced:
        return 'Değiştirildi';
      default:
        return 'Durum güncelleniyor';
    }
  }
}
