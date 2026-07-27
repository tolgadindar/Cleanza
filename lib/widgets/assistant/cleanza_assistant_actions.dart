import 'cleanza_assistant_role.dart';

/// Role-specific quick actions shown in the assistant sheet.
enum CustomerAssistantAction {
  defineService,
  learnPriceRange,
  createRequest,
  askActiveJob,
  reportIssue,
}

enum ProviderAssistantAction {
  nextStep,
  summarizeJob,
  draftOffer,
  draftMessage,
  checkEvidence,
  educationAdvice,
  whyNotFit,
}

extension CustomerAssistantActionLabels on CustomerAssistantAction {
  String get labelTr => switch (this) {
    CustomerAssistantAction.defineService => 'Hizmetimi Belirle',
    CustomerAssistantAction.learnPriceRange => 'Fiyat Aralığını Öğren',
    CustomerAssistantAction.createRequest => 'Talep Oluştur',
    CustomerAssistantAction.askActiveJob => 'Aktif İşimi Sor',
    CustomerAssistantAction.reportIssue => 'Sorun Bildir',
  };

  String get promptTr => switch (this) {
    CustomerAssistantAction.defineService =>
      'Hangi hizmete ihtiyacım olduğunu belirlememe yardım et.',
    CustomerAssistantAction.learnPriceRange =>
      'İhtiyacım için tahmini fiyat aralığını öğrenmek istiyorum.',
    CustomerAssistantAction.createRequest =>
      'Yeni bir hizmet talebi oluşturmak istiyorum.',
    CustomerAssistantAction.askActiveJob =>
      'Aktif işim hakkında bilgi ve sonraki adımı öğrenmek istiyorum.',
    CustomerAssistantAction.reportIssue =>
      'Bir sorun veya şikâyet bildirmek istiyorum.',
  };
}

extension ProviderAssistantActionLabels on ProviderAssistantAction {
  String get labelTr => switch (this) {
    ProviderAssistantAction.nextStep => 'Sıradaki Adımım',
    ProviderAssistantAction.summarizeJob => 'İşi Özetle',
    ProviderAssistantAction.draftOffer => 'Teklif Taslağı Hazırla',
    ProviderAssistantAction.draftMessage => 'Müşteriye Mesaj Yaz',
    ProviderAssistantAction.checkEvidence => 'Kanıtları Kontrol Et',
    ProviderAssistantAction.educationAdvice => 'Eğitim ve Tavsiye',
    ProviderAssistantAction.whyNotFit => 'Neden Bu İşe Uygun Değilim?',
  };
}

List<CustomerAssistantAction> customerAssistantActions() =>
    CustomerAssistantAction.values;

List<ProviderAssistantAction> providerAssistantActions() =>
    ProviderAssistantAction.values;

String assistantRoleHintKey(CleanzaAssistantRole role) => role.name;
