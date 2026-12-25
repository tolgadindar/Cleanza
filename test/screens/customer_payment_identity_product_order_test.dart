import 'dart:io';

import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/screens/customer_payment_identity_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

// No Firebase in this test: the screen cannot read the account, so it asks for
// everything the payment needs. That is the worst case for a new buyer.
Future<void> _open(WidgetTester tester, {required bool forProductOrder}) async {
  // Tall enough that the whole form and its button are on screen.
  tester.view.physicalSize = const Size(800, 2000);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        // The app bar's account menu: nobody signed in.
        currentUserModelProvider.overrideWith((ref) => Stream.value(null)),
      ],
      child: ScreenUtilInit(
        designSize: const Size(390, 844),
        child: MaterialApp(
          home: CustomerPaymentIdentityScreen(forProductOrder: forProductOrder),
        ),
      ),
    ),
  );
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 100));
}

void main() {
  testWidgets('a product order is never asked for a TC Kimlik No', (tester) async {
    await _open(tester, forProductOrder: true);
    expect(find.text('TC Kimlik No'), findsNothing);
    expect(find.text('Ad'), findsOneWidget);
    expect(find.text('Soyad'), findsOneWidget);
    expect(find.text('Şehir'), findsOneWidget);
    expect(find.text('Fatura adresi (açık adres)'), findsOneWidget);

    // An empty form is stopped by the fields that remain, none of them the TC.
    await tester.tap(find.text('Kaydet ve Ödemeye Geç'));
    await tester.pump();
    expect(find.text('Ad zorunludur.'), findsOneWidget);
    expect(find.text('TC Kimlik No zorunludur.'), findsNothing);
  });

  testWidgets('a service payment still asks for it', (tester) async {
    await _open(tester, forProductOrder: false);
    expect(find.text('TC Kimlik No'), findsOneWidget);
    await tester.tap(find.text('Kaydet ve Ödemeye Geç'));
    await tester.pump();
    expect(find.text('TC Kimlik No zorunludur.'), findsOneWidget);
  });

  test('only a product job skips it at checkout, and the server is told so', () {
    final payment = File('lib/services/payment_service.dart').readAsStringSync();
    expect(payment, contains('final forProductOrder = job.isProductInstallOrder;'));
    expect(
      RegExp(r'CustomerPaymentIdentityScreen\(\s*forProductOrder: forProductOrder').hasMatch(payment),
      isTrue,
    );
    expect(payment, isNot(contains('const CustomerPaymentIdentityScreen()')));
    final service = File('lib/services/firestore_service.dart').readAsStringSync();
    expect(service, contains("if (forProductOrder) 'forProductOrder': true,"));
  });
}
