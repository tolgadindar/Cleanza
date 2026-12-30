import 'package:cleanza/features/provider_area/provider_service_area.dart';
import 'package:cleanza/screens/crm/crm_inbox.dart';
import 'package:cleanza/screens/crm/widgets/crm_provider_area_card.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _FakeAreas extends ProviderServiceAreaService {
  final calls = <String>[];
  ServiceAreaRequest? open = const ServiceAreaRequest(
    city: 'İstanbul',
    districts: ['Kadıköy'],
  );

  @override
  Future<ServiceAreaRequest?> requestOf(String providerId) async => open;

  @override
  Future<void> approve(String providerId, ServiceAreaRequest request) async {
    calls.add('approve $providerId ${request.city} ${request.districts}');
    open = null;
  }

  @override
  Future<void> reject(String providerId, String reason) async {
    calls.add('reject $providerId $reason');
    open = null;
  }

  @override
  Future<void> setArea(
    String providerId,
    String city,
    List<String> districts,
    String reason,
  ) async => calls.add('set $providerId $city $districts $reason');
}

Future<_FakeAreas> _pump(WidgetTester tester, {bool approved = true}) async {
  tester.view.physicalSize = const Size(900, 1600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final areas = _FakeAreas();
  await tester.pumpWidget(
    ProviderScope(
      overrides: [providerServiceAreaServiceProvider.overrideWithValue(areas)],
      child: MaterialApp(
        home: Scaffold(
          body: CrmProviderAreaCard(
            providerId: 'usta1',
            city: 'İzmir',
            districts: const ['Konak'],
            approved: approved,
            onChanged: () {},
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return areas;
}

void main() {
  testWidgets('the team approves what the usta asked for', (tester) async {
    final areas = await _pump(tester);
    expect(find.text('İl değiştirmek istiyor: İstanbul (Kadıköy)'), findsOneWidget);
    await tester.tap(find.text('Onayla'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Vazgeç'));
    await tester.pumpAndSettle();
    expect(areas.calls, isEmpty);
    await tester.tap(find.text('Onayla'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Onayla').last);
    await tester.pumpAndSettle();
    expect(areas.calls, ['approve usta1 İstanbul [Kadıköy]']);
    expect(find.byKey(const Key('crm-area-request')), findsNothing);
  });

  testWidgets('a refusal needs a reason', (tester) async {
    final areas = await _pump(tester);
    await tester.tap(find.text('Reddet'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Reddet').last);
    await tester.pumpAndSettle();
    expect(areas.calls, isEmpty);
    await tester.enterText(find.byKey(const Key('crm-area-reason')), 'Ulaşamadık');
    await tester.pumpAndSettle();
    await tester.tap(find.text('Reddet').last);
    await tester.pumpAndSettle();
    expect(areas.calls, ['reject usta1 Ulaşamadık']);
  });

  testWidgets('changing by hand: old districts go with the province', (tester) async {
    final areas = await _pump(tester);
    await tester.tap(find.byKey(const Key('crm-area-edit')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('crm-area-reason')), 'Telefonda istedi');
    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Ankara').last);
    await tester.pumpAndSettle();
    expect(find.text('Konak'), findsNothing);
    await tester.tap(find.text('Kaydet'));
    await tester.pumpAndSettle();
    expect(areas.calls, isEmpty, reason: 'no district chosen yet');
    await tester.tap(find.text('Kahramankazan'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Kaydet'));
    await tester.pumpAndSettle();
    expect(areas.calls, ['set usta1 Ankara [Kahramankazan] Telefonda istedi']);
  });

  testWidgets('no manual change before the account is approved', (tester) async {
    await _pump(tester, approved: false);
    expect(find.byKey(const Key('crm-area-edit')), findsNothing);
  });

  test('inbox row', () {
    final item = crmInboxAreaRequests([
      ServiceAreaRequestRow.fromMap({
        'providerId': 'usta1',
        'name': 'Ali Usta',
        'currentCity': 'İzmir',
        'city': 'İstanbul',
        'districts': ['Kadıköy'],
        'requestedAtMs': 1000,
      }),
    ]).single;
    expect(item.id, 'usta1');
    expect(item.detail, 'İzmir yerine İstanbul (Kadıköy)');
    expect(item.createdAt, isNotNull);
  });
}
