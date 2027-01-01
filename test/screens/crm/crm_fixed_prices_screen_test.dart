import 'package:cleanza/features/fixed_prices/fixed_price_models.dart';
import 'package:cleanza/features/fixed_prices/fixed_price_service.dart';
import 'package:cleanza/models/staff_model.dart';
import 'package:cleanza/screens/crm/crm_fixed_prices_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

final _staff = StaffModel(
  uid: 'staff-1',
  email: 'staff@cleanza.test',
  role: 'customer_support_agent',
  isActive: true,
  permissions: StaffPermissions(scopes: const {}),
);

Map<String, Object?> _usta(
  String name,
  String city,
  String status, {
  List<Map<String, Object>> prices = const [],
  List<Map<String, Object>> fees = const [],
  Map<String, bool>? reminder,
  Map<String, Object?> extra = const {},
}) =>
    {
      'providerId': name,
      'name': name,
      'city': city,
      'services': ['Su Tesisatı'],
      'status': status,
      if (reminder != null) 'reminder': reminder,
      'jobCount': 5,
      'prices': prices,
      'fees': fees,
      'confirmedAtMs': prices.isEmpty ? null : DateTime(2026, 12, 27, 12).millisecondsSinceEpoch,
      ...extra,
    };

class _FakeService implements FixedPriceService {
  _FakeService({this.fail = false});
  bool fail;
  String? contacted;

  @override
  Future<void> markContacted(String providerId) async => contacted = providerId;

  @override
  Future<FixedPriceStaffList> listForStaff() async {
    if (fail) throw Exception('offline');
    final ustas = [
      _usta('Ali Kaya', 'İzmir', 'ready', prices: [
        {'title': 'Sifon değişimi', 'amount': 600},
      ], fees: [
        {'district': 'Bornova', 'amount': 250},
        {'district': 'Buca', 'amount': 0},
      ], reminder: {'seen': true, 'opened': true, 'completed': true},
          extra: {'seen': 24, 'orders': 0, 'callReason': contacted == null ? 'seen_no_order' : null}),
      _usta('Can Demir', 'İzmir', 'partial', prices: [
        {'title': 'Sifon değişimi', 'amount': 500},
      ], reminder: {'seen': true, 'opened': false, 'completed': false}),
      _usta('Deniz Ak', 'İzmir', 'none'),
      _usta('Efe Can', 'Manisa', 'none', extra: {'callReason': 'none'}),
      _usta('Filiz Su', '', 'none'),
    ].map(FixedPriceEntry.fromMap).toList();
    return (
      ustas: ustas,
      gaps: [(title: 'Raf takma', city: 'Manisa', district: 'Akhisar', count: 7)],
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<void> _pump(WidgetTester tester, _FakeService service) async {
  tester.view.physicalSize = const Size(400, 1400);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [fixedPriceServiceProvider.overrideWithValue(service)],
      child: MaterialApp(home: CrmFixedPricesScreen(staff: _staff)),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('the call list: whom, why, and off it once spoken to', (tester) async {
    final service = _FakeService();
    await _pump(tester, service);
    expect(find.text('Raf takma, Akhisar (Manisa): 7 arama'), findsOneWidget);
    await tester.tap(find.text('Bugün aranacaklar (2)'));
    await tester.pumpAndSettle();
    expect(find.text('Can Demir'), findsNothing);
    expect(find.text('Efe Can'), findsOneWidget);
    expect(find.textContaining('30 günde 24 kez gösterildi, sipariş gelmedi'), findsOneWidget);
    await tester.tap(find.text('Ali Kaya'));
    await tester.pumpAndSettle();
    await tester.tap(find.textContaining('Görüşüldü'));
    await tester.pumpAndSettle();
    expect(service.contacted, 'Ali Kaya');
    expect(find.text('Bugün aranacaklar (1)'), findsOneWidget);
    expect(find.text('Ali Kaya'), findsNothing);
  });

  testWidgets('opens on all provinces, and narrows by province and status', (tester) async {
    await _pump(tester, _FakeService());
    expect(find.text('Hepsi (5)'), findsOneWidget);
    await tester.tap(find.text('Tüm iller'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('İzmir').last);
    await tester.pumpAndSettle();
    expect(find.text('Hepsi (3)'), findsOneWidget);
    expect(find.text('Fiyat girdi (1)'), findsOneWidget);
    expect(find.text('Kartı gören usta: 2'), findsOneWidget);
    expect(find.text('Butona basan usta: 1'), findsOneWidget);
    expect(find.text('Kartı gördükten sonra fiyat girişini tamamlayan usta: 1'), findsOneWidget);
    expect(find.text('Efe Can'), findsNothing);
    await tester.tap(find.text('Girmedi (1)'));
    await tester.pumpAndSettle();
    expect(find.text('Deniz Ak'), findsOneWidget);
    expect(find.text('Ali Kaya'), findsNothing);
  });

  testWidgets('an usta with no province is not lost', (tester) async {
    await _pump(tester, _FakeService());
    await tester.tap(find.text('Tüm iller'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('İli yazılmamış').last);
    await tester.pumpAndSettle();
    expect(find.text('Filiz Su'), findsOneWidget);
    expect(find.text('Hepsi (1)'), findsOneWidget);
  });

  testWidgets('says what is missing and shows the saved amounts', (tester) async {
    await _pump(tester, _FakeService());
    expect(find.textContaining('ilçe servis ücreti yok'), findsOneWidget);
    await tester.tap(find.text('Ali Kaya'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Sifon değişimi: 600 TL'), findsOneWidget);
    expect(find.textContaining('Buca ücretsiz'), findsOneWidget);
    expect(find.text('Son kayıt: 27.12.2026'), findsOneWidget);
  });

  testWidgets('a failed load offers a retry, not an empty list', (tester) async {
    final service = _FakeService(fail: true);
    await _pump(tester, service);
    expect(find.text('Bu seçimde usta yok.'), findsNothing);
    service.fail = false;
    await tester.tap(find.byType(TextButton).first);
    await tester.pumpAndSettle();
    expect(find.text('Ali Kaya'), findsOneWidget);
  });
}
