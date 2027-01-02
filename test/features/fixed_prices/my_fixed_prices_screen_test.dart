import 'package:cleanza/features/fixed_prices/fixed_price_models.dart';
import 'package:cleanza/features/fixed_prices/fixed_price_service.dart';
import 'package:cleanza/features/fixed_prices/my_fixed_prices_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

const _jobs = [
  {'id': 'klozet_kapagi', 'title': 'Klozet kapağı değişimi', 'includes': 'Takma.', 'excludes': 'Kapak.'},
  {'id': 'sifon', 'title': 'Sifon değişimi', 'includes': 'Değişim.', 'excludes': 'Sifon.'},
];

class _FakeService implements FixedPriceService {
  _FakeService({this.eligible = true, this.failLoad = false, this.accepted = false, this.secondService = false, this.tier});
  final bool secondService;
  final Map<String, Object?>? tier;
  int seen = 0;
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
              if (secondService)
                {
                  'serviceId': 'montaj',
                  'name': 'Montaj',
                  'jobs': [
                    {'id': 'raf', 'title': 'Raf montajı', 'includes': 'Montaj.', 'excludes': 'Raf.'},
                  ],
                },
            ]
          : const [],
      'prices': {'sifon': 600, if (secondService) 'raf': 300},
      'fees': {'Buca': 0},
      if (seen > 0) 'activity': {'days': 30, 'seen': seen, 'orders': 0, 'review': true},
      'stale': seen > 0,
      if (tier != null) 'tier': tier,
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

  testWidgets('shows the tier, what the next one takes and the jobs it opens', (tester) async {
    await _pump(
      tester,
      _FakeService(tier: {
        'id': 'usta',
        'label': 'Usta',
        'next': {
          'label': 'Rozetli Usta',
          'steps': [
            {'text': '3 farklı müşterinin işini sorunsuz bitirin (1/3)', 'done': false},
          ],
        },
        'locked': [
          {'label': 'Rozetli Usta', 'jobs': ['Küvet değişimi']},
        ],
      }),
      const MyFixedPricesScreen(),
    );
    expect(find.text('Kademeniz: Usta'), findsOneWidget);
    expect(find.textContaining('(1/3)'), findsOneWidget);
    expect(find.text('Rozetli Usta olunca fiyat yazabileceğiniz işler: Küvet değişimi'), findsOneWidget);
  });

  testWidgets('a server without tiers shows no tier card', (tester) async {
    await _pump(tester, _FakeService(), const MyFixedPricesScreen());
    expect(find.byKey(const Key('usta_tier_card')), findsNothing);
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

  testWidgets('tells the usta their own numbers, and nothing before there are any', (tester) async {
    await _pump(tester, _FakeService(), const MyFixedPricesScreen());
    expect(find.byKey(const Key('fixed_price_activity')), findsNothing);
    await tester.pumpWidget(const SizedBox());
    await _pump(tester, _FakeService()..seen = 24, const MyFixedPricesScreen());
    expect(find.text('Son 30 günde fiyatlarınız 24 kez gösterildi, 0 sipariş geldi'), findsOneWidget);
    expect(find.textContaining('gözden geçirin'), findsOneWidget);
    expect(find.textContaining('müşteriye gösterilmiyor'), findsOneWidget);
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

  testWidgets('with several services a closed one keeps its price when saved', (tester) async {
    final service = _FakeService(accepted: true, secondService: true);
    await _pump(tester, service, const MyFixedPricesScreen());
    expect(find.text('Raf montajı'), findsNothing);
    expect(find.text('1 işten 1 tanesine fiyat yazdınız'), findsOneWidget);
    await tester.enterText(_field('price-klozet_kapagi'), '400');
    await tester.tap(find.text('Kaydet'));
    await tester.pump();
    expect(service.saves.single['prices'], {'klozet_kapagi': 400, 'sifon': 600, 'raf': 300});
    await tester.tap(find.text('Montaj'));
    await tester.pumpAndSettle();
    expect(find.text('Raf montajı'), findsOneWidget);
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
}
