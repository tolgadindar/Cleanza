import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/features/cleanza_quotes/cleanza_quote.dart';
import 'package:cleanza/features/cleanza_quotes/crm_cleanza_quotes_dialog.dart';
import 'package:cleanza/features/cleanza_quotes/provider_quotes_banner.dart';
import 'package:cleanza/features/cleanza_quotes/provider_quotes_screen.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/screens/crm/widgets/crm_cleanza_invite.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

/// Prices from several ustas for one "Cleanza Halletsin" job: the usta answers
/// without seeing Cleanza's share, staff open the list to the customer.
class _FakeService extends CleanzaQuoteService {
  _FakeService(this.quotes);

  final List<CleanzaQuote> quotes;
  final asked = <String>[];
  final declined = <String>[];
  List<CleanzaQuote>? presented;
  Map<String, String> problems = const {};

  @override
  Stream<List<CleanzaQuote>> watchForProvider(String uid) =>
      Stream.value(sortForProvider(quotes));
  @override
  Stream<List<CleanzaQuote>> watchForJob(String jobId) =>
      Stream.value(sortForStaff(quotes));
  @override
  Future<Map<String, String>> request(String jobId, List<String> ids) async {
    asked.addAll(ids);
    return problems;
  }

  @override
  Future<void> decline(String jobId) async => declined.add(jobId);
  @override
  Future<bool> present(String jobId, List<CleanzaQuote> quotes) async {
    presented = quotes;
    return true;
  }
}

CleanzaQuote _quote(String usta, String status, {double? price, String job = 'is1'}) =>
    CleanzaQuote(
      jobId: job,
      providerId: usta,
      providerName: 'Usta $usta',
      status: status,
      jobTitle: 'Musluk değişimi',
      jobDescription: 'Mutfak musluğu damlatıyor',
      jobCity: 'İzmir',
      jobDistrict: 'Konak',
      price: price,
      customerTotal: price == null ? null : price * 1.18,
    );

JobCard _job({
  bool managed = true,
  String status = 'waiting_offers',
  String? organizationId,
  String? invited,
}) => JobCard(
  id: 'is1',
  customerId: 'musteri',
  title: 'Musluk değişimi',
  description: 'Mutfak musluğu damlatıyor',
  category: 'Su tesisatı',
  location: 'Konak, İzmir',
  city: 'İzmir',
  district: 'Konak',
  createdAt: DateTime(2026, 12, 28),
  firestoreStatus: status,
  cleanzaManaged: managed,
  organizationId: organizationId,
  invitedProviderId: invited,
);

CrmInviteCandidate _candidate(int i) => CrmInviteCandidate(
  provider: UserModel.fromMap({'uid': 'u$i', 'city': 'İzmir'}),
  name: 'Aday $i',
);

void main() {
  tearDown(() => CleanzaQuoteService.instance = const CleanzaQuoteService());

  _FakeService use(List<CleanzaQuote> quotes) {
    final service = _FakeService(quotes);
    CleanzaQuoteService.instance = service;
    return service;
  }

  test('prices are collected only for an unassigned Halletsin job', () {
    expect(canCollectQuotesForJob(_job()), isTrue);
    expect(canCollectQuotesForJob(_job(managed: false)), isFalse);
    expect(canCollectQuotesForJob(_job(status: 'payment_pending')), isFalse);
    expect(canCollectQuotesForJob(_job(organizationId: 'org')), isFalse);
    expect(canCollectQuotesForJob(_job(invited: 'u1')), isFalse);
    expect(
      canCollectQuotesForJob(_job().copyWith(providerId: 'u1')),
      isFalse,
    );
  });

  test('staff see the cheapest first, ustas see waiting jobs first', () {
    final quotes = [
      _quote('a', 'declined'),
      _quote('b', 'requested'),
      _quote('c', 'quoted', price: 1500),
      _quote('d', 'quoted', price: 1000),
    ];
    expect(sortForStaff(quotes).map((q) => q.providerId), ['d', 'c', 'b', 'a']);
    expect(sortForProvider(quotes).first.providerId, 'b');
  });

  testWidgets('the banner shows only while a request is open', (tester) async {
    Future<void> pump(List<CleanzaQuote> quotes) async {
      use(quotes);
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: ProviderQuotesBanner(key: UniqueKey(), uid: 'u1'),
          ),
        ),
      );
      await tester.pump();
    }

    await pump([_quote('u1', 'closed')]);
    expect(find.byType(ListTile), findsNothing);
    await pump([_quote('u1', 'requested'), _quote('u1', 'quoted', price: 5)]);
    expect(find.text('1 iş için fiyatınızı bekliyoruz'), findsOneWidget);
    await pump([_quote('u1', 'quoted', price: 5)]);
    expect(find.text('Fiyatınızı aldık, sonucu haber vereceğiz'), findsOneWidget);
  });

  testWidgets('the usta sees the job, never the customer total', (tester) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(800, 2400);
    addTearDown(tester.view.reset);
    final service = use([
      _quote('u1', 'quoted', price: 1000),
      _quote('u1', 'not_selected', price: 700, job: 'is2'),
    ]);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          currentUserModelProvider.overrideWith(
            (ref) => Stream.value(UserModel.fromMap({'uid': 'u1'})),
          ),
          jobByIdProvider.overrideWith((ref, id) => Stream.value(_job())),
        ],
        child: const MaterialApp(home: ProviderQuotesScreen()),
      ),
    );
    await tester.pump();
    await tester.pump();
    expect(find.text('Konak, İzmir'), findsNWidgets(2));
    expect(find.text('1000'), findsOneWidget);
    expect(find.text('Fiyatı güncelle'), findsOneWidget);
    expect(find.textContaining('1.180'), findsNothing);
    expect(find.text('Bu iş için başka bir teklif seçildi.'), findsOneWidget);

    await tester.enterText(find.byType(TextField).first, 'bin');
    await tester.tap(find.text('Fiyatı güncelle'));
    await tester.pump();
    expect(find.text('Geçerli bir fiyat yazın.'), findsOneWidget);

    await tester.tap(find.text('Bu işi yapamam'));
    await tester.pump();
    expect(service.declined, ['is1']);
  });

  testWidgets('staff leave a price out, confirm, then the customer hears', (
    tester,
  ) async {
    final service = use([
      _quote('a', 'quoted', price: 1500),
      _quote('b', 'quoted', price: 1000),
      _quote('c', 'requested'),
      _quote('d', 'presented', price: 900),
    ]);
    await tester.pumpWidget(
      MaterialApp(home: CrmCleanzaQuotesDialog(job: _job())),
    );
    await tester.pump();
    expect(find.textContaining('müşteri 1.180'), findsOneWidget);
    expect(find.text('Müşteriye sunuldu'), findsOneWidget);
    await tester.tap(find.text('Usta a'));
    await tester.pump();
    await tester.tap(find.text('Müşteriye Sun'));
    await tester.pumpAndSettle();
    expect(service.presented, isNull);
    await tester.tap(find.text('Sun'));
    await tester.pumpAndSettle();
    expect(service.presented?.map((q) => q.providerId), ['b']);
    expect(find.text('Fiyatlar müşteriye sunuldu.'), findsOneWidget);
  });

  testWidgets('no more than five open requests, refusals are named', (
    tester,
  ) async {
    final service = use([
      _quote('u1', 'requested'),
      _quote('u2', 'requested'),
      _quote('u3', 'presented', price: 10),
    ])..problems = {'u5': 'Belge eksik.'};
    await tester.pumpWidget(
      MaterialApp(
        home: CrmCleanzaQuotesDialog(
          job: _job(),
          loadCandidates: () async => [for (var i = 1; i <= 7; i++) _candidate(i)],
        ),
      ),
    );
    await tester.pump();
    await tester.tap(find.text('Usta Ekle'));
    await tester.pumpAndSettle();
    expect(find.text('Aday 1'), findsNothing);
    for (final name in ['Aday 4', 'Aday 5', 'Aday 6']) {
      await tester.tap(find.text(name));
      await tester.pump();
    }
    await tester.tap(find.text('Fiyat İste (2/2)'));
    await tester.pumpAndSettle();
    expect(service.asked, ['u4', 'u5']);
    expect(find.text('Aday 5: Belge eksik.'), findsOneWidget);
  });
}
