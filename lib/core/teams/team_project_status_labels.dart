import 'team_constants.dart';

/// Centralized Turkish labels for team project technical statuses.
class TeamProjectStatusLabels {
  TeamProjectStatusLabels._();

  static String turkish(String? raw) {
    switch ((raw ?? '').trim()) {
      case TeamProjectStatus.paymentPending:
        return 'Müşteri ödemesi bekleniyor';
      case TeamProjectStatus.paymentReceived:
        return 'Ödeme alındı';
      case TeamProjectStatus.planningAssignments:
        return 'Ekip görev dağılımı hazırlanıyor';
      case TeamProjectStatus.readyToStart:
        return 'Başlamaya hazır';
      case TeamProjectStatus.inProgress:
        return 'Proje devam ediyor';
      case TeamProjectStatus.milestoneCustomerApproval:
        return 'Aşama müşteri onayı bekliyor';
      case TeamProjectStatus.correctionRequired:
        return 'Düzeltme gerekli';
      case TeamProjectStatus.finalCustomerApproval:
        return 'Final müşteri onayı bekliyor';
      case TeamProjectStatus.completed:
        return 'Proje tamamlandı';
      case TeamProjectStatus.cancelled:
        return 'İptal edildi';
      case TeamProjectStatus.disputed:
        return 'Uyuşmazlık';
      default:
        if ((raw ?? '').isEmpty) return 'Durum güncelleniyor';
        // Never expose raw keys in UI — fall back to neutral Turkish.
        return 'Proje durumu güncelleniyor';
    }
  }

  static String customerFacing(String? raw) {
    switch ((raw ?? '').trim()) {
      case TeamProjectStatus.paymentPending:
        return 'Ekip seçildi — proje ödemesi bekleniyor';
      case TeamProjectStatus.planningAssignments:
        return 'Ödeme alındı — ekip planlama yapıyor';
      default:
        return turkish(raw);
    }
  }

  static String teamOwnerFacing(String? raw) {
    switch ((raw ?? '').trim()) {
      case TeamProjectStatus.paymentPending:
        return 'Müşteri proje ödemesini tamamlayana kadar bekleniyor';
      case TeamProjectStatus.planningAssignments:
        return 'Ödeme alındı — üye atamalarını yapabilirsiniz';
      default:
        return turkish(raw);
    }
  }

  static String teamMemberFacing(String? raw) {
    switch ((raw ?? '').trim()) {
      case TeamProjectStatus.paymentPending:
        return 'Müşteri ödemesi bekleniyor. Atama henüz başlamadı.';
      case TeamProjectStatus.planningAssignments:
        return 'Ödeme alındı. Lider atama yaparsa görevleriniz burada görünür.';
      default:
        return turkish(raw);
    }
  }
}
