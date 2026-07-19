/// Resolves the authoritative Super Test run for customer job creation.
///
/// Canonical source is the authenticated user document's
/// `activeSuperTestRunId`. In-memory [sessionActiveSuperTestRunId] must never
/// override a non-empty user document value.
class SuperTestJobCreateSession {
  const SuperTestJobCreateSession({
    required this.isSuperTestRequest,
    this.testRunId,
    this.actorKey,
    this.sessionWasStale = false,
    this.denyReasonCode,
    this.userMessage,
  });

  final bool isSuperTestRequest;
  final String? testRunId;
  final String? actorKey;
  final bool sessionWasStale;
  final String? denyReasonCode;
  final String? userMessage;

  bool get isDenied => denyReasonCode != null;
}

class SuperTestJobCreateSessionResolver {
  SuperTestJobCreateSessionResolver._();

  static const String customerActorKey = 'supertest:customer';

  static const String missingRunMessage =
      'Aktif Super Test oturumu hazırlanamadı. Form bilgileriniz korundu.';

  static const String staleRunUpdatedMessage =
      'Aktif test oturumu güncellendi. Bilgileriniz korundu; lütfen tekrar deneyin.';

  static const String actorMismatchMessage =
      'Bu işlem için müşteri test rolü gerekli.';

  /// Prefer user-document run ID; sync/ignore stale session memory.
  static SuperTestJobCreateSession resolve({
    required bool isTestAccount,
    required bool isSuperTestAccount,
    required String? userActiveSuperTestRunId,
    required String? sessionActiveSuperTestRunId,
    String? activePersonaActorKey,
  }) {
    final isSuper = isTestAccount == true && isSuperTestAccount == true;
    if (!isSuper) {
      return const SuperTestJobCreateSession(isSuperTestRequest: false);
    }

    final authoritative = (userActiveSuperTestRunId ?? '').trim();
    final session = (sessionActiveSuperTestRunId ?? '').trim();
    final sessionWasStale =
        session.isNotEmpty &&
        authoritative.isNotEmpty &&
        session != authoritative;

    if (authoritative.isEmpty) {
      return const SuperTestJobCreateSession(
        isSuperTestRequest: true,
        denyReasonCode: 'super_test_run_missing',
        userMessage: missingRunMessage,
      );
    }

    final actor = (activePersonaActorKey ?? customerActorKey).trim();
    if (actor.isNotEmpty && actor != customerActorKey) {
      return SuperTestJobCreateSession(
        isSuperTestRequest: true,
        testRunId: authoritative,
        actorKey: actor,
        sessionWasStale: sessionWasStale,
        denyReasonCode: 'super_test_actor_mismatch',
        userMessage: actorMismatchMessage,
      );
    }

    return SuperTestJobCreateSession(
      isSuperTestRequest: true,
      testRunId: authoritative,
      actorKey: customerActorKey,
      sessionWasStale: sessionWasStale,
    );
  }
}
