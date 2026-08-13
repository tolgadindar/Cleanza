import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('account phone verification uses the shared Netgsm OTP flow', () {
    final source = File(
      'lib/widgets/phone_verification_gate.dart',
    ).readAsStringSync();

    expect(source, contains('PhoneOtpService'));
    expect(source, contains('await _phoneOtp.sendOtp(normalized)'));
    expect(source, contains('await _phoneOtp.verifyOtp('));
    expect(source, isNot(contains('RecaptchaContainer')));
    expect(source, isNot(contains('PhoneAuthService')));
    expect(source, isNot(contains('sendVerificationCode')));
  });
}
