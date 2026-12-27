import 'package:cleanza/widgets/auth/phone_verification_sheet.dart';
// ignore: depend_on_referenced_packages
import 'package:firebase_core_platform_interface/test.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl_phone_field/intl_phone_field.dart';

Future<void> _pumpSheet(WidgetTester tester) => tester.pumpWidget(
  const ProviderScope(
    child: MaterialApp(
      home: Scaffold(
        body: PhoneVerificationSheet(title: 'Test', showGoogleOption: true),
      ),
    ),
  ),
);

void main() {
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    setupFirebaseCoreMocks();
    await Firebase.initializeApp();
  });

  testWidgets(
    'iPhone asks for the phone only: no Google without Apple beside it',
    (tester) async {
      await _pumpSheet(tester);

      expect(find.text('Google ile devam et'), findsNothing);
      expect(find.text('veya telefon numarasıyla'), findsNothing);
      expect(find.byType(IntlPhoneField), findsOneWidget);
    },
    variant: TargetPlatformVariant.only(TargetPlatform.iOS),
  );

  testWidgets(
    'Android keeps Google above the phone field',
    (tester) async {
      await _pumpSheet(tester);

      expect(find.text('Google ile devam et'), findsOneWidget);
      expect(find.byType(IntlPhoneField), findsOneWidget);
    },
    variant: TargetPlatformVariant.only(TargetPlatform.android),
  );
}
