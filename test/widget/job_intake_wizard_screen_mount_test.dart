import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

/// Regression coverage for the crash fixed in
/// `_JobIntakeWizardScreenState.initState` (job_intake_wizard_screen.dart):
/// `SuperTestActiveRunService.ensureActiveRun` -> `_reloadUser` ->
/// `ref.invalidate(currentUserModelProvider)` was being reached
/// synchronously from `initState()`, which throws
/// `dependOnInheritedWidgetOfExactType&lt;UncontrolledProviderScope&gt;() was
/// called before ... initState() completed`.
///
/// The real screen also default-constructs Firebase-backed fields (e.g.
/// `PriceResearchService`) purely by being instantiated, which would
/// require a full Firebase Core test bootstrap unrelated to this bug to
/// pump directly. This test isolates the exact mechanism instead: a
/// Riverpod provider invalidated from `initState()` vs. from a
/// post-frame callback, using the same `ConsumerStatefulWidget` shape the
/// wizard screen uses.
final _probeProvider = Provider<int>((ref) => 0);

class _InvalidatesDuringInitState extends ConsumerStatefulWidget {
  const _InvalidatesDuringInitState();

  @override
  ConsumerState<_InvalidatesDuringInitState> createState() =>
      _InvalidatesDuringInitStateState();
}

class _InvalidatesDuringInitStateState
    extends ConsumerState<_InvalidatesDuringInitState> {
  @override
  void initState() {
    super.initState();
    // The original bug: touching Riverpod's inherited state synchronously
    // before initState() has finished mounting the widget.
    ref.invalidate(_probeProvider);
  }

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}

class _InvalidatesAfterFirstFrame extends ConsumerStatefulWidget {
  const _InvalidatesAfterFirstFrame();

  @override
  ConsumerState<_InvalidatesAfterFirstFrame> createState() =>
      _InvalidatesAfterFirstFrameState();
}

class _InvalidatesAfterFirstFrameState
    extends ConsumerState<_InvalidatesAfterFirstFrame> {
  @override
  void initState() {
    super.initState();
    // The fix applied to job_intake_wizard_screen.dart: defer to a
    // post-frame callback and guard `mounted`, so the invalidate only runs
    // once initState() (and the first frame) has fully completed.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      ref.invalidate(_probeProvider);
    });
  }

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}

int _postFrameRunCount = 0;

class _CountingProbe extends ConsumerStatefulWidget {
  const _CountingProbe();

  @override
  ConsumerState<_CountingProbe> createState() => _CountingProbeState();
}

class _CountingProbeState extends ConsumerState<_CountingProbe> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      _postFrameRunCount++;
    });
  }

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}

class _RebuildHost extends StatefulWidget {
  const _RebuildHost({required this.controller});

  final ValueNotifier<int> controller;

  @override
  State<_RebuildHost> createState() => _RebuildHostState();
}

class _RebuildHostState extends State<_RebuildHost> {
  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_onTick);
  }

  void _onTick() => setState(() {});

  @override
  void dispose() {
    widget.controller.removeListener(_onTick);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [Text('tick:${widget.controller.value}'), const _CountingProbe()],
    );
  }
}

/// Mirrors the wizard's deferred-invalidate shape but with an extra async
/// gap before touching `ref`/`setState`, so the widget can be disposed while
/// the callback is still pending.
class _DelayedProbe extends ConsumerStatefulWidget {
  const _DelayedProbe();

  @override
  ConsumerState<_DelayedProbe> createState() => _DelayedProbeState();
}

class _DelayedProbeState extends ConsumerState<_DelayedProbe> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      unawaited(_run());
    });
  }

  Future<void> _run() async {
    await Future<void>.delayed(const Duration(milliseconds: 200));
    if (!mounted) return;
    ref.invalidate(_probeProvider);
    setState(() {});
  }

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}

void main() {
  testWidgets(
    'invalidating a Riverpod provider synchronously in initState throws '
    'the dependOnInheritedWidgetOfExactType lifecycle error',
    (tester) async {
      await tester.pumpWidget(
        const ProviderScope(child: MaterialApp(home: _InvalidatesDuringInitState())),
      );
      final error = tester.takeException();
      expect(error, isNotNull);
      expect(error.toString(), contains('dependOnInheritedWidgetOfExactType'));
    },
  );

  testWidgets(
    'deferring the same invalidate to a post-frame callback (the fix '
    'applied to JobIntakeWizardScreen) mounts without exception',
    (tester) async {
      await tester.pumpWidget(
        const ProviderScope(child: MaterialApp(home: _InvalidatesAfterFirstFrame())),
      );
      expect(tester.takeException(), isNull);

      // Runs exactly once: pumping further frames must not throw or loop.
      await tester.pump();
      await tester.pump();
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'rebuilding the host does not rerun the post-frame initializer '
    '(same pattern as JobIntakeWizardScreen.initState)',
    (tester) async {
      _postFrameRunCount = 0;
      final controller = ValueNotifier<int>(0);
      addTearDown(controller.dispose);

      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(home: _RebuildHost(controller: controller)),
        ),
      );
      expect(_postFrameRunCount, 1);

      controller.value = 1;
      await tester.pump();
      controller.value = 2;
      await tester.pump();

      expect(_postFrameRunCount, 1);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'disposing the widget before its deferred callback completes causes '
    'no ref/setState error',
    (tester) async {
      await tester.pumpWidget(
        const ProviderScope(child: MaterialApp(home: _DelayedProbe())),
      );
      expect(tester.takeException(), isNull);

      // Remove the widget from the tree before the 200ms delay elapses.
      await tester.pumpWidget(
        const ProviderScope(child: MaterialApp(home: SizedBox.shrink())),
      );
      await tester.pump(const Duration(milliseconds: 300));

      expect(tester.takeException(), isNull);
    },
  );
}
