import 'package:cleanza/core/errors/safe_user_error.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('SafeUserError', () {
    test('maps known reason codes', () {
      expect(
        SafeUserError.fromReasonCode('super_test_run_missing').messageTr,
        contains('Super Test'),
      );
      expect(
        SafeUserError.fromReasonCode('action_not_current').retryable,
        isFalse,
      );
    });

    test('messageFor never echoes raw exception text', () {
      final msg = SafeUserError.messageFor(
        Exception('uid=abc email=a@b.com testRunId=xyz'),
      );
      expect(msg, isNot(contains('uid=')));
      expect(msg, isNot(contains('email=')));
      expect(msg, isNot(contains('testRunId=')));
      expect(msg, SafeUserError.generalActionFailure);
    });
  });
}
