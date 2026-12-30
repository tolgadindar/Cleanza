import 'dart:convert';
import 'dart:io';

import 'package:cleanza/core/locality/district_from_location.dart';
import 'package:cleanza/core/marketplace/job_visibility_service.dart';
import 'package:cleanza/core/marketplace/provider_offer_eligibility.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/widgets/provider/nearby_jobs_panel.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

UserModel _usta({String? travelCity, DateTime? since}) => UserModel(
  uid: 'usta-1',
  email: 'usta@test.com',
  userType: 'provider',
  createdAt: DateTime(2024),
  isProvider: true,
  providerStatus: 'approved',
  isProviderApproved: true,
  canReceiveJobs: true,
  canSubmitOffers: true,
  serviceCity: 'İzmir',
  serviceDistricts: const ['Konak'],
  serviceCategories: const ['Elektrik'],
  travelCity: travelCity,
  travelCityAt: since,
);

JobCard _job(
  String id,
  String city,
  String district, {
  String category = 'Elektrik',
}) => JobCard(
  id: id,
  customerId: 'musteri',
  title: category,
  description: 'Açıklama yeterince uzun metin',
  category: category,
  location: '$district, $city',
  city: city,
  district: district,
  createdAt: DateTime.now(),
  firestoreStatus: 'open',
);

void main() {
  final data =
      jsonDecode(File(DistrictFromLocation.assetPath).readAsStringSync())
          as Map<String, dynamic>;
  NearbyDistricts at(double lat, double lng) =>
      DistrictFromLocation.nearbyAt(data, lat, lng);
  const konak = (city: 'İzmir', district: 'Konak');

  test('districts are measured from where the phone is', () {
    final nearby = at(38.4189, 27.1287); // Saat Kulesi, Konak
    expect(nearby.here, konak);
    expect(nearby.km[konak], 0);
    final karsiyaka = nearby.km[(city: 'İzmir', district: 'Karşıyaka')]!;
    final bergama = nearby.km[(city: 'İzmir', district: 'Bergama')]!;
    final cankaya = nearby.km[(city: 'Ankara', district: 'Çankaya')]!;
    expect(karsiyaka, inInclusiveRange(2, 8));
    expect(bergama, inInclusiveRange(40, 80));
    expect(cankaya, inInclusiveRange(480, 540));

    // Manisa is not in the data, the way to İzmir still is.
    final manisa = at(38.6191, 27.4289);
    expect(manisa.here, isNull);
    expect(
      manisa.km[(city: 'İzmir', district: 'Bornova')],
      inInclusiveRange(1, 25),
    );
  });

  test('jobs go from near to far and only the district distance is told', () {
    final nearby = at(38.4189, 27.1287);
    final jobs = [
      _job('uzak', 'İzmir', 'Bergama'),
      _job('bilinmeyen', 'İzmir', ''),
      _job('yakin', 'İzmir', 'Karşıyaka'),
      _job('burada', 'İzmir', 'Konak'),
    ];
    expect(NearbyJobsPanel.sortByDistance(jobs, nearby).map((job) => job.id), [
      'burada',
      'yakin',
      'uzak',
      'bilinmeyen',
    ]);
    expect(NearbyJobsPanel.distanceLabel(jobs[3], nearby), 'Bulunduğun ilçede');
    expect(
      NearbyJobsPanel.distanceLabel(jobs[2], nearby),
      matches(r'^İlçeye yaklaşık \d+ km$'),
    );
    expect(NearbyJobsPanel.distanceLabel(jobs[1], nearby), isNull);
    expect(NearbyJobsPanel.distanceLabel(jobs[3], null), isNull);
  });

  group('away from home', () {
    final ankara = _job('a', 'Ankara', 'Çankaya');
    final boya = _job('b', 'Ankara', 'Çankaya', category: 'Boya Badana');

    test('a job in another province is closed until it is opened', () {
      expect(JobVisibilityService.canProviderOffer(_usta(), ankara), isFalse);
      final away = _usta(travelCity: 'Ankara', since: DateTime.now());
      expect(JobVisibilityService.canProviderOffer(away, ankara), isTrue);
      expect(
        ProviderOfferEligibility.evaluate(provider: away, job: ankara).allowed,
        isTrue,
      );
      // Home stays open.
      expect(
        JobVisibilityService.canProviderOffer(
          away,
          _job('i', 'İzmir', 'Konak'),
        ),
        isTrue,
      );
      // One province, not the whole country.
      expect(
        JobVisibilityService.canProviderOffer(
          away,
          _job('s', 'İstanbul', 'Kadıköy'),
        ),
        isFalse,
      );
    });

    test('other trades are listed but not open for a bid', () {
      final away = _usta(travelCity: 'Ankara', since: DateTime.now());
      final feed = JobVisibilityService.filterBrowsableJobsForProvider(
        provider: away,
        rawJobs: [ankara, boya],
      );
      expect(feed.jobs.map((job) => job.id), containsAll(['a', 'b']));
      expect(feed.ownAreaJobIds, {'a'});
    });

    test('it ends after 7 days and gives an unapproved usta nothing', () {
      final old = _usta(
        travelCity: 'Ankara',
        since: DateTime.now().subtract(const Duration(days: 7, minutes: 1)),
      );
      expect(old.activeTravelCity, isNull);
      expect(JobVisibilityService.canProviderOffer(old, ankara), isFalse);
      final pending = _usta(
        travelCity: 'Ankara',
        since: DateTime.now(),
      ).copyWith(providerStatus: 'suspended', isProviderApproved: false);
      expect(JobVisibilityService.canProviderOffer(pending, ankara), isFalse);
    });
  });

  group('panel', () {
    Future<({List<String> saved, List<NearbyDistricts?> located})> pump(
      WidgetTester tester, {
      UserModel? usta,
      bool searching = true,
      required Future<NearbyDistricts> Function() locate,
      Object? refusal,
    }) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final saved = <String>[];
      final located = <NearbyDistricts?>[];
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: NearbyJobsPanel(
                provider: usta ?? _usta(),
                searching: searching,
                locate: locate,
                onLocated: located.add,
                openTravelCity: () async {
                  if (refusal != null) throw refusal;
                  saved.add('open');
                },
                closeTravelCity: () async => saved.add('close'),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      return (saved: saved, located: located);
    }

    testWidgets('in the home district nothing is asked', (tester) async {
      final result = await pump(
        tester,
        locate: () async => at(38.4189, 27.1287),
      );
      expect(result.located.single?.here, konak);
      expect(find.textContaining('Konumun: İzmir, Konak'), findsOneWidget);
      expect(find.textContaining('teklif vermek ister misin'), findsNothing);
      expect(tester.takeException(), isNull);
    });

    testWidgets('in another province it is opened only after a yes', (
      tester,
    ) async {
      final result = await pump(
        tester,
        locate: () async => at(39.9208, 32.8541),
      );
      expect(result.saved, isEmpty);
      await tester.tap(find.text('Evet, Ankara işlerini aç'));
      await tester.pumpAndSettle();
      expect(result.saved, ['open']);
    });

    testWidgets('without a position no province can be opened', (tester) async {
      for (final failure in [
        DistrictLookupFailure.denied,
        DistrictLookupFailure.off,
        DistrictLookupFailure.unavailable,
      ]) {
        await tester.pumpWidget(const SizedBox());
        final result = await pump(tester, locate: () async => throw failure);
        expect(result.located, [null]);
        expect(find.textContaining('ekrar deneyebilirsin'), findsOneWidget);
        expect(find.textContaining('seçebilirsin'), findsNothing);
        expect(find.byType(TextButton), findsOneWidget);
        expect(find.text('Konumu yenile'), findsOneWidget);
      }
    });

    testWidgets("the server's refusal is told", (tester) async {
      await pump(
        tester,
        locate: () async => at(39.9208, 32.8541),
        refusal: FirebaseFunctionsException(
          code: 'failed-precondition',
          message: 'Telefonunda sahte konum açık görünüyor.',
        ),
      );
      await tester.tap(find.text('Evet, Ankara işlerini aç'));
      await tester.pumpAndSettle();
      expect(
        find.text('Telefonunda sahte konum açık görünüyor.'),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
    });

    testWidgets('an open province shows without a search and can be closed', (
      tester,
    ) async {
      final result = await pump(
        tester,
        usta: _usta(travelCity: 'Ankara', since: DateTime.now()),
        searching: false,
        locate: () async => throw StateError('must not be asked'),
      );
      expect(find.text('Şehir dışı çalışma açık: Ankara'), findsOneWidget);
      await tester.tap(find.text('Kapat'));
      await tester.pumpAndSettle();
      expect(result.saved, ['close']);
    });

    testWidgets('no panel while the filter is off', (tester) async {
      await pump(
        tester,
        searching: false,
        locate: () async => throw StateError('must not be asked'),
      );
      expect(find.byKey(const Key('nearby_jobs_panel')), findsNothing);
    });
  });

  test('the server works with the same borders as the app', () {
    expect(
      File('functions/data/tr_district_areas.json').readAsStringSync(),
      File(DistrictFromLocation.assetPath).readAsStringSync(),
    );
  });

  test("usta screens never ask for other ustas' offers", () {
    final files = [
      ...Directory('lib/widgets/provider').listSync(recursive: true),
      ...Directory(
        'lib/screens',
      ).listSync(recursive: true).where((f) => f.path.contains('provider')),
    ].whereType<File>().where((f) => f.path.endsWith('.dart'));
    expect(files.length, greaterThan(20));
    for (final file in files) {
      final code = file.readAsStringSync();
      expect(code, isNot(contains('jobOffersProvider')), reason: file.path);
      expect(code, isNot(contains('getJobOffers(')), reason: file.path);
    }
  });
}
