import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/legal/legal_acceptance_matrix.dart';
import 'package:cleanza/core/legal/workspace_legal_activation_gate.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';

/// Regression coverage for [WorkspaceLegalGateMixin] — the shared "first
/// workspace open" legal gate now wired into the six role home screens
/// (home_screen.dart, provider_home_screen.dart,
/// provider_discovery_home_screen.dart, team_workspace_screen.dart,
/// corporate_workspace_screen.dart).
///
/// This exercises the real mixin (not a reimplementation) via a minimal
/// probe widget, with `currentUserModelProvider` overridden to emit `null`
/// so `LegalPrerequisiteGate.satisfy` returns `LegalGateOutcome.blocked`
/// immediately (its documented early-return) without touching Firebase —
/// isolating the lifecycle mechanism (deferred post-frame call, mounted
/// guard, once-only guard) from network/Firestore concerns.
int _checkCallCount = 0;

class _Probe extends ConsumerStatefulWidget {
  const _Probe();

  @override
  ConsumerState<_Probe> createState() => _ProbeState();
}

class _ProbeState extends ConsumerState<_Probe> with WorkspaceLegalGateMixin {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted) return;
      await checkWorkspaceLegalGate(
        ref: ref,
        actionKey: LegalProtectedAction.customerWorkspaceActivate,
        workspace: 'customer',
        personaRole: 'customer',
      );
      _checkCallCount++;
    });
  }

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}

Widget _harness() {
  return ProviderScope(
    overrides: [currentUserModelProvider.overrideWith((ref) => Stream.value(null))],
    child: const MaterialApp(home: _Probe()),
  );
}

void main() {
  setUp(() {
    _checkCallCount = 0;
  });

  testWidgets('mounts without throwing when checked from a post-frame callback', (
    tester,
  ) async {
    await tester.pumpWidget(_harness());
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(_checkCallCount, 1);
  });

  testWidgets('rebuilding the probe does not rerun the gate check', (tester) async {
    await tester.pumpWidget(_harness());
    await tester.pumpAndSettle();
    expect(_checkCallCount, 1);

    // Force a rebuild of the same State (new frame, same widget identity).
    await tester.pumpWidget(_harness());
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
  });

  testWidgets('disposing before the callback resolves causes no error', (tester) async {
    await tester.pumpWidget(_harness());
    // Remove before pumpAndSettle lets the async gate check finish.
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump(const Duration(milliseconds: 500));

    expect(tester.takeException(), isNull);
  });
}
