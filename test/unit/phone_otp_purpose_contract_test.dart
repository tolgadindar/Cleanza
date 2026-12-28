import 'dart:io';

import 'package:cleanza/services/phone_otp_service.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('the app and the server use the same purpose names', () {
    final server = File(
      'functions/src/identity/phone_otp.ts',
    ).readAsStringSync();
    expect(
      server,
      contains(
        "CUSTOMER_REQUEST_PURPOSE = '${PhoneOtpService.customerRequestPurpose}'",
      ),
    );
    expect(
      server,
      contains(
        "CUSTOMER_LOGIN_PURPOSE = '${PhoneOtpService.customerLoginPurpose}'",
      ),
    );
  });

  test('the job form and the customer sign-in send their purpose', () {
    expect(
      File(
        'lib/features/job_create/job_intake_wizard_screen.dart',
      ).readAsStringSync(),
      contains('purpose: PhoneOtpService.customerRequestPurpose'),
    );
    expect(
      File('lib/screens/login_screen.dart').readAsStringSync(),
      contains('PhoneOtpService.customerLoginPurpose'),
    );
  });
}
