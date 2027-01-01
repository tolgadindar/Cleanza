import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/features/fixed_prices/fixed_price_models.dart';
import 'package:cleanza/features/fixed_prices/fixed_price_service.dart';
import 'package:cleanza/features/job_create/job_intake_config.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/screens/customer/customer_price_research_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Buca has two ustas, Bornova one, Çeşme none; "Raf takma" has no price anywhere.
class _FakeService implements FixedPriceService {
  _FakeService({this.open = true, this.fail = false, this.ordering = false});
  final bool ordering;
  final bool open;
  final bool fail;
  final searches = <String>[];

  @override
  Future<List<FixedPriceServiceGroup>?> comparableJobs() async {
    if (fail) throw Exception('offline');
    if (!open) return null;
    return [
      FixedPriceServiceGroup.fromMap({
        'name': 'Su Tesisatı',
        'jobs': [
          {'id': 'sifon', 'title': 'Sifon değişimi', 'includes': 'Değişim.', 'excludes': 'Sifon.'},
        ],
      }),
      FixedPriceServiceGroup.fromMap({
        'name': 'Montaj',
        'jobs': [
          {'id': 'raf', 'title': 'Raf takma', 'includes': 'Takma.', 'excludes': 'Raf.'},
        ],
      }),
    ];
  }

  @override
  Future<FixedPriceComparison> compare({
    required String jobId,
    required String city,
    required String district,
  }) async {
    searches.add('$jobId $city $district');
    Map<String, Object?> offer(String id, String name, num total) =>
        {'providerId': id, 'name': name, 'photoUrl': null, 'total': total, 'canOrder': id == 'b'};
    final offers = switch ((jobId, district)) {
      ('sifon', 'Buca') => [offer('a', 'Ali K.', 472), offer('b', 'Mehmet K.', 767)],
      ('sifon', 'Bornova') => [offer('a', 'Ali K.', 590)],
      _ => <Map<String, Object?>>[],
    };
    return FixedPriceComparison.fromMap({
      'offers': offers.reversed.toList(),
      'ordering': ordering,
      'otherDistricts': jobId == 'sifon' && offers.isEmpty ? ['Bornova', 'Buca'] : const [],
    });
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<void> _pump(WidgetTester tester, _FakeService service, {String city = 'İzmir', String district = 'Buca'}) async {
  tester.view.physicalSize = const Size(390, 1600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final user = UserModel.fromMap({'uid': 'c', 'city': city, 'district': district});
  // The district file is a real asset read.
  await tester.runAsync(() async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          fixedPriceServiceProvider.overrideWithValue(service),
          currentUserModelProvider.overrideWith((ref) => Stream.value(user)),
          for (final id in ['a', 'b'])
            providerReviewsProvider(id).overrideWith((ref) => Stream.value(const [])),
        ],
        child: Consumer(
          builder: (_, ref, child) {
            // As in the app, where the signed-in user is known long before.
            ref.watch(currentUserModelProvider);
            return child!;
          },
          child: const MaterialApp(home: CustomerPriceResearchScreen()),
        ),
      ),
    );
    for (var i = 0; i < 4; i++) {
      await Future<void>.delayed(const Duration(milliseconds: 100));
      await tester.pump();
    }
  });
  await tester.pumpAndSettle();
}

Future<void> _pick(WidgetTester tester, String label, String option) async {
  await tester.tap(find.widgetWithText(InputDecorator, label));
  await tester.pumpAndSettle();
  await tester.tap(find.text(option).last);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('several ustas: the range and each usta with a total', (tester) async {
    final service = _FakeService();
    await _pump(tester, service);
    await _pick(tester, 'Hizmet', 'Su Tesisatı');
    expect(service.searches, isEmpty);
    await _pick(tester, 'Yapılacak iş', 'Sifon değişimi');
    expect(service.searches, ['sifon İzmir Buca']);
    expect(find.textContaining('472'), findsNWidgets(2));
    expect(find.textContaining('767'), findsNWidgets(2));
    expect(find.text('Buca için 2 ustanın yazdığı fiyatlar.'), findsOneWidget);
    expect(find.text('Mehmet K.'), findsOneWidget);
    expect(find.textContaining('En ucuz'), findsNothing);
  });

  testWidgets('says which usta cannot take an order now, only where the job can be ordered', (tester) async {
    for (final ordering in [true, false]) {
      await _pump(tester, _FakeService(ordering: ordering));
      await _pick(tester, 'Hizmet', 'Su Tesisatı');
      await _pick(tester, 'Yapılacak iş', 'Sifon değişimi');
      expect(find.text('Şu an sipariş alamıyor'), ordering ? findsOneWidget : findsNothing);
      await tester.pumpWidget(const SizedBox());
    }
  });

  testWidgets('a place nobody named is asked, never guessed', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await _pump(tester, _FakeService(), city: '', district: '');
    expect(find.text('İzmir'), findsNothing);
    expect(find.text('Konumumu kullan'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    // A guest's place from the home page.
    SharedPreferences.setMockInitialValues({'guest_customer_city': 'Artvin', 'guest_customer_district': 'Hopa'});
    await _pump(tester, _FakeService(), city: '', district: '');
    expect(find.text('Hopa'), findsOneWidget);
    expect(find.text('Konumumu kullan'), findsNothing);
  });

  testWidgets('one usta: a price, not called a range', (tester) async {
    await _pump(tester, _FakeService(), district: 'Bornova');
    await _pick(tester, 'Hizmet', 'Su Tesisatı');
    await _pick(tester, 'Yapılacak iş', 'Sifon değişimi');
    expect(find.textContaining('tek ustanın fiyatı var'), findsOneWidget);
    expect(find.textContaining('–'), findsNothing);
  });

  testWidgets('none in the district: points to districts with a price, none anywhere: to a request', (tester) async {
    await _pump(tester, _FakeService(), district: 'Çeşme');
    await _pick(tester, 'Hizmet', 'Su Tesisatı');
    await _pick(tester, 'Yapılacak iş', 'Sifon değişimi');
    expect(find.text('Çeşme için henüz fiyat yok'), findsOneWidget);
    expect(find.text('Talep oluştur'), findsOneWidget);
    await tester.tap(find.widgetWithText(ActionChip, 'Buca'));
    await tester.pumpAndSettle();
    expect(find.text('Buca için 2 ustanın yazdığı fiyatlar.'), findsOneWidget);

    await _pick(tester, 'Hizmet', 'Montaj');
    await _pick(tester, 'Yapılacak iş', 'Raf takma');
    expect(find.byType(ActionChip), findsNothing);
    expect(find.textContaining('İzmir ilinde bu işe fiyat yazan usta henüz yok'), findsOneWidget);
  });

  testWidgets('closed, offline or a job not on the list: the estimate form', (tester) async {
    for (final service in [_FakeService(open: false), _FakeService(fail: true)]) {
      await _pump(tester, service);
      expect(find.text('Tahmini Fiyatı Göster'), findsOneWidget);
      await tester.pumpWidget(const SizedBox());
    }
    await _pump(tester, _FakeService());
    expect(find.text('Tahmini Fiyatı Göster'), findsNothing);
    await tester.tap(find.text('Aradığım iş listede yok'));
    await tester.pumpAndSettle();
    expect(find.text('Tahmini Fiyatı Göster'), findsOneWidget);
  });

  test('every service with fixed prices opens its own request form', () {
    final generic = JobIntakeConfig.resolveCategory('olmayan hizmet').id;
    // FIXED_PRICE_SERVICES in functions/src/marketplace/fixed_price_jobs.ts
    for (final name in [
      'Temizlik', 'Su Tesisatı', 'Elektrik', 'Boya Badana', 'Montaj', 'Tadilat', 'Beyaz Eşya', //
      'Kombi ve Klima', 'Peyzaj', 'Kapı / Pencere', 'Çilingir', 'Su Arıtma', 'Periyodik Bakım',
    ]) {
      expect(JobIntakeConfig.resolveCategory(name).id, isNot(generic), reason: name);
    }
  });
}
