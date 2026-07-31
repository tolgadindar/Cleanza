import 'package:cleanza/core/super_test/super_test_active_run_service.dart';
import 'package:cleanza/core/super_test/super_test_constants.dart';
import 'package:cleanza/core/super_test/super_test_persona_service.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/services/firestore_service.dart';
import 'package:fake_cloud_firestore/fake_cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

/// Covers the ownership-boundary fix in `super_test_active_run_service.dart`:
/// [SuperTestActiveRunService] must stop using the caller's [WidgetRef] once
/// the caller reports it is no longer active (e.g. the widget disposed
/// mid-await), instead of blindly continuing to invalidate/read providers.

class _MockFirebaseStorage extends Mock implements FirebaseStorage {}

class _MockFirebaseFunctions extends Mock implements FirebaseFunctions {}

class _MockFirebaseAuth extends Mock implements FirebaseAuth {}

class _CountingFirestoreService extends FirestoreService {
  _CountingFirestoreService(this._respond)
    : super(firestore: FakeFirebaseFirestore(), storage: _MockFirebaseStorage());

  final UserModel? Function() _respond;
  int callCount = 0;

  @override
  Future<UserModel?> getUser(String uid) async {
    callCount++;
    return _respond();
  }
}

UserModel _superTestUser({String? activeRunId}) => UserModel(
  uid: 'uid-1',
  email: SuperTestConstants.email,
  userType: 'customer',
  createdAt: DateTime(2024),
  isTestAccount: true,
  isSuperTestAccount: true,
  activeSuperTestRunId: activeRunId,
);

/// Mounts a throwaway widget purely to obtain a real, mounted [WidgetRef]
/// bound to a [ProviderScope] with the given overrides — the same kind of
/// ref [SuperTestActiveRunService] receives from the wizard screen.
Future<WidgetRef> _pumpRefHost(
  WidgetTester tester,
  List<Override> overrides,
) async {
  late WidgetRef captured;
  await tester.pumpWidget(
    ProviderScope(
      overrides: overrides,
      child: MaterialApp(
        home: Consumer(
          builder: (context, ref, _) {
            captured = ref;
            return const SizedBox.shrink();
          },
        ),
      ),
    ),
  );
  return captured;
}

void main() {
  tearDown(() {
    SuperTestSession.activeSuperTestRunId = null;
    SuperTestSession.activeSuperTestParentJobId = null;
  });

  testWidgets('ordinary (non Super Test) user resolves ok without reading Firestore', (
    tester,
  ) async {
    final fake = _CountingFirestoreService(() => null);
    final ref = await _pumpRefHost(tester, [
      firestoreServiceProvider.overrideWithValue(fake),
    ]);
    final ordinary = UserModel(
      uid: 'ordinary-1',
      email: 'customer@test.com',
      userType: 'customer',
      createdAt: DateTime(2024),
    );

    final result = await SuperTestActiveRunService(
      ref,
    ).ensureActiveRun(user: ordinary);

    expect(result.ok, isTrue);
    expect(fake.callCount, 0);
  });

  testWidgets('Super Test user with an existing run reuses it in one reload', (
    tester,
  ) async {
    final fake = _CountingFirestoreService(
      () => _superTestUser(activeRunId: 'run-existing'),
    );
    final ref = await _pumpRefHost(tester, [
      firestoreServiceProvider.overrideWithValue(fake),
      superTestPersonaServiceProvider.overrideWithValue(
        SuperTestPersonaService(
          firestore: FakeFirebaseFirestore(),
          functions: _MockFirebaseFunctions(),
          auth: _MockFirebaseAuth(),
        ),
      ),
    ]);

    final result = await SuperTestActiveRunService(
      ref,
    ).ensureActiveRun(user: _superTestUser());

    expect(result.ok, isTrue);
    expect(result.testRunId, 'run-existing');
    expect(fake.callCount, 1);
  });

  testWidgets(
    'isActive:false (widget already disposed) short-circuits before any '
    'ref/Firestore access — the ownership-boundary fix',
    (tester) async {
      final fake = _CountingFirestoreService(() => _superTestUser());
      final ref = await _pumpRefHost(tester, [
        firestoreServiceProvider.overrideWithValue(fake),
      ]);

      final result = await SuperTestActiveRunService(ref).ensureActiveRun(
        user: _superTestUser(),
        isActive: () => false,
      );

      expect(result.ok, isFalse);
      expect(result.denyReasonCode, 'caller_inactive');
      expect(fake.callCount, 0);
    },
  );
}
