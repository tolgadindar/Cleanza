/// 13 adımlı saha keşif süreci (çalışma modeli bilgilendirmesi dahil).
/// Risk analizi, fotoğraf adımından ÖNCE gelir — koşullu risk_area medyası
/// final doğrulamada sürpriz eksik oluşturmasın.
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
  executionModelBriefing(11, 'Çalışma Modeli Bilgilendirmesi'),
  submitReport(12, 'Raporu Gönder');

  const DiscoveryInspectionStep(this.stepIndex, this.title);

  final int stepIndex;
  final String title;

  static DiscoveryInspectionStep fromIndex(int index) {
    return values.firstWhere(
      (s) => s.stepIndex == index,
      orElse: () => DiscoveryInspectionStep.taskSummary,
    );
  }

  static const totalSteps = 13;

  static const submitBlockedMessage =
      'Rapor gönderilemedi. Eksik zorunlu alanlar var.';
  static const fieldRequiredMessage = 'Bu alan zorunludur.';
  static const draftSavedMessage = 'Taslak kaydedildi.';
  static const mockMediaWarning =
      'Test ortamı: canlı kamera kullanılamadığı için test medyası oluşturuldu.';
  static const goToMissingStepLabel = 'Eksik Adıma Git';
}
