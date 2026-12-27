import 'package:cleanza/features/fixed_prices/fixed_price_models.dart';
import 'package:cleanza/features/fixed_prices/fixed_price_service.dart';
import 'package:cleanza/features/fixed_prices/my_fixed_prices_screen.dart';
import 'package:cleanza/features/fixed_prices/public_provider_profile_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

const _jobs = [
  {'id': 'klozet_kapagi', 'title': 'Klozet kapağı değişimi', 'includes': 'Takma.', 'excludes': 'Kapak.'},
  {'id': 'sifon', 'title': 'Sifon değişimi', 'includes': 'Değişim.', 'excludes': 'Sifon.'},
];

class _FakeService implements FixedPriceService {
  _FakeService({this.eligible = true, this.failLoad = false, this.accepted = false});
  final bool eligible;
  bool failLoad;
  final bool accepted;
  final saves = <Map<String, Object?>>[];

  @override
  Future<MyFixedPrices> load() async {
    if (failLoad) throw Exception('offline');
    return MyFixedPrices.fromMap({
      'eligible': eligible,
      'city': 'İzmir',
      'services': eligible
          ? [
              {'serviceId': 'su_tesisati', 'name': 'Su Tesisatı', 'jobs': _jobs},
            ]
          : const [],
      'prices': {'sifon': 600},
      'fees': {'Buca': 0},
      'terms': {
        'version': 'v1',
        'items': ['Kural'],
        'accepted': accepted,
      },
    });
  }

  @override
  Future<List<String>> save({
    required String city,
    required Map<String, int> prices,
    required Map<String, int> fees,
    required String? acceptedTermsVersion,
    List<String> confirmedJobIds = const [],
  }) async {
    saves.add({'city': city, 'prices': prices, 'fees': fees, 'confirmed': confirmedJobIds});
    return [
      for (final e in prices.entries)
        if (e.value < 100 && !confirmedJobIds.contains(e.key)) e.key,
    ];
  }

  @override
  Future<PublicProviderProfile> publicProfile(String providerId) async => PublicProviderProfile.fromMap({
        'name': 'Mehmet K.',
        'photoUrl': null,
        'rating': 4.6,
        'reviewCount': 12,
        'city': 'İzmir',
        'services': [
          {'name': 'Su Tesisatı', 'jobs': _jobs},
        ],
        'totals': {
          'Bornova': {'klozet_kapagi': 767, 'sifon': 1003},
          'Buca': {'klozet_kapagi': 472, 'sifon': 708},
        },
      });

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<void> _pump(WidgetTester tester, _FakeService service, Widget screen) async {
  tester.view.physicalSize = const Size(400, 5000);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  // The district file is a real asset read.
  await tester.runAsync(() async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [fixedPriceServiceProvider.overrideWithValue(service)],
        child: MaterialApp(home: screen),
      ),
    );
    await Future<void>.delayed(const Duration(milliseconds: 200));
  });
  await tester.pumpAndSettle();
}

Finder _field(String key) => find.descendant(of: find.byKey(ValueKey(key)), matching: find.byType(TextField));

void main() {
  test('whole lira only', () {
    expect(parseWholeLira('1.500'), 1500);
    expect(parseWholeLira('0'), 0);
    expect(parseWholeLira('400,50'), isNull);
    expect(parseWholeLira('abc'), isNull);
    expect(customerTotalFor(400), 472);
    expect(customerTotalFor(0), isNull);
  });

  testWidgets('shows the saved list, the customer total and the three district states', (tester) async {
    await _pump(tester, _FakeService(), const MyFixedPricesScreen());
    expect(find.textContaining('Müşteri öder: 708'), findsOneWidget);
    expect(find.text('Ücretsiz gidiyorum'), findsOneWidget);
    expect(find.text('Gitmiyorum'), findsNWidgets(29));
    await tester.enterText(_field('price-klozet_kapagi'), '400');
    await tester.enterText(_field('fee-Bornova'), '250');
    await tester.pump();
    expect(find.textContaining('Müşteri öder: 472'), findsOneWidget);
    expect(find.text('Servis ücreti alıyorum'), findsOneWidget);
  });

  testWidgets('saves only after the terms, keeping 0 apart from empty', (tester) async {
    final service = _FakeService();
    await _pump(tester, service, const MyFixedPricesScreen());
    await tester.enterText(_field('fee-Bornova'), '250');
    await tester.tap(find.text('Kaydet'));
    await tester.pump();
    expect(service.saves, isEmpty);
    await tester.tap(find.byType(CheckboxListTile));
    await tester.pump();
    await tester.tap(find.text('Kaydet'));
    await tester.pump();
    expect(service.saves.single, {
      'city': 'İzmir',
      'prices': {'sifon': 600},
      'fees': {'Bornova': 250, 'Buca': 0},
      'confirmed': <String>[],
    });
    await tester.pumpAndSettle(const Duration(seconds: 5));
  });

  testWidgets('an unusual price is asked about before it is saved', (tester) async {
    final service = _FakeService(accepted: true);
    await _pump(tester, service, const MyFixedPricesScreen());
    await tester.enterText(_field('price-sifon'), '40');
    await tester.tap(find.text('Kaydet'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Fiyatlar doğru mu?'), findsOneWidget);
    await tester.tap(find.text('Evet, doğru'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(service.saves.last['confirmed'], ['sifon']);
    await tester.pumpAndSettle(const Duration(seconds: 5));
  });

  testWidgets('a list that did not load cannot be saved over', (tester) async {
    final service = _FakeService(failLoad: true);
    await _pump(tester, service, const MyFixedPricesScreen());
    expect(find.text('Kaydet'), findsNothing);
    service.failLoad = false;
    await tester.runAsync(() async {
      await tester.tap(find.text('Tekrar dene'));
      await Future<void>.delayed(const Duration(milliseconds: 200));
    });
    await tester.pumpAndSettle();
    expect(find.text('Kaydet'), findsOneWidget);
  });

  testWidgets('an usta with no matching service gets a reason, not a form', (tester) async {
    await _pump(tester, _FakeService(eligible: false), const MyFixedPricesScreen());
    expect(find.textContaining('hesabınız onaylı olmalı'), findsOneWidget);
    expect(find.text('Kaydet'), findsNothing);
  });

  testWidgets('the preview shows customer totals per district', (tester) async {
    await _pump(tester, _FakeService(), const PublicProviderProfileScreen(providerId: 'u', isPreview: true));
    expect(find.text('Mehmet K.'), findsOneWidget);
    expect(find.textContaining('767'), findsOneWidget);
    await tester.tap(find.text('Bornova'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Buca').last);
    await tester.pumpAndSettle();
    expect(find.textContaining('472'), findsOneWidget);
  });
}
