import 'package:flutter/foundation.dart';

import '../payment/mock_payment_policy.dart';
import '../test_accounts/test_account_constants.dart';
import '../workspace/canonical_workspace.dart';
import 'super_test_persona.dart';

/// Structured Super Test login diagnostics — never logs secrets.
class SuperTestLoginDiagnostics {
  SuperTestLoginDiagnostics._();

  static void log({
    required String stage,
    String? email,
    String? uid,
    String? authCode,
    String? authMessage,
    bool? authSucceeded,
    bool? userDocExists,
    bool? isSuperTestAccount,
    bool? isTestAccount,
    String? activeSuperTestRunId,
    String? activeWorkspace,
    String? activeTestPersona,
    String? activeActorKey,
    String? intendedWorkspace,
    String? resolvedPersona,
    String? failureKind,
    Object? error,
  }) {
    if (!MockPaymentPolicy.isLocalhostOrDebug() &&
        !TestAccountConstants.isSuperTestEmail(email)) {
      return;
    }

    final safeEmail = TestAccountConstants.isSuperTestEmail(email)
        ? TestAccountConstants.superTestEmail
        : (email == null || email.isEmpty ? null : 'redacted');

    debugPrint(
      '[SuperTestLogin] stage=$stage '
      'email=$safeEmail '
      'uid=${uid ?? 'null'} '
      'authCode=${authCode ?? 'null'} '
      'authSucceeded=${authSucceeded ?? 'n/a'} '
      'userDocExists=${userDocExists ?? 'n/a'} '
      'isSuper=${isSuperTestAccount ?? 'n/a'} '
      'isTest=${isTestAccount ?? 'n/a'} '
      'runId=${_short(activeSuperTestRunId)} '
      'workspace=${activeWorkspace ?? 'null'} '
      'persona=${activeTestPersona ?? 'null'} '
      'actor=${activeActorKey ?? 'null'} '
      'intended=${intendedWorkspace ?? 'null'} '
      'resolvedPersona=${resolvedPersona ?? 'null'} '
      'failureKind=${failureKind ?? 'null'} '
      'authMessage=${_safeMsg(authMessage)} '
      'error=${_safeMsg(error?.toString())}',
    );
  }

  static SuperTestPersona personaForPublicEntry({
    required CanonicalWorkspace intended,
    String? storedPersonaRaw,
  }) {
    final stored = SuperTestPersonaX.tryParse(storedPersonaRaw);
    final canonical = stored == null
        ? null
        : SuperTestPersonaX.canonicalize(stored);

    switch (intended) {
      case CanonicalWorkspace.customer:
        return SuperTestPersona.customer;
      case CanonicalWorkspace.corporate:
        return SuperTestPersona.corporateRequester;
      case CanonicalWorkspace.provider:
        if (canonical == null) return SuperTestPersona.providerNormal;
        if (canonical == SuperTestPersona.customer ||
            canonical == SuperTestPersona.corporateRequester) {
          return SuperTestPersona.providerNormal;
        }
        return canonical;
    }
  }

  static String? _short(String? value) {
    final v = value?.trim();
    if (v == null || v.isEmpty) return null;
    if (v.length <= 12) return v;
    return '${v.substring(0, 8)}…';
  }

  static String? _safeMsg(String? raw) {
    if (raw == null || raw.isEmpty) return null;
    var s = raw.replaceAll(
      RegExp(r'password[=:]\s*\S+', caseSensitive: false),
      'password=***',
    );
    s = s.replaceAll(RegExp(r'CleanzaTest\S*', caseSensitive: false), '***');
    if (s.length > 180) s = '${s.substring(0, 180)}…';
    return s;
  }
}
