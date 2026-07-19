import 'package:cleanza/core/orchestration/canonical_action_registry.dart';
import 'package:cleanza/core/orchestration/current_action_facade.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('CurrentActionFacade', () {
    test('resolves request_submit from registry', () {
      final snap = CurrentActionFacade.customerRequestSubmit(
        workspace: 'customer',
      );
      expect(snap.primaryActionId, 'request_submit');
      expect(snap.primaryLabelTr, isNotEmpty);
      expect(snap.isBlocked, isFalse);
      expect(CanonicalActionRegistry.byId(snap.primaryActionId), isNotNull);
    });

    test('blocked reason marks snapshot blocked', () {
      final snap = CurrentActionFacade.forAction(
        actionId: 'request_submit',
        actorKey: 'supertest:customer',
        workspace: 'customer',
        blockedReasonTr: 'Bu adım henüz kullanılamıyor.',
      );
      expect(snap.isBlocked, isTrue);
    });

    test('legacy key resolves via registry', () {
      final snap = CurrentActionFacade.forAction(
        actionId: 'customer_request_submit',
        actorKey: 'supertest:customer',
        workspace: 'customer',
      );
      expect(snap.primaryActionId, 'request_submit');
    });

    test('discovery pay and offer accept resolve from registry', () {
      final pay = CurrentActionFacade.customerDiscoveryPay(
        workspace: 'customer',
        jobId: 'job-1',
      );
      expect(pay.primaryActionId, 'discovery_pay');
      expect(pay.primaryLabelTr, isNotEmpty);

      final accept = CurrentActionFacade.customerOfferAccept(
        workspace: 'customer',
        jobId: 'job-1',
      );
      expect(accept.primaryActionId, 'offer_accept');
    });
  });
}
