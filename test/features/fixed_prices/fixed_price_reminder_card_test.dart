import 'package:cleanza/features/fixed_prices/fixed_price_models.dart';
import 'package:cleanza/features/fixed_prices/fixed_price_reminder_card.dart';
import 'package:cleanza/features/fixed_prices/fixed_price_service.dart';
import 'package:cleanza/features/fixed_prices/my_fixed_prices_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

const _day = 24 * 60 * 60 * 1000;

class _FakeService implements FixedPriceService {
  _FakeService(this.answer);
  Map<String, Object> answer;
  bool offline = false;
  final events = <String>[];

  @override
  Future<FixedPriceReminder> reminder() async {
    if (offline) throw Exception('offline');
    return FixedPriceReminder.fromMap(answer);
  }

  @override
  Future<void> reportReminder(String event) async {
    if (offline) throw Exception('offline');
    events.add(event);
    if (event == 'dismissed') answer = {'show': false, 'againInMs': _day};
  }

  @override
  Future<MyFixedPrices> load() async => throw Exception('not needed here');

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Map<String, Object> _missing(String step, {int jobs = 0, int fees = 0}) =>
    {'show': true, 'step': step, 'jobCount': jobs, 'feeCount': fees};

final _card = find.byKey(const Key('fixed_price_reminder'));

Future<void> _pump(WidgetTester tester, _FakeService service, {Size size = const Size(360, 800)}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [fixedPriceServiceProvider.overrideWithValue(service)],
      child: const MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(child: Column(children: [FixedPriceReminderCard(uid: 'u'), Text('İlanlar')])),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('names the missing step, on a phone and in a wide browser', (tester) async {
    for (final size in const [Size(360, 800), Size(1400, 900)]) {
      for (final (answer, title, line) in [
        (_missing('start'), 'Ustam, fiyatlarını belirle.', 'İş fiyatları: Eksik'),
        (_missing('fees', jobs: 4), 'Ustam, ilçe servis ücretin eksik.', 'İş fiyatları: 4 iş yazıldı'),
        (_missing('jobs', fees: 2), 'Ustam, iş fiyatların eksik.', 'İlçe servis ücreti: 2 ilçe yazıldı'),
        (_missing('confirm', jobs: 4, fees: 2), 'Ustam, fiyatların hâlâ geçerli mi?', 'İş fiyatları: 4 iş yazıldı'),
      ]) {
        final service = _FakeService(answer);
        await _pump(tester, service, size: size);
        expect(find.text(title), findsOneWidget);
        expect(find.text(line), findsOneWidget);
        expect(service.events, ['shown']);
        await tester.pumpWidget(const SizedBox());
      }
    }
  });

  testWidgets('no card when complete or offline, and the page goes on', (tester) async {
    for (final service in [
      _FakeService({'show': false}),
      _FakeService(_missing('a step of a newer server')),
      _FakeService(_missing('start'))..offline = true,
    ]) {
      await _pump(tester, service);
      expect(_card, findsNothing);
      expect(find.text('İlanlar'), findsOneWidget);
      expect(service.events, isEmpty);
      await tester.pumpWidget(const SizedBox());
    }
  });

  testWidgets('closed: gone at once, back after 24 hours without a restart', (tester) async {
    final service = _FakeService(_missing('start'));
    await _pump(tester, service);
    await tester.tap(find.byTooltip('Kapat'));
    await tester.pumpAndSettle();
    expect(_card, findsNothing);
    expect(service.events, ['shown', 'dismissed']);
    service.answer = _missing('start');
    await tester.pump(const Duration(hours: 23, minutes: 59));
    await tester.pump();
    expect(_card, findsNothing);
    await tester.pump(const Duration(minutes: 2));
    await tester.pumpAndSettle();
    expect(_card, findsOneWidget);
  });

  testWidgets('the button opens Fiyatlarım and is counted', (tester) async {
    final service = _FakeService(_missing('fees', jobs: 3));
    await _pump(tester, service);
    await tester.tap(find.text('Fiyatlarımı Belirle'));
    await tester.pumpAndSettle();
    expect(find.byType(MyFixedPricesScreen), findsOneWidget);
    expect(service.events, ['shown', 'opened']);
  });
}
