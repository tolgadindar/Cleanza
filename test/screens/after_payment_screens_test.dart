import 'package:cleanza/core/marketplace/address_visibility_policy.dart';
import 'package:cleanza/core/marketplace/job_action_policy.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/screens/customer_quality_review_screen.dart';
import 'package:cleanza/screens/job_detail_screen.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_core_platform_interface/test.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

/// The job as the Cloud Functions leave it at each step after the payment
/// (statuses and payment fields as in after_payment_chain.test.ts).
JobCard _job(String status, {String paymentStatus = 'odemeAlindi'}) =>
    JobCard.fromMap({
      'id': 'j1',
      'title': 'Montaj - Raf / Dolap Montajı',
      'category': 'Montaj',
      'description': 'Dolap takılacak.',
      'customerId': 'c1',
      'providerId': 'usta',
      'acceptedProviderId': 'usta',
      'acceptedOfferId': 'o1',
      'status': status,
      'paymentStatus': paymentStatus,
      'paymentStage': status == 'payment_pending'
          ? 'cleanzaEscrow'
          : 'inProgress',
      'agreedPrice': 1000,
      'city': 'İzmir',
      'district': 'Konak',
    });

Future<void> _open(WidgetTester tester, JobCard job) async {
  tester.view.physicalSize = const Size(1170, 6000);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        jobByIdProvider('j1').overrideWith((ref) => Stream.value(job)),
        jobOffersProvider('j1').overrideWith((ref) => Stream.value(const [])),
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
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setupFirebaseCoreMocks();
  setUpAll(() async => Firebase.initializeApp());

  String activeStep(String status) =>
      JobStatusMapper.customerTimelineSteps[JobStatusMapper.timelineIndex(
        _job(status),
      )];

  test('the timeline never goes back after the payment', () {
    expect(activeStep('payment_received'), JobStatusValue.offerAccepted);
    expect(activeStep('correction_required'), JobStatusValue.workCompleted);
    expect(activeStep('correction_resubmitted'), JobStatusValue.workCompleted);
  });

  test('the usta keeps address and phone from the payment to the closing', () {
    for (final status in [
      'payment_received',
      'provider_on_the_way',
      'provider_arrived',
      'work_started',
      'work_completed',
      'correction_required',
      'correction_resubmitted',
      'otp_pending',
    ]) {
      final job = _job(status);
      expect(
        AddressVisibilityPolicy.canViewFullAddress(job, viewerUid: 'usta'),
        isTrue,
        reason: status,
      );
      expect(
        AddressVisibilityPolicy.canViewCustomerPhone(job, viewerUid: 'usta'),
        isTrue,
        reason: status,
      );
      expect(
        AddressVisibilityPolicy.canViewFullAddress(job, viewerUid: 'other'),
        isFalse,
        reason: status,
      );
    }
    for (final job in [
      _job('completed'),
      _job('provider_arrived', paymentStatus: 'pending'),
    ]) {
      expect(
        AddressVisibilityPolicy.canViewFullAddress(job, viewerUid: 'usta'),
        isFalse,
      );
    }
  });

  test('a closed job does not say the address opens after the payment', () {
    expect(
      AddressVisibilityPolicy.providerLockedAddressCardText(_job('completed')),
      AddressVisibilityPolicy.providerClosedAddressText,
    );
    expect(
      AddressVisibilityPolicy.providerLockedAddressCardText(
        _job('payment_pending', paymentStatus: 'pending'),
      ),
      AddressVisibilityPolicy.providerLockedAddressText,
    );
  });

  testWidgets('a paid job shows what the customer paid, not the usta share', (
    tester,
  ) async {
    await _open(tester, _job('payment_received'));
    expect(find.text('₺1180.00'), findsOneWidget);
    expect(find.text('₺1000'), findsNothing);
  });

  testWidgets('no survey text on a normal job, no "payment not ready" text', (
    tester,
  ) async {
    await _open(tester, _job('payment_pending', paymentStatus: 'pending'));
    expect(find.text('Ödeme Ekranına Git'), findsOneWidget);
    expect(find.textContaining('keşif operatörü'), findsNothing);
    expect(find.textContaining('altyapısı hazırlanıyor'), findsNothing);
  });

  testWidgets('the customer learns that the code is on their own phone', (
    tester,
  ) async {
    await _open(tester, _job('work_completed'));
    expect(find.text(JobActionPolicy.awaitingProviderOtpTitle), findsNothing);

    await tester.pumpWidget(const SizedBox());
    await _open(tester, _job('otp_pending'));
    expect(find.text(JobActionPolicy.awaitingProviderOtpTitle), findsOneWidget);

    await tester.pumpWidget(
      ProviderScope(
        key: UniqueKey(),
        child: const MaterialApp(home: CustomerQualityReviewScreen(jobId: 'j1')),
      ),
    );
    await tester.pump();
    expect(find.textContaining('telefonunuza SMS'), findsOneWidget);
    expect(find.textContaining('ustanın verdiği'), findsNothing);
  });
}
