import 'dart:io';

import 'package:cleanza/core/marketplace/customer_open_jobs.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/features/customer/customer_open_jobs_provider.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/screens/customer_active_flow_screen.dart';
import 'package:cleanza/widgets/customer/customer_jobs_tab.dart';
import 'package:cleanza/widgets/customer/customer_open_jobs_card.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

JobCard _job(String id, String status, {int offers = 0}) => JobCard(
  id: id,
  customerId: 'c1',
  title: 'Raf ve dolap montajı $id',
  description: '',
  category: 'Montaj',
  location: 'Konak, İzmir',
  createdAt: DateTime.now(),
  firestoreStatus: status,
  offerCount: offers,
);

void main() {
  testWidgets('home card shows two jobs, a link to the rest, opens the tapped one', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 700);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    JobCard? opened;
    var seeAll = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: MediaQuery(
          data: const MediaQueryData(textScaler: TextScaler.linear(1.6)),
          child: Scaffold(
            body: SingleChildScrollView(
              child: CustomerOpenJobsCard(
                jobs: CustomerOpenJobs.from([
                  _job('1', 'waiting_offers'),
                  _job('2', 'offer_received', offers: 1),
                  _job('3', 'payment_pending'),
                ]),
                onOpen: (job) => opened = job,
                onSeeAll: () => seeAll++,
              ),
            ),
          ),
        ),
      ),
    );
    expect(tester.takeException(), isNull);
    expect(find.text('Açık işleriniz (3)'), findsOneWidget);
    expect(find.text('Raf ve dolap montajı 1'), findsNothing);
    await tester.tap(find.text('Ödeme Yap'));
    expect(opened?.id, '3');
    await tester.ensureVisible(find.text('Tüm açık işlerimi gör'));
    await tester.tap(find.text('Tüm açık işlerimi gör'));
    expect(seeAll, 1);
  });

  Future<void> pumpTab(WidgetTester tester, List<JobCard> jobs) async {
    final user = UserModel.fromMap({'uid': 'c1', 'email': 'c@example.com'});
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          currentUserModelProvider.overrideWith((ref) => Stream.value(user)),
          customerJobsProvider.overrideWith((ref, _) => Stream.value(jobs)),
          customerOpenJobsProvider.overrideWithValue(
            CustomerOpenJobs.from(jobs),
          ),
        ],
        child: const MaterialApp(
          home: Scaffold(body: CustomerActiveFlowScreen(embedded: true)),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('İşlerim shows the only open job without the server pointer', (
    tester,
  ) async {
    await pumpTab(tester, [_job('1', 'payment_pending')]);
    expect(find.text('Raf ve dolap montajı 1'), findsOneWidget);
    expect(find.text('Ödeme Yap'), findsOneWidget);
    expect(find.text('Geçmiş işlerim'), findsOneWidget);
  });

  testWidgets('İşlerim without an open job says so and links the history', (
    tester,
  ) async {
    await pumpTab(tester, [_job('1', 'completed')]);
    expect(find.textContaining('Şu an açık bir işiniz yok.'), findsOneWidget);
    expect(find.text('Geçmiş işlerim'), findsOneWidget);
  });

  testWidgets('the Aktif iş / Proje selector is hidden without a project', (
    tester,
  ) async {
    Future<void> pump({required bool showProject}) => tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: CustomerJobsTab(
            showProject: showProject,
            hasProject: false,
            onChanged: (_) {},
            activeJob: const Text('işler'),
            project: const Text('proje'),
          ),
        ),
      ),
    );
    await pump(showProject: false);
    expect(find.byType(SegmentedButton<bool>), findsNothing);
    // Someone sent to Proje by a link must be able to come back.
    await pump(showProject: true);
    expect(find.byType(SegmentedButton<bool>), findsOneWidget);
  });

  test('home puts the card first and badges jobs, messages and cart', () {
    final home = File('lib/screens/home_screen.dart').readAsStringSync();
    expect(
      home.indexOf('CustomerOpenJobsCard('),
      lessThan(home.indexOf('HomeProductsStrip(')),
    );
    for (final id in ['active_job', 'messages', 'cart']) {
      expect(home, contains("'$id': "));
    }
  });
}
