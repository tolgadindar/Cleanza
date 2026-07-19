import 'current_action_resolver.dart';
import 'current_action_result.dart';

/// Corporate workspace current-action adapter (Phase 03).
///
/// Full corporate approval / budget / recurring lifecycles belong to Phase 08.
/// The create-request CTA uses the canonical registry id
/// `corporate_request_create`. Unbuilt approval chains return waiting only.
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

  /// Phase 08 deferral — no executable primary for unbuilt approval chains.
  static CurrentActionResult deferredApprovalWaiting({
    required String actorKey,
    String workspace = 'corporate',
  }) {
    return CurrentActionResult(
      actorKey: actorKey,
      workspace: workspace,
      subjectType: 'organization',
      currentStateKey: 'corporate_approval_deferred_phase08',
      currentPrimaryActionKey: CurrentActionKeys.waitForCustomer,
      labelTr: 'Kurumsal onay bekleniyor',
      descriptionTr:
          'Kurumsal onay ve bütçe akışı Phase 08 kapsamında tamamlanacaktır.',
      isExecutable: false,
      blockingReasonKey: 'deferred_phase_08',
      safeBlockingMessageTr:
          'Bu adım henüz aktif değil. Mevcut taleplerinizi listeden takip edin.',
    );
  }
}
