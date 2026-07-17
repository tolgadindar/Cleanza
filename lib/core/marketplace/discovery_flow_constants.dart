/// Discovery workflow constants and labels.
class DiscoveryFlowConstants {
  DiscoveryFlowConstants._();

  static const customerCreateMessage =
      'Keşif talebiniz oluşturuldu. Uygun saha keşif operatörlerinden kabul isteği bekleniyor.';

  static const customerDiscoveryWarningTitle = 'Bu iş için keşif gerekiyor';
  static const customerDiscoveryWarningBody =
      'Bu talep doğrudan ustalara açılmadan önce saha keşfi yapılacaktır. '
      'Keşif operatörleri talebinizi görecek, uygun olanlar kabul isteği gönderecek. '
      'Siz bir keşif operatörü seçtikten sonra sabit keşif ücretini ödeyerek süreci başlatacaksınız.';
  static const customerDiscoveryPaymentAfterSelection =
      'Keşif ücreti, operatör seçildikten sonra ödenir.';
  static const customerOperatorSelectedMessage =
      'Keşif operatörü seçildi. Keşif sürecinin başlaması için sabit keşif ücretini ödeyin.';
  static const customerPaymentRequiresOperator =
      'Ödeme için önce keşif operatörü seçmelisiniz.';
  static const customerDiscoveryPaidMessage =
      'Keşif ödemeniz alındı. Saha keşif operatörü göreve atanmıştır.';
  static const customerNoOperatorRequests =
      'Henüz keşif operatörü isteği gelmedi. Uygun operatörler talebinizi gördüğünde burada görünecek.';
  static const customerSelectOperatorTitle = 'Keşif Operatörü İstekleri';
  static const customerSelectOperatorBody =
      'Saha keşif operatörlerinden gelen kabul isteklerini buradan değerlendirebilirsiniz.';
  static const customerRequestsLoadError =
      'Keşif istekleri yüklenemedi. Tekrar deneyin.';

  static const operatorRequestSent = 'Kabul isteğiniz müşteriye gönderildi.';
  static const operatorRequestAlreadySent = 'İstek Gönderildi';

  static const offerTypeDiscovery = 'discovery';

  /// Kanonik operatör rol kimliği (Saha Keşif Operatörü).
  static const roleDiscoveryOperator = 'discovery_operator';
  static const operatorRoleLabel = 'Saha Keşif Operatörü';

  /// Geriye dönük uyum için eski rol kimliği.
  static const providerRoleDiscovery = 'provider_discovery';

  static const statusDiscoveryRequired = 'discovery_required';
  static const statusDiscoveryRequestOpen = 'discovery_request_open';
  static const statusDiscoveryPaymentPending = 'discovery_payment_pending';
  static const statusDiscoveryPaidAssigned = 'discovery_paid_assigned';
  static const statusDiscoveryOperatorOnTheWay =
      'discovery_operator_on_the_way';
  static const statusDiscoveryOperatorArrived = 'discovery_operator_arrived';
  static const statusDiscoveryAssignmentPending =
      'discovery_assignment_pending';
  static const statusDiscoveryScheduled = 'discovery_scheduled';
  static const statusDiscoveryInProgress = 'discovery_in_progress';
  static const statusDiscoveryReportSubmitted = 'discovery_report_submitted';
  static const statusDiscoveryReportApproved = 'discovery_report_approved';
  static const statusImplementationWorkplanActive =
      'implementation_workplan_active';
  static const statusWorkplanWaitingCustomerApproval =
      'workplan_waiting_customer_approval';
  static const statusWorkplanWaitingFirstJobApproval =
      'workplan_waiting_first_job_approval';
  static const statusExecutionModelSelectionPending =
      'execution_model_selection_pending';
  static const statusTeamOfferWaiting = 'team_offer_waiting';
  static const statusWorkplanRevisionRequested = 'workplan_revision_requested';
  static const statusProjectCompleted = 'project_completed';
  static const statusConvertedToNormalJobs = 'converted_to_normal_jobs';
  static const statusDiscoveryCancelled = 'discovery_cancelled';
  static const statusReadyForOffers = 'ready_for_offers';
  static const statusWaitingDependency = 'waiting_dependency';
  static const statusDraftWaitingCustomerApproval =
      'draft_waiting_customer_approval';
  static const statusDraftWaitingExecutionModel =
      'draft_waiting_execution_model';
  static const statusWaitingCustomerPublishApproval =
      'waiting_customer_publish_approval';

  /// Keşif talebi modelinde teklif yoktur.
  static const offerStatusDiscoveryRequest = 'not_applicable_discovery_request';

  /// Keşif sabit fiyat modelinde teklif olmadığı için özel offerStatus (legacy).
  static const offerStatusFixedDiscovery = 'not_applicable_fixed_discovery';

  static const discoveryStatusPending = 'pending';
  static const discoveryStatusWaitingOperatorRequests =
      'waiting_operator_requests';
  static const discoveryStatusOperatorRequestsReceived =
      'operator_requests_received';
  static const discoveryStatusOperatorSelectedPaymentPending =
      'operator_selected_payment_pending';
  static const discoveryStatusOperatorAssignedPaymentReceived =
      'operator_assigned_payment_received';
  static const discoveryStatusOperatorOnTheWay = 'operator_on_the_way';
  static const discoveryStatusOperatorArrived = 'operator_arrived';
  static const discoveryStatusFormInProgress = 'form_in_progress';
  static const discoveryStatusFormsSaved = 'forms_saved';
  static const discoveryStatusMediaAdded = 'media_added';
  static const discoveryStatusMeasurementsSaved = 'measurements_saved';
  static const discoveryStatusWorkplanGenerated = 'workplan_generated';
  static const discoveryStatusFixedPricePaymentPending =
      'fixed_price_payment_pending';
  static const discoveryStatusPaymentReceivedAssignmentPending =
      'payment_received_assignment_pending';
  static const discoveryStatusOperatorAssigned = 'operator_assigned';
  static const discoveryStatusInProgress = 'in_progress';
  static const discoveryStatusReportSubmitted = 'report_submitted';
  static const discoveryStatusReportApproved = 'report_approved';
  static const discoveryStatusConverted = 'converted';
  static const discoveryStatusCancelled = 'cancelled';

  /// Keşifte teklif verilmeye çalışıldığında gösterilecek Türkçe hata.
  static const offerNotAllowedMessage =
      'Keşif görevlerinde teklif verilmez. Keşif bedeli sistem tarafından belirlenir.';

  // Geriye dönük uyum (eski teklif tabanlı akış verileri).
  static const discoveryStatusOfferAccepted = 'offer_accepted';
  static const discoveryStatusPaymentReceived = 'payment_received';

  static const reasonTadilat = 'tadilat';
  static const reasonKompleTadilat = 'komple_tadilat';
  static const reasonMultiTrade = 'multi_trade';
  static const reasonDemolition = 'demolition';
  static const reasonBathroomRenovation = 'bathroom_renovation';
  static const reasonKitchenRenovation = 'kitchen_renovation';
  static const reasonMeasurementRequired = 'measurement_required';
  static const reasonCustomerOnsite = 'customer_requested_onsite_discovery';
  static const reasonHighUncertainty = 'high_uncertainty';
  static const reasonCategoryRequires = 'category_requires_discovery';

  static String customerStatusLabel(String? status, String? discoveryStatus) {
    final s = (status ?? '').toLowerCase();
    final ds = (discoveryStatus ?? '').toLowerCase();
    if (s == statusDiscoveryRequestOpen ||
        ds == discoveryStatusWaitingOperatorRequests) {
      return 'Keşif operatörü isteği bekleniyor';
    }
    if (ds == discoveryStatusOperatorRequestsReceived) {
      return 'Keşif operatörü istekleri geldi';
    }
    if (s == statusDiscoveryPaymentPending ||
        ds == discoveryStatusOperatorSelectedPaymentPending ||
        ds == discoveryStatusFixedPricePaymentPending) {
      return 'Keşif ödemesi bekleniyor';
    }
    if (s == statusDiscoveryPaidAssigned ||
        ds == discoveryStatusOperatorAssignedPaymentReceived) {
      return 'Keşif operatörü atandı';
    }
    if (s == statusDiscoveryOperatorOnTheWay ||
        ds == discoveryStatusOperatorOnTheWay) {
      return 'Keşif operatörü yolda';
    }
    if (s == statusDiscoveryOperatorArrived ||
        ds == discoveryStatusOperatorArrived) {
      return 'Keşif operatörü alanda';
    }
    if (s == statusDiscoveryAssignmentPending ||
        ds == discoveryStatusPaymentReceivedAssignmentPending) {
      return 'Keşif operatörü atanıyor';
    }
    if (s == statusDiscoveryRequired && ds == discoveryStatusPending) {
      return 'Keşif bekleniyor';
    }
    if (s == statusDiscoveryScheduled ||
        ds == discoveryStatusOperatorAssigned ||
        ds == discoveryStatusPaymentReceived) {
      return 'Keşif planlandı';
    }
    if (s == statusDiscoveryInProgress ||
        ds == discoveryStatusInProgress ||
        ds == discoveryStatusFormInProgress) {
      return 'Keşif yapılıyor';
    }
    if (s == statusDiscoveryReportSubmitted ||
        ds == discoveryStatusReportSubmitted) {
      return 'Keşif raporu hazır';
    }
    if (s == statusWorkplanWaitingCustomerApproval ||
        ds == 'report_submitted_workplan_ready') {
      return 'Keşif tamamlandı. İş planı onayınızı bekliyor.';
    }
    if (s == statusWorkplanRevisionRequested) {
      return 'İş planı düzeltme talebi';
    }
    if (s == statusImplementationWorkplanActive ||
        ds == discoveryStatusWorkplanGenerated) {
      return 'Teklifler bekleniyor';
    }
    if (s == statusProjectCompleted) {
      return 'Tüm iş adımları tamamlandı';
    }
    if (s == statusDiscoveryReportApproved ||
        ds == discoveryStatusReportApproved) {
      return 'Keşif raporu onaylandı';
    }
    if (s == statusConvertedToNormalJobs || ds == discoveryStatusConverted) {
      return 'İşler teklif almaya açıldı';
    }
    if (s == statusDiscoveryCancelled || ds == discoveryStatusCancelled) {
      return 'Keşif iptal edildi';
    }
    return 'Keşif süreci';
  }

  static const tradeOptions = <String, String>{
    'needs_electrical': 'Elektrik ustası gerekli',
    'needs_plumbing': 'Su tesisatçısı gerekli',
    'needs_tile': 'Fayans/seramik ustası gerekli',
    'needs_paint': 'Boya badana ustası gerekli',
    'needs_masonry': 'Alçı/sıva ustası gerekli',
    'needs_carpentry': 'Marangoz/mobilya ustası gerekli',
    'needs_glazing': 'Cam/balkon/PVC ustası gerekli',
    'needs_cleaning': 'Temizlik gerekli',
    'needs_hauling': 'Nakliye/moloz gerekli',
  };

  static const tradeCategoryMap = <String, String>{
    'needs_electrical': 'Elektrik',
    'needs_plumbing': 'Su Tesisatı',
    'needs_tile': 'Fayans',
    'needs_paint': 'Boya Badana',
    'needs_masonry': 'Alçı Sıva',
    'needs_carpentry': 'Marangoz',
    'needs_glazing': 'Cam Balkon',
    'needs_cleaning': 'Temizlik',
    'needs_hauling': 'Nakliye',
  };
}
