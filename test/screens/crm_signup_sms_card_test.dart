import 'package:cleanza/screens/crm/widgets/crm_signup_sms_card.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

// The spinner keeps turning while the dialog is open: pumpAndSettle would hang.
Future<void> _settle(WidgetTester tester) async {
  for (var i = 0; i < 5; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<List<bool>> _pump(WidgetTester tester, {required int eligible}) async {
  final calls = <bool>[];
  await tester.pumpWidget(
    ScreenUtilInit(
      designSize: const Size(390, 844),
      child: MaterialApp(
        home: Scaffold(
          body: CrmSignupSmsCard(
            send: ({required bool dryRun}) async {
              calls.add(dryRun);
              return dryRun
                  ? {
                      'eligible': eligible,
                      'sampleText': 'Örnek SMS',
                      'skipped': {'has_account': 3},
                    }
                  : {'sent': eligible, 'failed': 0};
            },
          ),
        ),
      ),
    ),
  );
  await _settle(tester);
  await tester.tap(find.text('Hesap bağlantısı SMS\'i'));
  await _settle(tester);
  return calls;
}

void main() {
  testWidgets('shows the count first and sends nothing on cancel', (
    tester,
  ) async {
    final calls = await _pump(tester, eligible: 5);
    expect(find.text('SMS 5 kişiye gidecek'), findsOneWidget);
    expect(find.text('Örnek SMS'), findsOneWidget);
    expect(find.text('3 kişi: zaten hesabı var'), findsOneWidget);

    await tester.tap(find.text('Vazgeç'));
    await _settle(tester);
    expect(calls, [true]);
  });

  testWidgets('sends only after the second tap', (tester) async {
    final calls = await _pump(tester, eligible: 5);
    await tester.tap(find.text('SMS gönder'));
    await _settle(tester);
    expect(calls, [true, false]);
    expect(find.text('5 SMS gönderildi.'), findsOneWidget);
  });

  testWidgets('offers no send button when nobody is eligible', (tester) async {
    await _pump(tester, eligible: 0);
    expect(find.text('Şu an SMS gönderilecek kimse yok'), findsOneWidget);
    expect(find.text('SMS gönder'), findsNothing);
  });
}
