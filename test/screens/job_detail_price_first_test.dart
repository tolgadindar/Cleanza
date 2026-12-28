import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/screens/job_detail_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('a priced job shows the total and the pay button first', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1170, 2532);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);

    final job = JobCard.fromMap({
      'id': 'j1',
      'title': 'Montaj - Raf / Dolap Montajı',
      'category': 'Montaj',
      'description': 'Dolap takılacak.',
      'customerId': 'c1',
      'status': 'payment_pending',
      'paymentStatus': 'pending',
      'paymentStage': 'cleanzaEscrow',
      'agreedPrice': 1000,
      'acceptedOfferId': 'o1',
      'city': 'İzmir',
      'district': 'Konak',
    });

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          jobByIdProvider('j1').overrideWith((ref) => Stream.value(job)),
          jobOffersProvider('j1').overrideWith(
            (ref) => Stream.value([
              {'id': 'o1', 'price': 1000, 'providerAmount': 1000},
            ]),
          ),
          currentUserModelProvider.overrideWith((ref) => Stream.value(null)),
          currentStaffProvider.overrideWith((ref) => Stream.value(null)),
        ],
        child: ScreenUtilInit(
          designSize: const Size(375, 812),
          builder: (_, __) =>
              const MaterialApp(home: JobDetailScreen(jobId: 'j1')),
        ),
      ),
    );
    await tester.pump(const Duration(seconds: 1));

    final total = find.text('₺1180.00');
    final pay = find.text('Ödeme Ekranına Git');
    expect(total, findsOneWidget);
    expect(pay, findsOneWidget);
    expect(find.text('₺1000'), findsNothing);
    // Visible without scrolling, above the address.
    expect(tester.getBottomLeft(pay).dy, lessThan(500));

  });
}
