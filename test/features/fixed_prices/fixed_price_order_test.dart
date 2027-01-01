import 'dart:async';

import 'package:cleanza/core/locality/locality_service.dart';
import 'package:cleanza/core/marketplace/customer_open_jobs.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/features/fixed_prices/fixed_price_models.dart';
import 'package:cleanza/features/fixed_prices/fixed_price_order.dart';
import 'package:cleanza/features/fixed_prices/fixed_price_order_screen.dart';
import 'package:cleanza/features/fixed_prices/fixed_price_service.dart';
import 'package:cleanza/features/fixed_prices/provider_fixed_orders_screen.dart';
import 'package:cleanza/features/fixed_prices/provider_prices_tab.dart';
import 'package:cleanza/features/job_create/job_intake_registry.dart';
import 'package:cleanza/features/job_create/job_intake_state.dart';
import 'package:cleanza/features/job_create/models/job_intake_models.dart';
import 'package:cleanza/features/job_create/models/job_media_models.dart';
import 'package:cleanza/features/job_create/widgets/intake_scheduling_step.dart';
import 'package:cleanza/features/products/product_marketplace_models.dart';
import 'package:cleanza/features/products/product_marketplace_service.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

/// getPublicProviderProfile's answer: two orderable jobs, orders open in Buca.
Map<String, Object?> _profile({bool open = true}) => {
      'name': 'Ali K.',
      'city': 'Ankara',
      'services': [
        {
          'name': 'Montaj',
          'jobs': [
            {'id': 'raf', 'title': 'Raf takma', 'includes': 'Takma.', 'excludes': 'Raf.'},
          ],
        },
        {
          'name': 'Elektrik',
          'jobs': [
            {'id': 'priz', 'title': 'Priz değişimi', 'includes': 'Değişim.', 'excludes': 'Priz.'},
            {'id': 'pano', 'title': 'Pano işi', 'includes': 'x', 'excludes': 'y'},
          ],
        },
      ],
      'totals': {
        'Buca': {'raf': 590, 'priz': 472, 'pano': 900},
        'Bornova': {'raf': 700, 'priz': 500, 'pano': 950},
      },
      'order': open
          ? {
              'districts': ['Buca'],
              'maxQuantity': 2,
              'jobs': [
                {
                  'id': 'raf',
                  'questions': [
                    {
                      'id': 'duvar',
                      'text': 'Duvar nasıl?',
                      'options': [
                        {'id': 'beton', 'label': 'Beton'},
                        {'id': 'alci', 'label': 'Alçıpan', 'blocks': 'Alçıpan bu fiyata dahil değil.'},
                      ],
                    },
                  ],
                },
                {'id': 'priz', 'questions': <Object>[]},
              ],
            }
          : null,
    };

class _FakeService implements FixedPriceService {
  _FakeService({this.open = true});
  final bool open;
  final quotes = <Map<String, int>>[];
  final pending = <Completer<FixedPriceQuote>>[];
  FixedPriceFeeConsent? feeConsent = const FixedPriceFeeConsent(version: 'v1', fee: 200, text: '200 TL ustada kalabilir');
  bool holdQuotes = false;
  String? response;
  bool waiting = true;

  @override
  Future<PublicProviderPrices> publicPrices(String providerId) async =>
      PublicProviderPrices.fromMap(_profile(open: open));

  @override
  Future<FixedPriceQuote> quoteOrder({
    required String providerId,
    required String district,
    required Map<String, int> quantities,
  }) {
    quotes.add(quantities);
    final answer = Completer<FixedPriceQuote>();
    pending.add(answer);
    if (!holdQuotes) {
      answer.complete((total: quantities.values.fold<num>(0, (a, b) => a + b) * 500, feeConsent: feeConsent));
    }
    return answer.future;
  }

  @override
  Future<ProviderFixedOrders> myOrders() async => ProviderFixedOrders.fromMap({
        'orders': [
          {
            'jobId': 'j1',
            'status': waiting ? 'waiting' : 'approved',
            'title': 'Raf takma x 2',
            'place': 'Buca, İzmir',
            'items': [
              {'jobId': 'raf', 'title': 'Raf takma', 'quantity': 2, 'unitPrice': 300},
            ],
            'answers': ['Duvar nasıl? Beton'],
            'serviceFee': 200,
            'providerAmount': 800,
            'expiresAtMs': DateTime(2027, 1, 5, 14, 30).millisecondsSinceEpoch,
          },
        ],
        'reasons': {'busy': 'Bu tarihte müsait değilim', 'scope': 'Kapsam dışı'},
      });

  @override
  Future<void> respondToOrder(String jobId, {String? declineReason}) async =>
      response = '$jobId ${declineReason ?? 'ok'}';

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _NoProducts implements ProductMarketplaceService {
  @override
  Stream<List<ProductListing>> watchActiveListings({required bool testAccount, String? providerId}) =>
      Stream.value(const []);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<void> _pump(WidgetTester tester, _FakeService service, Widget home) async {
  tester.view.physicalSize = const Size(390, 1800);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        fixedPriceServiceProvider.overrideWithValue(service),
        productMarketplaceServiceProvider.overrideWithValue(_NoProducts()),
        currentUserModelProvider.overrideWith(
          (ref) => Stream.value(UserModel.fromMap({'uid': 'c', 'city': 'İzmir', 'district': 'Buca'})),
        ),
        jobByIdProvider('j1').overrideWith((ref) => Stream.value(null)),
      ],
      child: ScreenUtilInit(designSize: const Size(390, 844), builder: (_, __) => MaterialApp(home: home)),
    ),
  );
  await tester.pumpAndSettle();
}

FilledButton _button(WidgetTester tester, String label) =>
    tester.widget<FilledButton>(find.widgetWithText(FilledButton, label));

FixedPriceOrderDraft _draft({String usta = 'Ali K.'}) => FixedPriceOrderDraft(
      providerId: 'u',
      providerName: usta,
      city: 'Ankara',
      district: 'Buca',
      categoryName: 'Montaj',
      title: 'Raf takma (2 adet)',
      quantities: const {'raf': 2},
      answers: const {
        'raf': {'duvar': 'beton'},
      },
      answerLines: const {'Duvar nasıl?': 'Beton'},
      total: 1000,
    );

void main() {
  group('Fiyatlar tab', () {
    Future<void> tab(WidgetTester tester, {bool open = true, bool preview = false, String district = 'Buca'}) => _pump(
          tester,
          _FakeService(open: open),
          Scaffold(body: ProviderPricesTab(providerId: 'u', isPreview: preview, initialDistrict: district)),
        );

    testWidgets('sells only the jobs on the order list', (tester) async {
      await tab(tester);
      expect(find.text('Bu fiyata sipariş ver'), findsNWidgets(2));
    });

    testWidgets('sells nothing while ordering is closed, in another district or in the preview', (tester) async {
      await tab(tester, open: false);
      expect(find.text('Bu fiyata sipariş ver'), findsNothing);
      expect(find.text('Raf takma'), findsOneWidget);
    });

    testWidgets('sells nothing in a district that is not open', (tester) async {
      await tab(tester, district: 'Bornova');
      expect(find.text('Bu fiyata sipariş ver'), findsNothing);
    });

    testWidgets('sells nothing on the own page of the usta', (tester) async {
      await tab(tester, preview: true);
      expect(find.text('Bu fiyata sipariş ver'), findsNothing);
    });
  });

  group('Order screen', () {
    FixedPriceOrderScreen screen(void Function(FixedPriceOrderDraft) onContinue) => FixedPriceOrderScreen(
          providerId: 'u',
          prices: PublicProviderPrices.fromMap(_profile()),
          district: 'Buca',
          firstJobId: 'raf',
          onContinue: onContinue,
        );

    testWidgets('continues only with every question answered, and passes on what was seen', (tester) async {
      final service = _FakeService();
      FixedPriceOrderDraft? draft;
      await _pump(tester, service, screen((d) => draft = d));
      expect(_button(tester, 'Fotoğraf ve adrese geç').onPressed, isNull);

      await tester.tap(find.text('Beton'));
      await tester.tap(find.byTooltip('Artır'));
      await tester.pumpAndSettle();
      // Two is the most the server takes.
      expect(tester.widget<IconButton>(find.widgetWithIcon(IconButton, Icons.add_circle_outline)).onPressed, isNull);
      // The service fee needs its own yes.
      expect(_button(tester, 'Fotoğraf ve adrese geç').onPressed, isNull);
      await tester.tap(find.byKey(const Key('fee_consent')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Fotoğraf ve adrese geç'));

      expect(draft!.city, 'Ankara');
      expect(draft!.categoryName, 'Montaj');
      expect(draft!.toPayload(), {
        'providerId': 'u',
        'items': [
          {'jobId': 'raf', 'quantity': 2},
        ],
        'answers': {
          'raf': {'duvar': 'beton'},
        },
        'seenTotal': 1000,
        'feeConsent': {'version': 'v1', 'fee': 200},
      });
      expect(draft!.answerLines, {'Duvar nasıl?': 'Beton'});
    });

    testWidgets('an answer outside the scope stops the order and offers a request', (tester) async {
      await _pump(tester, _FakeService(), screen((_) => fail('must not continue')));
      await tester.tap(find.text('Alçıpan'));
      await tester.pumpAndSettle();
      expect(find.text('Alçıpan bu fiyata dahil değil.'), findsOneWidget);
      expect(find.text('Talep oluştur'), findsOneWidget);
      expect(find.text('Fotoğraf ve adrese geç'), findsNothing);
    });

    testWidgets('another fee needs another yes, no fee needs none', (tester) async {
      final service = _FakeService();
      await _pump(tester, service, screen((_) {}));
      await tester.tap(find.text('Beton'));
      await tester.tap(find.byKey(const Key('fee_consent')));
      await tester.pumpAndSettle();
      expect(_button(tester, 'Fotoğraf ve adrese geç').onPressed, isNotNull);
      service.feeConsent = const FixedPriceFeeConsent(version: 'v1', fee: 300, text: '300 TL ustada kalabilir');
      await tester.tap(find.byTooltip('Artır'));
      await tester.pumpAndSettle();
      expect(_button(tester, 'Fotoğraf ve adrese geç').onPressed, isNull);
      service.feeConsent = null;
      await tester.tap(find.byTooltip('Azalt'));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('fee_consent')), findsNothing);
      expect(_button(tester, 'Fotoğraf ve adrese geç').onPressed, isNotNull);
    });

    testWidgets('a late answer never replaces the total of the newer basket', (tester) async {
      final service = _FakeService();
      await _pump(tester, service, screen((_) {}));
      service.holdQuotes = true;
      await tester.tap(find.text('Priz değişimi'));
      await tester.pump();
      await tester.tap(find.byTooltip('Çıkar').last);
      await tester.pump();
      service.pending.last.complete((total: 500, feeConsent: null));
      service.pending[service.pending.length - 2].complete((total: 1000, feeConsent: null));
      await tester.pumpAndSettle();
      expect(service.quotes.last, {'raf': 1});
      expect(find.textContaining('500'), findsOneWidget);
      expect(find.textContaining('1.000'), findsNothing);
    });
  });

  group('Job form with an order', () {
    JobIntakeState state() =>
        JobIntakeState(categoryConfig: JobIntakeRegistry.resolve('Montaj'), fixedPriceOrder: _draft());

    test('asks only photo, time and address', () {
      expect(state().steps.map((s) => s.kind), [
        WizardStepKind.media,
        WizardStepKind.scheduling,
        WizardStepKind.locationAddress,
        WizardStepKind.summary,
      ]);
    });

    setUp(() => LocalityService.seedForTest({
          'İzmir': {
            'Buca': ['Adatepe Mah.'],
            'Bornova': ['Erzene Mah.'],
          },
          'Ankara': {
            'Buca': ['Adatepe Mah.'],
            'Bornova': ['Erzene Mah.'],
          },
        }));
    tearDown(LocalityService.resetForTest);

    test('needs a photo and an address in the priced district', () {
      final s = state()
        ..preferredDateType = 'asap'
        ..preferredTimeRange = 'any_time'
        ..neighborhood = 'Adatepe Mah.'
        ..fullAddress = '280. Sokak No 14 Daire 2';
      expect(s.validateForSubmit(), contains('fotoğraf'));
      s.pendingMedia = [PendingJobMedia(id: 'm', name: 'a.jpg', isVideo: false, bytes: Uint8List(1))];
      expect(s.validateForSubmit(), isNull);
      s.district = 'Bornova';
      s.neighborhood = 'Erzene Mah.';
      expect(s.validateStep(s.steps[2]), contains('Ankara Buca için'));
      // The same district name in another province is another place.
      s
        ..city = 'İzmir'
        ..district = 'Buca'
        ..neighborhood = 'Adatepe Mah.';
      expect(s.validateStep(s.steps[2]), contains('Ankara Buca için'));
      expect(s.resolveJobUrgency(), JobUrgency.planli);
    });

    test('the name of the usta cannot make the request look made up', () {
      final s = JobIntakeState(
        categoryConfig: JobIntakeRegistry.resolve('Montaj'),
        fixedPriceOrder: _draft(usta: 'Test U.'),
      )
        ..preferredDateType = 'asap'
        ..preferredTimeRange = 'any_time'
        ..neighborhood = 'Adatepe Mah.'
        ..fullAddress = '280. Sokak No 14 Daire 2'
        ..pendingMedia = [PendingJobMedia(id: 'm', name: 'a.jpg', isVideo: false, bytes: Uint8List(1))];
      expect(s.validateForSubmit(), isNull);
      expect(s.description, 'Montaj - Raf takma (2 adet) talebi. İşler: Raf takma (2 adet). Duvar nasıl: Beton.');
    });

    test('shows the usta, the answers and the total before sending', () {
      final lines = state().buildSummaryLines(phoneVerified: true);
      expect(lines.take(3), ['Usta: Ali K.', 'İşler: Raf takma (2 adet)', 'Duvar nasıl?: Beton']);
      expect(lines[3], contains('1.000'));
      expect(lines.join(), isNot(contains('Talep türü')));
    });
  });

  testWidgets('the time step offers no request type and no today', (tester) async {
    await _pump(
      tester,
      _FakeService(),
      Scaffold(
        body: SingleChildScrollView(
          child: IntakeSchedulingStep(
            isFixedPriceOrder: true,
            urgency: 'planli',
            preferredDateType: null,
            preferredDate: null,
            preferredTimeRange: null,
            alternativeDate: null,
            alternativeTimeRange: null,
            onUrgencyChanged: (_) {},
            onPreferredDateTypeChanged: (_) {},
            onPreferredDateChanged: (_) {},
            onPreferredTimeRangeChanged: (_) {},
            onAlternativeDateChanged: (_) {},
            onAlternativeTimeRangeChanged: (_) {},
          ),
        ),
      ),
    );
    expect(find.text('Talep türü'), findsNothing);
    expect(find.text('Bugün'), findsNothing);
    expect(find.text('Yarın'), findsOneWidget);
  });

  group('Usta page', () {
    testWidgets('shows what the usta gets and sends the reason of a refusal', (tester) async {
      final service = _FakeService();
      await _pump(tester, service, const Scaffold(body: ProviderFixedOrdersScreen()));
      expect(find.text('Raf takma x 2'), findsNWidgets(2));
      expect(find.text('Duvar nasıl? Beton'), findsOneWidget);
      expect(find.textContaining('800'), findsOneWidget);
      expect(find.textContaining('05.01.2027 14:30'), findsOneWidget);
      await tester.tap(find.text('Bu işi alamam'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Kapsam dışı'));
      await tester.pumpAndSettle();
      expect(service.response, 'j1 scope');
    });

    testWidgets('an approved order has no buttons, and the banner is gone', (tester) async {
      final service = _FakeService()..waiting = false;
      await _pump(tester, service, const ProviderFixedOrdersScreen());
      expect(find.text('Siparişi onayla'), findsNothing);
      expect(find.textContaining('ödemesi bekleniyor'), findsOneWidget);
      await _pump(tester, service, const Scaffold(body: ProviderFixedOrdersBanner()));
      expect(find.byType(ListTile), findsNothing);
    });
  });

  test('the customer reads whose turn it is', () {
    JobCard job(int offers) => JobCard.fromMap({
          'id': 'j',
          'status': offers > 0 ? 'offer_received' : 'waiting_offers',
          'offerCount': offers,
          'fixedPriceOrder': {'status': 'waiting'},
        });
    expect(CustomerOpenJobs.statusLine(job(0)), 'Ustanızın onayı bekleniyor');
    expect(CustomerOpenJobs.statusLine(job(1)), 'Ustanız onayladı, ödemenizi bekliyor');
    expect(CustomerOpenJobs.actionLabel(job(1)), 'İncele ve Öde');
  });
}
