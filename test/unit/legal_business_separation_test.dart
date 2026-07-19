import 'package:cleanza/core/legal/legal_action_context.dart';
import 'package:cleanza/core/legal/legal_flow_coordinator.dart';
import 'package:cleanza/core/legal/legal_prerequisite_gate.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('legal / business separation', () {
    test(
      'LegalGateOutcome distinguishes justAccepted from alreadySatisfied',
      () {
        expect(
          LegalGateOutcome.justAccepted == LegalGateOutcome.alreadySatisfied,
          isFalse,
        );
        expect(
          LegalGateOutcome.values.contains(LegalGateOutcome.justAccepted),
          isTrue,
        );
      },
    );

    test('accepted confirmation copy has no business-action language', () {
      const msg = LegalPrerequisiteGate.acceptedConfirmation;
      expect(msg, 'Sözleşmeler kabul edildi.');
      expect(msg.toLowerCase(), isNot(contains('ödeme')));
      expect(msg.toLowerCase(), isNot(contains('teklif')));
      expect(msg.toLowerCase(), isNot(contains('talep oluştur')));
      expect(msg.toLowerCase(), isNot(contains('otp')));
    });

    test(
      'LegalReturnContext is navigation-only alias of LegalActionContext',
      () {
        expect(LegalReturnContext, LegalActionContext);
      },
    );

    test('coordinator still exposes workspace reusable types', () {
      expect(LegalFlowCoordinator.workspaceReusableTypes, isNotEmpty);
    });
  });
}
