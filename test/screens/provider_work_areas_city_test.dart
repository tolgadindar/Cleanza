import 'package:cleanza/core/theme/app_theme.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/screens/provider_work_areas_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('an usta who had to pick İzmir can move to İstanbul', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          currentUserModelProvider.overrideWith(
            (ref) => Stream.value(
              UserModel(
                uid: 'usta1',
                email: 'usta@example.com',
                userType: 'provider',
                createdAt: DateTime(2026, 12, 10),
                serviceCity: 'İzmir',
                serviceDistricts: const ['Konak'],
              ),
            ),
          ),
          currentUserProvider.overrideWith((ref) => Stream.value(null)),
        ],
        child: ScreenUtilInit(
          designSize: const Size(390, 844),
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            home: const ProviderWorkAreasScreen(),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Kaydet (1 seçili)'), findsOneWidget);

    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('İstanbul').last);
    await tester.pumpAndSettle();

    expect(find.text('Konak'), findsNothing);
    expect(find.text('Kaydet (0 seçili)'), findsOneWidget);
    await tester.tap(find.text('Başakşehir'));
    await tester.pumpAndSettle();
    expect(find.text('Kaydet (1 seçili)'), findsOneWidget);
  });
}
