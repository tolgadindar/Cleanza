import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fake_cloud_firestore/fake_cloud_firestore.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:mocktail/mocktail.dart';
import 'package:cleanza/core/marketplace/customer_cancellation_policy.dart';
import 'package:cleanza/core/marketplace/emergency_job_ux.dart';
import 'package:cleanza/core/marketplace/job_action_policy.dart';
import 'package:cleanza/core/marketplace/job_lifecycle.dart';
import 'package:cleanza/core/theme/app_theme.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/screens/emergency_job_waiting_screen.dart';
import 'package:cleanza/services/firestore_service.dart';
import 'package:cleanza/widgets/customer/customer_job_cancel_sheet.dart';

class MockFirebaseStorage extends Mock implements FirebaseStorage {}

class _RecordingFirestoreService extends FirestoreService {
  _RecordingFirestoreService()
      : super(
          firestore: FakeFirebaseFirestore(),
          storage: MockFirebaseStorage(),
        );

  bool cancelCalled = false;
  String? cancelledJobId;

  @override
  Future<void> cancelCustomerJob({
    required String jobId,
    required String customerId,
    String? cancelReason,
    String? cancellationReasonCode,
    bool requestReview = false,
  }) async {
    cancelCalled = true;
    cancelledJobId = jobId;
  }
}

JobCard _waitingEmergencyJob() {
  return JobCard(
    id: 'job-emergency-1',
    customerId: 'customer-1',
    title: 'Acil: Elektrik',
    description: 'Acil arıza var.',
    category: 'Elektrik',
    location: 'Konak, İzmir',
    createdAt: DateTime.now(),
    firestoreStatus: JobLifecycleStatus.waitingOffers,
    urgency: JobUrgency.hemen,
  );
}

UserModel _customer() {
  return UserModel(
    uid: 'customer-1',
    email: 'customer@test.com',
    userType: 'customer',
    createdAt: DateTime(2024),
  );
}

Widget _wrap(Widget child, {required FirestoreService firestoreService}) {
  return ProviderScope(
    overrides: [
      firestoreServiceProvider.overrideWithValue(firestoreService),
      jobByIdProvider('job-emergency-1').overrideWith((ref) => Stream.value(_waitingEmergencyJob())),
      jobOffersProvider('job-emergency-1').overrideWith((ref) => Stream.value(const [])),
      currentUserModelProvider.overrideWith((ref) => Stream.value(_customer())),
    ],
    child: ScreenUtilInit(
      designSize: const Size(390, 844),
      builder: (_, __) => MaterialApp(
        theme: AppTheme.lightTheme,
        home: child,
      ),
    ),
  );
}

void main() {
  testWidgets('waiting screen shows Turkish status copy and no-offer message', (tester) async {
    await tester.pumpWidget(
      _wrap(
        const EmergencyJobWaitingScreen(jobId: 'job-emergency-1'),
        firestoreService: _RecordingFirestoreService(),
      ),
    );

    await tester.pumpAndSettle();

    expect(find.text(EmergencyJobUx.waitingTitle), findsWidgets);
    expect(find.text('Ustalardan teklif bekleniyor'), findsOneWidget);
    expect(find.text('Acil İş'), findsWidgets);
    expect(find.text(EmergencyJobUx.waitingPrimaryText), findsOneWidget);
    expect(find.text(EmergencyJobUx.waitingSecondaryText), findsOneWidget);
    expect(find.text(EmergencyJobUx.noOffersYetText), findsOneWidget);
    // Cancellation is rendered via the canonical CustomerJobActionsBar /
    // CustomerCancellationPolicy.directCancelLabel, not a screen-local label.
    expect(find.text(CustomerCancellationPolicy.directCancelLabel), findsOneWidget);
  });

  testWidgets('back button does not cancel emergency request', (tester) async {
    final firestoreService = _RecordingFirestoreService();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          firestoreServiceProvider.overrideWithValue(firestoreService),
          jobByIdProvider('job-emergency-1').overrideWith((ref) => Stream.value(_waitingEmergencyJob())),
          jobOffersProvider('job-emergency-1').overrideWith((ref) => Stream.value(const [])),
          currentUserModelProvider.overrideWith((ref) => Stream.value(_customer())),
        ],
        child: ScreenUtilInit(
          designSize: const Size(390, 844),
          builder: (_, __) => MaterialApp(
            theme: AppTheme.lightTheme,
            home: Scaffold(
              body: Builder(
                builder: (context) => TextButton(
                  onPressed: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => const EmergencyJobWaitingScreen(jobId: 'job-emergency-1'),
                      ),
                    );
                  },
                  child: const Text('Acil talebi aç'),
                ),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Acil talebi aç'));
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Geri'));
    await tester.pumpAndSettle();

    expect(firestoreService.cancelCalled, isFalse);
    expect(find.text('Acil talebi aç'), findsOneWidget);
  });

  testWidgets('explicit cancel confirms and calls cancelCustomerEmergencyJob', (tester) async {
    final firestoreService = _RecordingFirestoreService();

    await tester.pumpWidget(
      _wrap(
        const EmergencyJobWaitingScreen(jobId: 'job-emergency-1'),
        firestoreService: firestoreService,
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text(CustomerCancellationPolicy.directCancelLabel));
    await tester.pumpAndSettle();

    // Cancellation now opens the reason-selection sheet
    // (CustomerJobCancelSheet), not the old JobCancellation dialog. Its
    // confirm button shares the same label text as the trigger button
    // behind it (both "Talebi İptal Et" by design), so scope by widget
    // type (ElevatedButton) to target the sheet's button specifically.
    final sheetConfirmButton = find.widgetWithText(
      ElevatedButton,
      CustomerCancellationPolicy.confirmDialogConfirm,
    );
    expect(find.text(CustomerCancellationPolicy.confirmDialogTitle), findsOneWidget);
    expect(find.text(CustomerCancellationPolicy.confirmDialogImpact), findsOneWidget);
    expect(find.text(JobActionPolicy.cancelDialogDismiss), findsOneWidget);
    expect(sheetConfirmButton, findsOneWidget);

    await tester.tap(find.text(CustomerCancellationReason.options.first.label));
    await tester.pumpAndSettle();

    await tester.tap(sheetConfirmButton);
    await tester.pumpAndSettle();

    expect(firestoreService.cancelCalled, isTrue);
    expect(firestoreService.cancelledJobId, 'job-emergency-1');
  });
}
