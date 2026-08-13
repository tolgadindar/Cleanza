/// 12 adımlı saha keşif süreci (çalışma modeli bilgilendirmesi + rapor
/// gönderimi son adımda birleşik). Risk analizi, fotoğraf adımından ÖNCE
/// gelir — koşullu risk_area medyası final doğrulamada sürpriz eksik
/// oluşturmasın.
///
/// Not: eskiden ayrı bir 13. "Raporu Gönder" adımı vardı ama gönder
/// düğmesi zaten son adımdan (o zaman 11 = Çalışma Modeli Bilgilendirmesi)
/// doğrudan gönderiyordu — o adıma navigasyonla hiç ulaşılamıyordu. Rapor
/// durumu/doğrulama özeti artık son adımın içeriğine taşındı.
enum DiscoveryInspectionStep {
  taskSummary(0, 'Görev Özeti'),
  addressAccess(1, 'Adres / Erişim Kontrolü'),
  customerInterview(2, 'Müşteri Görüşmesi'),
  generalArea(3, 'Genel Alan İncelemesi'),
  categorySpecific(4, 'Kategoriye Özel Sorular'),
  measurements(5, 'Ölçümler'),
  riskMaterials(6, 'Risk ve Malzeme Analizi'),
  photoVideo(7, 'Fotoğraf / Video Kanıtları'),
  requiredTrades(8, 'Gerekli Usta Kategorileri'),
  workSequence(9, 'İş Sıralaması / Öncelik Planı'),
  reportSummary(10, 'Rapor Özeti'),
  executionModelBriefing(11, 'Çalışma Modeli Bilgilendirmesi ve Gönder');

  const DiscoveryInspectionStep(this.stepIndex, this.title);

  final int stepIndex;
  final String title;

  static DiscoveryInspectionStep fromIndex(int index) {
    return values.firstWhere(
      (s) => s.stepIndex == index,
      orElse: () => DiscoveryInspectionStep.taskSummary,
    );
  }

  static const totalSteps = 12;

  static const submitBlockedMessage =
      'Rapor gönderilemedi. Eksik zorunlu alanlar var.';
  static const fieldRequiredMessage = 'Bu alan zorunludur.';
  static const draftSavedMessage = 'Taslak kaydedildi.';
  static const mockMediaWarning =
      'Test ortamı: canlı kamera kullanılamadığı için test medyası oluşturuldu.';
  static const goToMissingStepLabel = 'Eksik Adıma Git';
}
