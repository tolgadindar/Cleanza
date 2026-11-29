import 'package:cleanza/screens/guest_job_start_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  Future<void> dismissSheet(WidgetTester tester) async {
    // Tap the modal barrier above the sheet (top of the screen) to dismiss it
    // without picking a category — the same outcome as the startup cookie
    // banner closing over it.
    await tester.tapAt(const Offset(10, 10));
    await tester.pumpAndSettle();
  }

  testWidgets(
    'root deep link: dismissing the picker keeps a usable screen instead of a blank page',
    (tester) async {
      await tester.pumpWidget(const MaterialApp(home: GuestJobStartScreen()));
      await tester.pumpAndSettle();
      expect(find.byType(BottomSheet), findsOneWidget);

      await dismissSheet(tester);

      expect(find.byType(GuestJobStartScreen), findsOneWidget);
      expect(find.text('Hizmet seç'), findsOneWidget);

      await tester.tap(find.text('Hizmet seç'));
      await tester.pumpAndSettle();
      expect(find.byType(BottomSheet), findsOneWidget);
    },
  );

  testWidgets(
    'pushed over another screen: dismissing the picker still goes back',
    (tester) async {
      final navigatorKey = GlobalKey<NavigatorState>();
      await tester.pumpWidget(
        MaterialApp(
          navigatorKey: navigatorKey,
          home: const Scaffold(body: Text('ONCEKI EKRAN')),
        ),
      );
      navigatorKey.currentState!.push(
        MaterialPageRoute<void>(builder: (_) => const GuestJobStartScreen()),
      );
      await tester.pumpAndSettle();
      expect(find.byType(BottomSheet), findsOneWidget);

      await dismissSheet(tester);

      expect(find.byType(GuestJobStartScreen), findsNothing);
      expect(find.text('ONCEKI EKRAN'), findsOneWidget);
    },
  );
}
