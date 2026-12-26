import 'package:cleanza/core/locality/locality_service.dart';
import 'package:cleanza/features/job_create/job_intake_config.dart';
import 'package:cleanza/features/job_create/job_intake_wizard_screen.dart';
import 'package:cleanza/features/job_create/phone_request_screen.dart';
import 'package:cleanza/features/job_create/services/phone_request_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _FakeService extends PhoneRequestService {
  _FakeService(this.request);

  final PhoneRequest? request;

  @override
  Future<PhoneRequest> open(String token) async =>
      request ?? (throw StateError('offline'));
}

class _Pushes extends NavigatorObserver {
  final widgets = <WidgetBuilder>[];

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) {
    if (route is MaterialPageRoute) widgets.add(route.builder);
  }
}

const _request = PhoneRequest(
  used: false,
  service: 'Su Tesisatı',
  city: 'İzmir',
  district: 'Bornova',
  neighborhood: 'kazımdirik',
  problem: 'Musluk damlatıyor',
  when: 'yarın öğlen',
);

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({
      PhoneRequestService.tokenKey: 'AAAAAAAAAAAAAAAA',
    });
    LocalityService.seedForTest({
      'İzmir': {
        'Bornova': ['Kazımdirik', 'Erzene'],
      },
    });
  });
  tearDown(LocalityService.resetForTest);

  Future<_Pushes> pump(WidgetTester tester, PhoneRequest? request) async {
    tester.view.physicalSize = const Size(390, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final pushes = _Pushes();
    await tester.pumpWidget(
      MaterialApp(
        home: PhoneRequestScreen(service: _FakeService(request)),
        navigatorObservers: [pushes],
      ),
    );
    await tester.pumpAndSettle();
    return pushes;
  }

  testWidgets('shows the call answers and says that the code opens a membership', (tester) async {
    await pump(tester, _request);
    expect(find.text('Kazımdirik, Bornova, İzmir'), findsOneWidget);
    expect(find.text('Musluk damlatıyor'), findsOneWidget);
    expect(find.textContaining('Cleanza üyeliğiniz'), findsOneWidget);
    expect(find.text('Üyelik koşulları'), findsOneWidget);
    expect(find.text('KVKK Aydınlatma Metni'), findsOneWidget);
  });

  testWidgets('opens the normal form filled in', (tester) async {
    final pushes = await pump(tester, _request);
    final context = tester.element(find.byType(PhoneRequestScreen));
    await tester.tap(find.byKey(const Key('phone_request_continue')));
    final wizard = pushes.widgets.last(context) as JobIntakeWizardScreen;
    expect(wizard.categoryName, 'Su Tesisatı');
    expect(JobIntakeConfig.mainCategoryLabels, contains(wizard.categoryName));
    expect(wizard.initialDescription, 'Musluk damlatıyor\nUygun zaman: yarın öğlen');
    expect(
      [wizard.initialCity, wizard.initialDistrict, wizard.initialNeighborhood],
      ['İzmir', 'Bornova', 'Kazımdirik'],
    );
    expect(wizard.onPublished, isNotNull);
  });

  testWidgets('a place that is not in the list is left to the customer', (tester) async {
    await pump(
      tester,
      const PhoneRequest(used: false, city: 'İzmir', district: 'Bornuva'),
    );
    expect(find.textContaining('Bornuva'), findsNothing);
  });

  testWidgets('firm details are checked before the form opens', (tester) async {
    final pushes = await pump(tester, _request);
    final before = pushes.widgets.length;
    await tester.tap(find.byKey(const Key('phone_request_firm')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('phone_request_firm_title')), 'Örnek Ltd.');
    await tester.enterText(find.byKey(const Key('phone_request_tax_office')), 'Bornova');
    await tester.enterText(find.byKey(const Key('phone_request_tax_number')), '1234567891');
    await tester.tap(find.byKey(const Key('phone_request_continue')));
    await tester.pumpAndSettle();
    expect(find.textContaining('Vergi numarasını kontrol edin'), findsOneWidget);
    expect(pushes.widgets.length, before);
    expect(FirmInvoice.isValidTaxNumber('1234567890'), isTrue);
  });

  testWidgets('used link, missing link and no connection each say what to do', (tester) async {
    await pump(tester, const PhoneRequest(used: true));
    expect(find.text('Talebimi aç'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    await pump(tester, null);
    expect(find.text('Tekrar dene'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    SharedPreferences.setMockInitialValues({});
    await pump(tester, _request);
    expect(find.text('Yeni talep aç'), findsOneWidget);
  });
}
