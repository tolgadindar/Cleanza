import '../legal/legal_acceptance_matrix.dart';

/// Stable action vocabulary for Cleanza workflows (Phase 01 — descriptive only).
///
/// Do not wire these into live transitions yet. Live CTAs remain in
/// [CurrentActionFacade], orchestration, discovery operator execution, and
/// [LegalProtectedAction].
class CanonicalActionDefinition {
  const CanonicalActionDefinition({
    required this.id,
    required this.domain,
    required this.labelTr,
    this.protectedActionKey,
    this.legacyKeys = const [],
  });

  final String id;
  final String domain;
  final String labelTr;
  final String? protectedActionKey;
  final List<String> legacyKeys;

  Map<String, Object?> toJson() => {
    'id': id,
    'domain': domain,
    'labelTr': labelTr,
    'protectedActionKey': protectedActionKey,
    'legacyKeys': legacyKeys,
  };
}

class CanonicalActionRegistry {
  CanonicalActionRegistry._();

  static const List<CanonicalActionDefinition> all = [
    // Request
    CanonicalActionDefinition(
      id: 'create_request',
      domain: 'request',
      labelTr: 'Yeni iş talebi oluştur',
      legacyKeys: ['create_request_home'],
    ),
    CanonicalActionDefinition(
      id: 'request_submit',
      domain: 'request',
      labelTr: 'İş Talebini Oluştur',
      protectedActionKey: LegalProtectedAction.customerRequestSubmit,
      legacyKeys: ['customer_request_submit'],
    ),
    CanonicalActionDefinition(
      id: 'request_cancel',
      domain: 'request',
      labelTr: 'Talebi iptal et',
    ),
    CanonicalActionDefinition(
      id: 'review_contracts',
      domain: 'legal',
      labelTr: 'Sözleşmeleri İncele',
      legacyKeys: ['review_contracts', 'legal_review'],
    ),
    CanonicalActionDefinition(
      id: 'wait_for_offers',
      domain: 'waiting',
      labelTr: 'Teklif bekleniyor',
    ),
    CanonicalActionDefinition(
      id: 'wait_for_provider',
      domain: 'waiting',
      labelTr: 'Usta bekleniyor',
    ),
    CanonicalActionDefinition(
      id: 'wait_for_customer',
      domain: 'waiting',
      labelTr: 'Müşteri onayı bekleniyor',
    ),
    CanonicalActionDefinition(
      id: 'wait_for_payment',
      domain: 'waiting',
      labelTr: 'Ödeme bekleniyor',
    ),
    CanonicalActionDefinition(
      id: 'wait_for_assignment',
      domain: 'waiting',
      labelTr: 'Atama bekleniyor',
    ),
    CanonicalActionDefinition(
      id: 'wait_for_leader_review',
      domain: 'waiting',
      labelTr: 'Lider incelemesi bekleniyor',
    ),
    CanonicalActionDefinition(
      id: 'wait_for_correction',
      domain: 'waiting',
      labelTr: 'Düzeltme bekleniyor',
    ),
    CanonicalActionDefinition(
      id: 'view_completed_summary',
      domain: 'terminal',
      labelTr: 'İş Geçmişini Gör',
      legacyKeys: ['view_summary', 'terminal_summary'],
    ),
    CanonicalActionDefinition(
      id: 'terminal_completed',
      domain: 'terminal',
      labelTr: 'Tamamlandı',
    ),
    CanonicalActionDefinition(
      id: 'blocked_conflict',
      domain: 'blocked',
      labelTr: 'Bu adım şu anda kullanılamıyor',
    ),
    CanonicalActionDefinition(
      id: 'blocked_unknown',
      domain: 'blocked',
      labelTr: 'Bu adım şu anda kullanılamıyor',
    ),
    CanonicalActionDefinition(
      id: 'blocked_unauthorized',
      domain: 'blocked',
      labelTr: 'Bu işlem için yetkiniz bulunmuyor',
    ),
    CanonicalActionDefinition(
      id: 'subject_inactive',
      domain: 'blocked',
      labelTr: 'İlgili iş artık aktif değil',
    ),
    CanonicalActionDefinition(
      id: 'clean_workspace',
      domain: 'workspace',
      labelTr: 'Temiz çalışma alanı',
    ),
    CanonicalActionDefinition(
      id: 'utility_view_detail',
      domain: 'utility',
      labelTr: 'Detayları Gör',
    ),
    CanonicalActionDefinition(
      id: 'utility_help',
      domain: 'utility',
      labelTr: 'Yardım',
    ),
    CanonicalActionDefinition(
      id: 'utility_report_issue',
      domain: 'utility',
      labelTr: 'Sorun Bildir',
    ),
    CanonicalActionDefinition(
      id: 'utility_history',
      domain: 'utility',
      labelTr: 'Geçmişi Gör',
    ),
    CanonicalActionDefinition(
      id: 'utility_maps_google',
      domain: 'utility',
      labelTr: 'Google Haritalar',
    ),
    CanonicalActionDefinition(
      id: 'utility_maps_yandex',
      domain: 'utility',
      labelTr: 'Yandex Navigasyon',
    ),
    // Discovery
    CanonicalActionDefinition(
      id: 'discovery_pay',
      domain: 'discovery',
      labelTr: 'Keşif ödemesi',
      protectedActionKey: LegalProtectedAction.customerDiscoveryPayment,
      legacyKeys: ['customer_discovery_payment'],
    ),
    CanonicalActionDefinition(
      id: 'discovery_accept_agreement',
      domain: 'discovery',
      labelTr: 'Keşif sözleşmesini kabul et',
      protectedActionKey: LegalProtectedAction.discoveryAccept,
      legacyKeys: ['accept_agreement', 'discovery_accept'],
    ),
    CanonicalActionDefinition(
      id: 'discovery_depart',
      domain: 'discovery',
      labelTr: 'Adrese git',
      legacyKeys: ['depart'],
    ),
    CanonicalActionDefinition(
      id: 'discovery_arrive',
      domain: 'discovery',
      labelTr: 'Adrese vardım',
      legacyKeys: ['arrive'],
    ),
    CanonicalActionDefinition(
      id: 'discovery_start_inspection',
      domain: 'discovery',
      labelTr: 'Keşfe başla',
      legacyKeys: ['start_inspection'],
    ),
    CanonicalActionDefinition(
      id: 'discovery_submit_report',
      domain: 'discovery',
      labelTr: 'Keşif raporunu gönder',
      protectedActionKey: LegalProtectedAction.discoveryReportSubmit,
      legacyKeys: ['discovery_report_submit'],
    ),
    CanonicalActionDefinition(
      id: 'discovery_review_report',
      domain: 'discovery',
      labelTr: 'Keşif raporunu incele',
      legacyKeys: ['reviewDiscoveryReport'],
    ),
    // Offers
    CanonicalActionDefinition(
      id: 'offer_submit',
      domain: 'offers',
      labelTr: 'Teklif gönder',
      protectedActionKey: LegalProtectedAction.providerOfferSubmit,
      legacyKeys: ['provider_offer_submit'],
    ),
    CanonicalActionDefinition(
      id: 'offer_accept',
      domain: 'offers',
      labelTr: 'Teklifi kabul et',
      protectedActionKey: LegalProtectedAction.customerOfferAccept,
      legacyKeys: ['customer_offer_accept', 'reviewChildOffers'],
    ),
    CanonicalActionDefinition(
      id: 'team_offer_submit',
      domain: 'offers',
      labelTr: 'Ekip teklifi gönder',
      protectedActionKey: LegalProtectedAction.teamOfferSubmit,
    ),
    CanonicalActionDefinition(
      id: 'team_offer_accept',
      domain: 'offers',
      labelTr: 'Ekip teklifini kabul et',
      protectedActionKey: LegalProtectedAction.customerTeamOfferAccept,
      legacyKeys: ['reviewTeamOffers'],
    ),
    CanonicalActionDefinition(
      id: 'publish_for_offers',
      domain: 'offers',
      labelTr: 'Tekliflere aç',
      legacyKeys: ['publishForOffers', 'confirmParallelPublish'],
    ),
    // Payment
    CanonicalActionDefinition(
      id: 'payment_initiate',
      domain: 'payment',
      labelTr: 'Ödemeyi başlat',
      protectedActionKey: LegalProtectedAction.customerPaymentInitiate,
      legacyKeys: ['completePayment', 'pay', 'customer_payment_initiate'],
    ),
    CanonicalActionDefinition(
      id: 'team_payment_initiate',
      domain: 'payment',
      labelTr: 'Ekip projesini öde',
      protectedActionKey: LegalProtectedAction.customerTeamPaymentInitiate,
      legacyKeys: ['teamProjectPayment'],
    ),
    // Execution
    CanonicalActionDefinition(
      id: 'assignment_accept',
      domain: 'execution',
      labelTr: 'Görevi kabul et',
      protectedActionKey: LegalProtectedAction.providerWorkAccept,
      legacyKeys: ['accept', 'team_assignment_accept'],
    ),
    CanonicalActionDefinition(
      id: 'execution_depart',
      domain: 'execution',
      labelTr: 'Yola çık',
      legacyKeys: ['enRoute', 'depart'],
    ),
    CanonicalActionDefinition(
      id: 'execution_arrive',
      domain: 'execution',
      labelTr: 'Ulaştım',
      legacyKeys: ['arrived'],
    ),
    CanonicalActionDefinition(
      id: 'execution_start',
      domain: 'execution',
      labelTr: 'İşe başla',
      legacyKeys: ['start'],
    ),
    CanonicalActionDefinition(
      id: 'evidence_before',
      domain: 'execution',
      labelTr: 'Ön kanıt yükle',
      legacyKeys: ['beforeEvidence'],
    ),
    CanonicalActionDefinition(
      id: 'evidence_after',
      domain: 'execution',
      labelTr: 'Son kanıt yükle',
      legacyKeys: ['afterEvidence'],
    ),
    CanonicalActionDefinition(
      id: 'execution_complete',
      domain: 'execution',
      labelTr: 'İşi tamamla',
      legacyKeys: ['complete'],
    ),
    CanonicalActionDefinition(
      id: 'leader_review',
      domain: 'execution',
      labelTr: 'Lider incelemesi',
      protectedActionKey: LegalProtectedAction.teamLeaderReview,
      legacyKeys: ['leaderApprove'],
    ),
    CanonicalActionDefinition(
      id: 'customer_otp',
      domain: 'execution',
      labelTr: 'OTP ile onayla',
      legacyKeys: ['enterOtp', 'customerOtp'],
    ),
    CanonicalActionDefinition(
      id: 'final_delivery',
      domain: 'execution',
      labelTr: 'Teslimatı onayla',
      protectedActionKey: LegalProtectedAction.customerFinalDelivery,
      legacyKeys: ['customerFinal', 'projectComplete'],
    ),
    CanonicalActionDefinition(
      id: 'change_order',
      domain: 'execution',
      labelTr: 'Değişiklik talebi',
      protectedActionKey: LegalProtectedAction.customerChangeOrder,
    ),
    CanonicalActionDefinition(
      id: 'select_execution_model',
      domain: 'execution',
      labelTr: 'Uygulama modelini seç',
      legacyKeys: ['selectExecutionModel'],
    ),
    CanonicalActionDefinition(
      id: 'approve_child_scope',
      domain: 'execution',
      labelTr: 'Paket kapsamını onayla',
      legacyKeys: ['approveChildScope'],
    ),
    CanonicalActionDefinition(
      id: 'advance_to_next',
      domain: 'execution',
      labelTr: 'Sonraki pakete geç',
      legacyKeys: ['advanceToNext'],
    ),
    // Corporate
    CanonicalActionDefinition(
      id: 'corporate_onboard',
      domain: 'corporate',
      labelTr: 'Kurumsal kayıt',
      protectedActionKey: LegalProtectedAction.corporateOnboard,
    ),
    CanonicalActionDefinition(
      id: 'corporate_request_create',
      domain: 'corporate',
      labelTr: 'Kurumsal talep oluştur',
      protectedActionKey: LegalProtectedAction.corporateRequestCreate,
    ),
    CanonicalActionDefinition(
      id: 'corporate_approve',
      domain: 'corporate',
      labelTr: 'Kurumsal onay',
      protectedActionKey: LegalProtectedAction.corporateApprove,
    ),
    CanonicalActionDefinition(
      id: 'corporate_offer_accept',
      domain: 'corporate',
      labelTr: 'Kurumsal teklifi kabul et',
      protectedActionKey: LegalProtectedAction.corporateOfferAccept,
    ),
    CanonicalActionDefinition(
      id: 'corporate_payment',
      domain: 'corporate',
      labelTr: 'Kurumsal ödeme',
      protectedActionKey: LegalProtectedAction.corporatePayment,
    ),
    CanonicalActionDefinition(
      id: 'corporate_recurring_plan',
      domain: 'corporate',
      labelTr: 'Periyodik plan oluştur',
      protectedActionKey: LegalProtectedAction.corporateRecurringPlan,
    ),
  ];

  static final Map<String, CanonicalActionDefinition> _byId = {
    for (final a in all) a.id: a,
  };

  static CanonicalActionDefinition? byId(String? id) {
    if (id == null || id.isEmpty) return null;
    return _byId[id];
  }

  static bool hasUniqueIds() {
    final ids = all.map((a) => a.id).toList();
    return ids.toSet().length == ids.length;
  }

  static CanonicalActionDefinition? resolveLegacy(String? legacyKey) {
    final key = (legacyKey ?? '').trim();
    if (key.isEmpty) return null;
    for (final a in all) {
      if (a.id == key || a.legacyKeys.contains(key)) return a;
      if (a.protectedActionKey == key) return a;
    }
    return null;
  }
}
