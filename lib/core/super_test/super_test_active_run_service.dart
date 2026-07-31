import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/user_model.dart';
import '../marketplace/category_marketplace_rules.dart';
import 'super_test_gate.dart';
import 'super_test_persona_service.dart';

/// Result of ensuring a usable Super Test active run for business forms.
class SuperTestActiveRunEnsureResult {
  const SuperTestActiveRunEnsureResult({
    required this.ok,
    this.testRunId,
    this.startedNewRun = false,
    this.userMessage,
    this.denyReasonCode,
  });

  final bool ok;
  final String? testRunId;
  final bool startedNewRun;
  final String? userMessage;
  final String? denyReasonCode;
}

/// Server-authoritative Super Test run bootstrap (Law 7).
///
/// Never invents a client-side testRunId. Reuses
/// `users/{uid}.activeSuperTestRunId` when present; otherwise calls
/// `ensureSuperTestAccount` + `startSuperTestRun`.
class SuperTestActiveRunService {
  SuperTestActiveRunService(this._ref);

  final WidgetRef _ref;

  static const String formReadyMissingMessage =
      'Aktif Super Test oturumu hazırlanamadı. Form bilgileriniz korundu.';

  static String scenarioForCategory({
    required String categoryId,
    required String categoryName,
    String? serviceId,
    String? serviceName,
  }) {
    final needsDiscovery = CategoryMarketplaceRules.requiresDiscoveryForJob(
      categoryId: categoryId,
      categoryName: categoryName,
      serviceId: serviceId,
      serviceName: serviceName,
    );
    if (needsDiscovery) return 'discovery_sequential_project';
    return 'normal_job';
  }

  /// Guards every post-await use of the caller's [WidgetRef]. Pass the
  /// widget's `mounted` getter so this service never touches a
  /// widget-bound ref after the caller has been disposed.
  Future<UserModel?> _reloadUser(String uid, {bool Function()? isActive}) async {
    if (isActive != null && !isActive()) return null;
    _ref.invalidate(currentUserModelProvider);
    try {
      await _ref.read(currentUserModelProvider.future);
    } catch (_) {}
    if (isActive != null && !isActive()) return null;
    return _ref.read(firestoreServiceProvider).getUser(uid);
  }

  Future<SuperTestActiveRunEnsureResult> ensureActiveRun({
    required UserModel user,
    String? scenarioType,
    String? categoryId,
    String? categoryName,
    String? serviceId,
    String? serviceName,
    bool Function()? isActive,
  }) async {
    if (!SuperTestGate.isEligibleUser(user)) {
      return const SuperTestActiveRunEnsureResult(ok: true);
    }
    if (isActive != null && !isActive()) {
      return const SuperTestActiveRunEnsureResult(
        ok: false,
        denyReasonCode: 'caller_inactive',
      );
    }

    final persona = _ref.read(superTestPersonaServiceProvider);
    var current = await _reloadUser(user.uid, isActive: isActive) ?? user;
    var runId = (current.activeSuperTestRunId ?? '').trim();

    if (runId.isNotEmpty) {
      SuperTestSession.activeSuperTestRunId = runId;
      final parent = current.activeSuperTestParentJobId?.trim();
      if (parent != null && parent.isNotEmpty) {
        SuperTestSession.activeSuperTestParentJobId = parent;
      }
      await persona.reloadSuperTestContext(current.uid);
      debugPrint('[SuperTestActiveRun] reuse runId=${_redact(runId)}');
      return SuperTestActiveRunEnsureResult(ok: true, testRunId: runId);
    }

    try {
      await persona.ensureAccount();
      if (isActive != null && !isActive()) {
        return const SuperTestActiveRunEnsureResult(
          ok: false,
          denyReasonCode: 'caller_inactive',
        );
      }
      current = await _reloadUser(user.uid, isActive: isActive) ?? current;
      runId = (current.activeSuperTestRunId ?? '').trim();
      if (runId.isNotEmpty) {
        SuperTestSession.activeSuperTestRunId = runId;
        await persona.reloadSuperTestContext(current.uid);
        return SuperTestActiveRunEnsureResult(ok: true, testRunId: runId);
      }

      final scenario =
          (scenarioType ??
                  scenarioForCategory(
                    categoryId: (categoryId ?? '').trim(),
                    categoryName: (categoryName ?? '').trim(),
                    serviceId: serviceId,
                    serviceName: serviceName,
                  ))
              .trim();

      debugPrint('[SuperTestActiveRun] startScenario scenario=$scenario');
      final started = await persona.startScenario(scenario);
      final minted = (started['testRunId']?.toString() ?? '').trim();

      for (var i = 0; i < 8; i++) {
        if (isActive != null && !isActive()) {
          return const SuperTestActiveRunEnsureResult(
            ok: false,
            denyReasonCode: 'caller_inactive',
          );
        }
        final refreshed = await _reloadUser(user.uid, isActive: isActive);
        final fromUser = (refreshed?.activeSuperTestRunId ?? '').trim();
        if (fromUser.isNotEmpty) {
          SuperTestSession.activeSuperTestRunId = fromUser;
          await persona.reloadSuperTestContext(user.uid);
          return SuperTestActiveRunEnsureResult(
            ok: true,
            testRunId: fromUser,
            startedNewRun: true,
          );
        }
        await Future<void>.delayed(const Duration(milliseconds: 250));
      }

      if (minted.isNotEmpty) {
        SuperTestSession.saveRun(
          testRunId: minted,
          scenario: started['scenarioName']?.toString() ?? scenario,
          step: started['currentStepId']?.toString(),
          parentJobId: started['parentJobId']?.toString(),
          expectedRole: started['currentExpectedRole']?.toString(),
          action: started['currentExpectedAction']?.toString(),
        );
      }

      final last = await _reloadUser(user.uid, isActive: isActive);
      final authoritative = (last?.activeSuperTestRunId ?? '').trim();
      if (authoritative.isEmpty) {
        debugPrint(
          '[SuperTestActiveRun] FAIL user doc missing activeSuperTestRunId '
          'minted=${_redact(minted)}',
        );
        return const SuperTestActiveRunEnsureResult(
          ok: false,
          denyReasonCode: 'super_test_run_missing',
          userMessage: formReadyMissingMessage,
        );
      }
      return SuperTestActiveRunEnsureResult(
        ok: true,
        testRunId: authoritative,
        startedNewRun: true,
      );
    } catch (e, st) {
      debugPrint('[SuperTestActiveRun] ensure failed: $e\n$st');
      return const SuperTestActiveRunEnsureResult(
        ok: false,
        denyReasonCode: 'super_test_run_missing',
        userMessage: formReadyMissingMessage,
      );
    }
  }

  static String _redact(String id) {
    if (id.length <= 8) return '***';
    return '${id.substring(0, 4)}…${id.substring(id.length - 4)}';
  }
}
