import 'package:cleanza/features/job_create/job_intake_wizard_screen.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_core_platform_interface/test.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Seen live: after scrolling down in one step, the next step opened at the
/// same position with its first required question above the screen.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setupFirebaseCoreMocks();

  testWidgets('a new step opens at its first question', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await Firebase.initializeApp();
    tester.view.physicalSize = const Size(400, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      ProviderScope(
        child: ScreenUtilInit(
          designSize: const Size(390, 844),
          builder: (_, __) => const MaterialApp(
            home: JobIntakeWizardScreen(categoryName: 'Temizlik'),
          ),
        ),
      ),
    );
    await tester.pump(const Duration(seconds: 1));

    ScrollPosition position() => tester
        .state<ScrollableState>(
          find
              .descendant(
                of: find.byType(SingleChildScrollView),
                matching: find.byType(Scrollable),
              )
              .first,
        )
        .position;

    expect(position().maxScrollExtent, greaterThan(0));
    await tester.tap(find.text('Ev Temizliği').first);
    await tester.pump(const Duration(seconds: 1));
    position().jumpTo(position().maxScrollExtent);
    await tester.pump();
    await tester.tap(find.text('Devam Et'));
    await tester.pump(const Duration(seconds: 1));

    expect(find.text('Ustanın bilmesi gerekenler'), findsOneWidget);
    expect(position().pixels, 0);
  });
}
