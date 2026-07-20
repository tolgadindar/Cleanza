import 'current_action_result.dart';

/// Phase 09 — single primary action for pest-control / periodic-maintenance.
///
/// Domains stay distinct in labels:
/// - preventive_periodic_maintenance
/// - authorized_official_control
/// - pest_control
class RegulatedCurrentAction {
  RegulatedCurrentAction._();

  static bool isPestJob(Map<String, dynamic> job) {
    final category = (job['category'] ?? job['serviceId'] ?? '').toString();
    return category == 'pest_control' ||
        category == 'ilaclama' ||
        (job['requestType'] ?? '').toString() == 'pest_control';
  }

  static bool isPeriodicJob(Map<String, dynamic> job) {
    final category = (job['category'] ?? job['serviceId'] ?? '').toString();
    final kind = (job['kind'] ?? job['maintenanceKind'] ?? '').toString();
    return category == 'periodic_maintenance' ||
        kind == 'preventive_maintenance' ||
        kind == 'authorized_periodic_inspection' ||
        (job['maintenancePlanId'] ?? '').toString().isNotEmpty ||
        (job['maintenanceOccurrenceId'] ?? '').toString().isNotEmpty;
  }

  static String domainLabelTr(Map<String, dynamic> job) {
    final kind = (job['kind'] ?? job['maintenanceKind'] ?? '').toString();
    if (isPestJob(job)) return 'İlaçlama / haşere kontrolü';
    if (kind == 'authorized_periodic_inspection') {
      return 'Yetkili resmi kontrol / muayene';
    }
    return 'Önleyici periyodik bakım';
  }

  /// Provider / specialist primary CTA for regulated jobs.
  static CurrentActionResult? forProvider({
    required String actorKey,
    required Map<String, dynamic> job,
    String workspace = 'provider',
  }) {
    if (!isPestJob(job) && !isPeriodicJob(job)) return null;

    final status = (job['status'] ?? '').toString();
    final workflow = (job['workflowStatus'] ?? '').toString();
    final jobId = (job['jobId'] ?? job['id'] ?? '').toString();
    final domain = domainLabelTr(job);
    final isPest = isPestJob(job);
    final assigned = (job['acceptedProviderId'] ?? job['providerId'] ?? '')
        .toString();

    if (assigned.isEmpty &&
        (status == 'waiting_offers' ||
            status == 'offer_received' ||
            status == 'ready_for_offers' ||
            status == 'open')) {
      return CurrentActionResult(
        actorKey: actorKey,
        workspace: workspace,
        subjectType: 'job',
        subjectId: jobId,
        currentStateKey: status,
        currentPrimaryActionKey: CurrentActionKeys.offerSubmit,
        labelTr: 'Teklif Ver',
        descriptionTr: '$domain talebi için teklif gönderin.',
        isExecutable: true,
        routeTarget: 'offer_submit',
      );
    }

    if (assigned.isEmpty) {
      return CurrentActionResult(
        actorKey: actorKey,
        workspace: workspace,
        subjectType: 'job',
        subjectId: jobId,
        currentStateKey: status,
        currentPrimaryActionKey: CurrentActionKeys.waitForAssignment,
        labelTr: 'Atama bekleniyor',
        descriptionTr: 'Atama tamamlanana kadar saha adımları açılmaz.',
        isExecutable: false,
      );
    }

    switch (status) {
      case 'assigned':
      case 'payment_received':
      case 'odemeAlindi':
      case 'ready_for_travel':
        return CurrentActionResult(
          actorKey: actorKey,
          workspace: workspace,
          subjectType: 'job',
          subjectId: jobId,
          currentStateKey: status,
          currentPrimaryActionKey: CurrentActionKeys.travelToJob,
          labelTr: 'Yola Çık',
          descriptionTr: 'Adrese doğru yola çıkın.',
          isExecutable: true,
          addressAccess: AddressAccessClassification.fullAuthorized,
          routeTarget: 'execution_depart',
        );
      case 'on_the_way':
        return CurrentActionResult(
          actorKey: actorKey,
          workspace: workspace,
          subjectType: 'job',
          subjectId: jobId,
          currentStateKey: status,
          currentPrimaryActionKey: CurrentActionKeys.arriveAtJob,
          labelTr: 'Ulaştım',
          descriptionTr: 'Adrese ulaştığınızı bildirin.',
          isExecutable: true,
          addressAccess: AddressAccessClassification.fullAuthorized,
          routeTarget: 'execution_arrive',
        );
      case 'arrived':
        return CurrentActionResult(
          actorKey: actorKey,
          workspace: workspace,
          subjectType: 'job',
          subjectId: jobId,
          currentStateKey: status,
          currentPrimaryActionKey: CurrentActionKeys.startWork,
          labelTr: 'Başladım',
          descriptionTr: 'Sahada çalışmaya başlayın.',
          isExecutable: true,
          addressAccess: AddressAccessClassification.fullAuthorized,
          routeTarget: 'execution_start',
        );
      case 'started':
        return CurrentActionResult(
          actorKey: actorKey,
          workspace: workspace,
          subjectType: 'job',
          subjectId: jobId,
          currentStateKey: status,
          currentPrimaryActionKey: CurrentActionKeys.uploadBeforeEvidence,
          labelTr: 'Başlangıç Kanıtlarını Yükle',
          descriptionTr: 'Uygulama / bakım öncesi kanıtları yükleyin.',
          isExecutable: true,
          addressAccess: AddressAccessClassification.fullAuthorized,
          routeTarget: 'evidence_before',
        );
      case 'in_progress':
        if (workflow == 'before_evidence_done' ||
            workflow == 'checklist_pending') {
          return CurrentActionResult(
            actorKey: actorKey,
            workspace: workspace,
            subjectType: 'job',
            subjectId: jobId,
            currentStateKey: status,
            currentPrimaryActionKey: isPest
                ? 'pest_application_details'
                : 'periodic_checklist',
            labelTr: isPest
                ? 'Uygulama Bilgilerini Tamamla'
                : 'Kontrol Listesini Tamamla',
            descriptionTr: isPest
                ? 'Ürün, alan ve güvenlik alanlarını doldurun.'
                : 'Bakım kontrol listesini tamamlayın.',
            isExecutable: true,
            addressAccess: AddressAccessClassification.fullAuthorized,
          );
        }
        return CurrentActionResult(
          actorKey: actorKey,
          workspace: workspace,
          subjectType: 'job',
          subjectId: jobId,
          currentStateKey: status,
          currentPrimaryActionKey: CurrentActionKeys.uploadAfterEvidence,
          labelTr: 'Bitiş Kanıtlarını Yükle',
          descriptionTr: 'İş bitiş kanıtlarını yükleyin.',
          isExecutable: true,
          addressAccess: AddressAccessClassification.fullAuthorized,
          routeTarget: 'evidence_after',
        );
      case 'work_completed':
      case 'evidence_complete':
        return CurrentActionResult(
          actorKey: actorKey,
          workspace: workspace,
          subjectType: 'job',
          subjectId: jobId,
          currentStateKey: status,
          currentPrimaryActionKey: isPest
              ? 'pest_application_report'
              : 'periodic_visit_report',
          labelTr: isPest ? 'Raporu Gönder' : 'Bakım Raporunu Gönder',
          descriptionTr: isPest
              ? 'Uygulama raporunu gönderin. Rapor olmadan ziyaret kapanmaz.'
              : 'Bakım raporunu gönderin. Rapor olmadan ziyaret kapanmaz.',
          isExecutable: true,
          addressAccess: AddressAccessClassification.fullAuthorized,
        );
      default:
        if (workflow == 'report_submitted') {
          return CurrentActionResult(
            actorKey: actorKey,
            workspace: workspace,
            subjectType: 'job',
            subjectId: jobId,
            currentStateKey: status,
            currentPrimaryActionKey: CurrentActionKeys.waitForCustomer,
            labelTr: 'Müşteri onayı bekleniyor',
            descriptionTr: 'Rapor incelemesi tamamlanana kadar bekleyin.',
            isExecutable: false,
          );
        }
        return null;
    }
  }

  /// Customer / corporate primary CTA for regulated jobs.
  static CurrentActionResult? forCustomer({
    required String actorKey,
    required Map<String, dynamic> job,
    String workspace = 'customer',
  }) {
    if (!isPestJob(job) && !isPeriodicJob(job)) return null;

    final status = (job['status'] ?? '').toString();
    final jobId = (job['jobId'] ?? job['id'] ?? '').toString();
    final payment = (job['paymentStatus'] ?? '').toString();

    if (status == 'customer_review' ||
        (job['workflowStatus'] ?? '').toString() == 'report_submitted') {
      return CurrentActionResult(
        actorKey: actorKey,
        workspace: workspace,
        subjectType: 'job',
        subjectId: jobId,
        currentStateKey: 'customer_review',
        currentPrimaryActionKey: 'regulated_report_review',
        labelTr: 'Raporu İncele',
        descriptionTr: 'Raporu inceleyip onaylayın veya düzeltme talep edin.',
        isExecutable: true,
        routeTarget: 'regulated_report_review',
      );
    }

    if (status == 'payment_pending' ||
        (payment != 'odemeAlindi' &&
            payment != 'paid' &&
            payment != 'succeeded' &&
            (job['acceptedOfferId'] ?? '').toString().isNotEmpty)) {
      return CurrentActionResult(
        actorKey: actorKey,
        workspace: workspace,
        subjectType: 'job',
        subjectId: jobId,
        currentStateKey: 'payment_pending',
        currentPrimaryActionKey: CurrentActionKeys.completePayment,
        labelTr: 'Ödemeyi Tamamla',
        descriptionTr: 'Ödemeyi tamamlayarak atamayı etkinleştirin.',
        isExecutable: true,
        routeTarget: 'payment_initiate',
      );
    }

    if (status == 'waiting_offers' ||
        status == 'offer_received' ||
        status == 'offer_submitted') {
      return CurrentActionResult(
        actorKey: actorKey,
        workspace: workspace,
        subjectType: 'job',
        subjectId: jobId,
        currentStateKey: status,
        currentPrimaryActionKey: CurrentActionKeys.reviewOffers,
        labelTr: 'Teklifi İncele',
        descriptionTr: 'Gelen teklifi inceleyip kabul edin.',
        isExecutable: true,
        routeTarget: 'offer_accept',
      );
    }

    return null;
  }

  /// Plan-level corporate actions.
  static CurrentActionResult forPlan({
    required String actorKey,
    required Map<String, dynamic> plan,
    String role = 'requester',
  }) {
    final status = (plan['status'] ?? 'active').toString();
    final planId = (plan['planId'] ?? plan['id'] ?? '').toString();
    final kind = (plan['kind'] ?? 'preventive_maintenance').toString();
    final domain = kind == 'authorized_periodic_inspection'
        ? 'Yetkili resmi kontrol planı'
        : 'Önleyici periyodik bakım planı';

    if (status == 'paused') {
      if (role == 'admin' ||
          role == 'owner' ||
          actorKey.contains('corporate_admin') ||
          actorKey.contains('corporate_owner')) {
        return CurrentActionResult(
          actorKey: actorKey,
          workspace: 'corporate',
          subjectType: 'plan',
          subjectId: planId,
          currentStateKey: 'paused',
          currentPrimaryActionKey: 'plan_resume',
          labelTr: 'Planı Devam Ettir',
          descriptionTr: '$domain duraklatıldı. Devam ettirin.',
          isExecutable: true,
        );
      }
      return CurrentActionResult(
        actorKey: actorKey,
        workspace: 'corporate',
        subjectType: 'plan',
        subjectId: planId,
        currentStateKey: 'paused',
        currentPrimaryActionKey: CurrentActionKeys.waitForCustomer,
        labelTr: 'Plan duraklatıldı',
        descriptionTr: 'Yetkili kullanıcı planı devam ettirene kadar bekleyin.',
        isExecutable: false,
      );
    }

    if (status == 'cancelled' || status == 'completed') {
      return CurrentActionResult(
        actorKey: actorKey,
        workspace: 'corporate',
        subjectType: 'plan',
        subjectId: planId,
        currentStateKey: status,
        currentPrimaryActionKey: CurrentActionKeys.viewCompletedSummary,
        labelTr: status == 'cancelled'
            ? 'Plan iptal edildi'
            : 'Plan tamamlandı',
        descriptionTr: domain,
        isExecutable: false,
      );
    }

    return CurrentActionResult(
      actorKey: actorKey,
      workspace: 'corporate',
      subjectType: 'plan',
      subjectId: planId,
      currentStateKey: 'active',
      currentPrimaryActionKey: 'generate_occurrence',
      labelTr: 'Ziyareti Oluştur',
      descriptionTr: 'Vadesi gelen ziyareti bir kez oluşturun.',
      isExecutable: true,
      routeTarget: 'generate_occurrence',
    );
  }
}
