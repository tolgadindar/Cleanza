import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fake_cloud_firestore/fake_cloud_firestore.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:mocktail/mocktail.dart';
import 'package:cleanza/core/marketplace/job_cancellation.dart';
import 'package:cleanza/core/marketplace/emergency_job_ux.dart';
import 'package:cleanza/core/marketplace/job_lifecycle.dart';
import 'package:cleanza/core/theme/app_theme.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/screens/emergency_job_waiting_screen.dart';
import 'package:cleanza/services/firestore_service.dart';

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
  Future<void> customerCancelJob({
    required String jobId,
    required String customerId,
    required String reason,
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
    // waiting_offers uses JobActionPolicy.cancelLabelFor → 'İşi İptal Et'
    expect(find.text('İşi İptal Et'), findsOneWidget);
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

    await tester.pageBack();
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

    await tester.tap(find.text('İşi İptal Et'));
    await tester.pumpAndSettle();

    expect(find.text(JobCancellation.dialogTitle), findsOneWidget);
    expect(find.text(JobCancellation.dialogBody), findsOneWidget);
    expect(find.text(JobCancellation.dialogDismiss), findsOneWidget);
    expect(find.text(JobCancellation.dialogConfirm), findsOneWidget);

    await tester.enterText(find.byType(TextField), 'Test iptal nedeni');
    await tester.pumpAndSettle();

    await tester.tap(find.text(JobCancellation.dialogConfirm));
    await tester.pumpAndSettle();

    expect(firestoreService.cancelCalled, isTrue);
    expect(firestoreService.cancelledJobId, 'job-emergency-1');
  });
}
