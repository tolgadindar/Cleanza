import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('account phone verification uses the shared Netgsm OTP flow', () {
    // 2026-09-28: phone_verification_gate.dart's requireVerifiedPhoneBefore()
    // was consolidated to delegate to the shared PhoneVerificationSheet
    // (see phone_verification_sheet.dart) instead of the old standalone
    // PhoneVerificationGate widget that called PhoneOtpService directly —
    // one OTP UI implementation app-wide instead of two. The Netgsm
    // contract (never Firebase's native/carrier-filtered phone auth) still
    // holds; it now lives in the sheet this gate delegates to.
    final gateSource = File(
      'lib/widgets/phone_verification_gate.dart',
    ).readAsStringSync();
    final sheetSource = File(
      'lib/widgets/auth/phone_verification_sheet.dart',
    ).readAsStringSync();

    expect(gateSource, contains('PhoneVerificationSheet'));
    expect(gateSource, isNot(contains('RecaptchaContainer')));
    expect(gateSource, isNot(contains('PhoneAuthService')));
    expect(gateSource, isNot(contains('sendVerificationCode')));

    expect(sheetSource, contains('PhoneOtpService'));
    expect(sheetSource, contains('_phoneOtpService.sendOtp('));
    expect(sheetSource, contains('_phoneOtpService.verifyOtp('));
    expect(sheetSource, isNot(contains('RecaptchaContainer')));
    expect(sheetSource, isNot(contains('PhoneAuthService')));
    expect(sheetSource, isNot(contains('sendVerificationCode')));
  });
}
