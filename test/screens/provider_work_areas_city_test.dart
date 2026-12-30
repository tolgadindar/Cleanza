import 'package:cleanza/core/theme/app_theme.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/features/provider_area/provider_service_area.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/screens/provider_work_areas_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

class _FakeAreas extends ProviderServiceAreaService {
  final saves = <(String, List<String>)>[];
  ServiceAreaRequest? open;

  @override
  Future<ServiceAreaRequest?> openRequest() async => open;

  @override
  Future<({bool saved, ServiceAreaRequest? request})> save(
    String city,
    List<String> districts,
  ) async {
    saves.add((city, districts));
    if (city == 'Ankara') return (saved: true, request: open);
    open = ServiceAreaRequest(city: city, districts: districts);
    return (saved: false, request: open);
  }

  @override
  Future<void> withdraw() async => open = null;
}

void main() {
  testWidgets(
    'an approved usta: districts at once, another province asks the team',
    (tester) async {
      tester.view.physicalSize = const Size(390, 3000);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final areas = _FakeAreas();
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            providerServiceAreaServiceProvider.overrideWithValue(areas),
            currentUserModelProvider.overrideWith(
              (ref) => Stream.value(
                UserModel(
                  uid: 'usta1',
                  email: 'usta@example.com',
                  userType: 'provider',
                  createdAt: DateTime(2026, 12, 10),
                  providerStatus: 'approved',
                  isProviderApproved: true,
                  serviceCity: 'Ankara',
                  // The old name, and one left over from another province.
                  serviceDistricts: const ['Kazan', 'Konak'],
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
      await tester.tap(find.text('Mamak'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Kaydet (2 seçili)'));
      await tester.pumpAndSettle(const Duration(seconds: 1));
      expect(areas.saves.single.$1, 'Ankara');
      expect(areas.saves.single.$2, ['Kahramankazan', 'Mamak']);

      await tester.tap(find.byType(DropdownButtonFormField<String>));
      await tester.pumpAndSettle();
      await tester.tap(find.text('İstanbul').last);
      await tester.pumpAndSettle();
      expect(find.text('Mamak'), findsNothing);
      expect(find.textContaining('ekibimiz onaylar'), findsOneWidget);
      await tester.tap(find.text('Kadıköy'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Onaya gönder (1 seçili)'));
      await tester.pumpAndSettle(const Duration(seconds: 1));
      expect(areas.saves.last.$1, 'İstanbul');
      expect(areas.saves.last.$2, ['Kadıköy']);
      expect(
        find.text('Onay bekleyen il değişikliği: İstanbul (Kadıköy)'),
        findsOneWidget,
      );

      await tester.tap(find.text('Talebimi geri al'));
      await tester.pumpAndSettle(const Duration(seconds: 1));
      expect(find.byKey(const Key('service-area-request')), findsNothing);
    },
  );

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
