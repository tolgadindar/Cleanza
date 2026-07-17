import 'package:flutter/widgets.dart';

/// Aktif akış testi bağlamı — rol geçişinden sonra deep-link için.
class WorkflowTestSession {
  WorkflowTestSession._();

  static String? testRunId;
  static String? parentJobId;
  static String? childJobId;
  static String? expectedRole;
  static String? expectedAction;
  static String? scenarioType;
  static String? returnRoute;
  static String? previousUid;
  static String? targetEmail;
  static String? lastResolvedRole;
  static String? lastTargetRoute;
  static String? lastSwitchResult;
  static String? currentStepId;

  /// Rol geçişi sırasında UI / guard’lar için.
  static bool isSwitchingTestAccount = false;

  /// Rol geçişi sonrası açılacak ekran (stack temizlenerek).
  static WidgetBuilder? pendingScreenBuilder;

  /// Aynı UID için çift yönlendirmeyi engeller (CrmAccessGate yarışı).
  static String? navigationHandledForUid;

  static void saveFromRun({
    required String runId,
    required String? parentId,
    List<String> childIds = const [],
    String? role,
    String? action,
    String? scenario,
  }) {
    testRunId = runId;
    parentJobId = parentId;
    childJobId = childIds.isNotEmpty ? childIds.first : null;
    expectedRole = role;
    expectedAction = action;
    scenarioType = scenario;
    returnRoute = '/crm/workflow-test-center';
  }

  static void clearSwitchDebug() {
    previousUid = null;
    targetEmail = null;
    lastResolvedRole = null;
    lastTargetRoute = null;
    lastSwitchResult = null;
    currentStepId = null;
    isSwitchingTestAccount = false;
  }

  static void clearPendingNavigation() {
    pendingScreenBuilder = null;
  }

  static void clearAll() {
    testRunId = null;
    parentJobId = null;
    childJobId = null;
    expectedRole = null;
    expectedAction = null;
    scenarioType = null;
    returnRoute = null;
    navigationHandledForUid = null;
    clearPendingNavigation();
    clearSwitchDebug();
  }
}
