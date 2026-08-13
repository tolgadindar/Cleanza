import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'legal_prerequisite_gate.dart';

/// Shared "first workspace open" legal-gate check for role home screens.
///
/// Mount this via a post-frame callback in `initState` — never call
/// synchronously from `initState` itself, since [LegalPrerequisiteGate.satisfy]
/// reads Riverpod-scoped providers and may push a new route; doing that
/// before the widget tree finishes its first frame throws
/// `dependOnInheritedWidgetOfExactType<UncontrolledProviderScope>` (the exact
/// crash previously fixed in `job_intake_wizard_screen.dart`'s Super Test
/// active-run check).
mixin WorkspaceLegalGateMixin<T extends StatefulWidget> on State<T> {
  bool _workspaceLegalGateChecked = false;
  bool _workspaceLegalGateInFlight = false;

  /// Runs once per State lifetime. Call from a post-frame callback in
  /// [State.initState]. Safe to call again (e.g. on rebuild) — it no-ops
  /// after the first successful check.
  Future<void> checkWorkspaceLegalGate({
    required WidgetRef ref,
    required String actionKey,
    required String workspace,
    String? personaRole,
  }) async {
    if (_workspaceLegalGateChecked || _workspaceLegalGateInFlight) return;
    _workspaceLegalGateInFlight = true;
    try {
      if (!mounted) return;
      await LegalPrerequisiteGate.satisfy(
        context,
        ref,
        actionKey: actionKey,
        personaRole: personaRole,
        workspace: workspace,
      );
      if (!mounted) return;
      _workspaceLegalGateChecked = true;
    } catch (e, st) {
      debugPrint('[WorkspaceLegalGateMixin] $workspace gate check failed: $e\n$st');
    } finally {
      _workspaceLegalGateInFlight = false;
    }
  }
}
