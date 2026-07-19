import 'current_action_resolver.dart';
import 'current_action_result.dart';

/// Corporate workspace current-action adapter (Phase 08).
///
/// Shows only the current primary action for the role + request state.
class CorporateCurrentAction {
  CorporateCurrentAction._();

  static CurrentActionResult createRequestDirective({
    required String actorKey,
    String workspace = 'corporate',
    String? organizationId,
    bool mayCreate = true,
  }) {
    if (!mayCreate) {
      return CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: actorKey,
          workspace: workspace,
          subjectType: 'organization',
          subjectId: organizationId,
          wrongOrganization: true,
        ),
      );
    }
    return const CurrentActionResult(
      actorKey: 'supertest:corporate_requester',
      workspace: 'corporate',
      subjectType: 'organization',
      currentStateKey: 'corporate_create',
      currentPrimaryActionKey: 'corporate_request_create',
      labelTr: 'Kurumsal talep oluştur',
      descriptionTr: 'Kurumsal talep oluşturmak için formu doldurup gönderin.',
      isExecutable: true,
      routeTarget: 'corporate_request_create',
    );
  }

  /// Resolve the single primary CTA for a corporate job + actor role.
  static CurrentActionResult forJob({
    required String actorKey,
    required Map<String, dynamic> job,
    String workspace = 'corporate',
    String role = 'requester',
  }) {
    final status = (job['status'] ?? '').toString();
    final approval = (job['approvalStatus'] ?? '').toString();
    final payment = (job['paymentStatus'] ?? '').toString();
    final corporateStatus = (job['corporateStatus'] ?? '').toString();
    final orgId = (job['organizationId'] ?? '').toString();
    final jobId = (job['jobId'] ?? job['id'] ?? '').toString();

    if (approval == 'pending' || status == 'approval_required') {
      if (role == 'approver' ||
          role == 'organization_owner' ||
          role == 'organization_admin' ||
          actorKey == 'supertest:corporate_approver') {
        return CurrentActionResult(
          actorKey: actorKey,
          workspace: workspace,
          subjectType: 'job',
          subjectId: jobId,
          currentStateKey: 'approval_required',
          currentPrimaryActionKey: 'corporate_approve',
          labelTr: 'Talebi onayla',
          descriptionTr: 'Onay kuyruğundaki talebi incele ve karar ver.',
          isExecutable: true,
          routeTarget: 'corporate_approve',
        );
      }
      return CurrentActionResult(
        actorKey: actorKey,
        workspace: workspace,
        subjectType: 'job',
        subjectId: jobId,
        currentStateKey: 'approval_required',
        currentPrimaryActionKey: CurrentActionKeys.waitForCustomer,
        labelTr: 'Onay bekleniyor',
        descriptionTr: 'Yetkili onaycı talebi inceleyene kadar bekleyin.',
        isExecutable: false,
        blockingReasonKey: 'awaiting_approval',
        safeBlockingMessageTr: 'Onay tamamlanmadan sonraki adımlar açılmaz.',
      );
    }

    if (status == 'payment_pending' ||
        corporateStatus == 'payment_required' ||
        (approval == 'approved' &&
            (job['acceptedOfferId'] ?? '').toString().isNotEmpty &&
            payment != 'odemeAlindi' &&
            payment != 'paid' &&
            payment != 'succeeded')) {
      if (role == 'finance' ||
          role == 'organization_owner' ||
          actorKey == 'supertest:corporate_finance') {
        return CurrentActionResult(
          actorKey: actorKey,
          workspace: workspace,
          subjectType: 'job',
          subjectId: jobId,
          currentStateKey: 'payment_required',
          currentPrimaryActionKey: 'corporate_payment',
          labelTr: 'Kurumsal mock ödeme',
          descriptionTr:
              'Onaylı teklif için finans yetkisiyle mock ödemeyi başlatın.',
          isExecutable: true,
          routeTarget: 'corporate_payment',
        );
      }
      return CurrentActionResult(
        actorKey: actorKey,
        workspace: workspace,
        subjectType: 'job',
        subjectId: jobId,
        currentStateKey: 'payment_required',
        currentPrimaryActionKey: CurrentActionKeys.waitForCustomer,
        labelTr: 'Ödeme bekleniyor',
        descriptionTr: 'Finans yetkilisi ödemeyi başlatana kadar bekleyin.',
        isExecutable: false,
        blockingReasonKey: 'awaiting_finance',
        safeBlockingMessageTr: 'Ödeme yalnızca finans yetkisiyle yapılır.',
      );
    }

    if (status == 'waiting_offers' ||
        status == 'offer_received' ||
        corporateStatus == 'offerable') {
      if (role == 'viewer' || actorKey == 'supertest:corporate_viewer') {
        return CurrentActionResult(
          actorKey: actorKey,
          workspace: workspace,
          subjectType: 'job',
          subjectId: jobId,
          currentStateKey: 'offerable',
          currentPrimaryActionKey: CurrentActionKeys.waitForCustomer,
          labelTr: 'Teklifler izleniyor',
          descriptionTr: 'Görüntüleyici teklif seçemez.',
          isExecutable: false,
          blockingReasonKey: 'viewer_readonly',
          safeBlockingMessageTr: 'Salt okunur erişim.',
        );
      }
      if ((job['acceptedOfferId'] ?? '').toString().isEmpty) {
        return CurrentActionResult(
          actorKey: actorKey,
          workspace: workspace,
          subjectType: 'job',
          subjectId: jobId,
          currentStateKey: 'offerable',
          currentPrimaryActionKey: 'corporate_offer_accept',
          labelTr: 'Teklifi seç',
          descriptionTr: 'Uygun teklifi seçerek ödeme adımına geçin.',
          isExecutable: true,
          routeTarget: 'corporate_offer_accept',
        );
      }
    }

    if (payment == 'odemeAlindi' ||
        payment == 'paid' ||
        payment == 'succeeded' ||
        job['corporateMockPaymentCompleted'] == true) {
      return CurrentActionResult(
        actorKey: actorKey,
        workspace: workspace,
        subjectType: 'job',
        subjectId: jobId,
        currentStateKey: 'execution_active',
        currentPrimaryActionKey: CurrentActionKeys.waitForCustomer,
        labelTr: 'Uygulama / rapor',
        descriptionTr:
            'Ödeme tamamlandı. Atanan sağlayıcı yürütmeyi sürdürüyor.',
        isExecutable: false,
        blockingReasonKey: 'execution_in_progress',
        safeBlockingMessageTr: 'Yürütme ve rapor durumunu buradan izleyin.',
      );
    }

    return createRequestDirective(actorKey: actorKey, organizationId: orgId);
  }
}
