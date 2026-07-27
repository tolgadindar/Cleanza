import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/shell/workspace_destinations.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import 'cleanza_assistant_actions.dart';
import 'cleanza_assistant_hint_state.dart';
import 'cleanza_assistant_icon.dart';
import 'cleanza_assistant_role.dart';
import 'cleanza_assistant_sheet.dart';

/// Persistent bottom-right Cleanza Rehber entry point.
class CleanzaAssistantLauncher extends StatefulWidget {
  const CleanzaAssistantLauncher({
    super.key,
    required this.role,
    this.jobId,
    this.testRunId,
    this.staff,
    this.caseId,
    this.bottomOffset,
    this.rightOffset = 16,
    this.showRecommendationDot = false,
  });

  final CleanzaAssistantRole role;
  final String? jobId;
  final String? testRunId;
  final StaffModel? staff;
  final String? caseId;
  final double? bottomOffset;
  final double rightOffset;
  final bool showRecommendationDot;

  static double resolveBottomInset(BuildContext context) {
    final padding = MediaQuery.paddingOf(context).bottom;
    final width = MediaQuery.sizeOf(context).width;
    final usesBottomBar =
        ShellBreakpoints.modeForWidth(width) == ShellNavMode.bottomBar;
    return padding + (usesBottomBar ? 72 : 16);
  }

  @override
  State<CleanzaAssistantLauncher> createState() =>
      _CleanzaAssistantLauncherState();
}

class _CleanzaAssistantLauncherState extends State<CleanzaAssistantLauncher> {
  bool _showHint = false;
  Timer? _hintTimer;

  @override
  void initState() {
    super.initState();
    _loadHint();
  }

  Future<void> _loadHint() async {
    final show = await CleanzaAssistantHintState.shouldShowHint(
      assistantRoleHintKey(widget.role),
    );
    if (!mounted) return;
    setState(() => _showHint = show);
    if (show) {
      _hintTimer = Timer(const Duration(seconds: 8), _dismissHint);
    }
  }

  Future<void> _dismissHint() async {
    _hintTimer?.cancel();
    await CleanzaAssistantHintState.dismissHint(
      assistantRoleHintKey(widget.role),
    );
    if (mounted) setState(() => _showHint = false);
  }

  void _openSheet() {
    _dismissHint();
    CleanzaAssistantSheet.show(
      context,
      role: widget.role,
      jobId: widget.jobId,
      testRunId: widget.testRunId,
      staff: widget.staff,
      caseId: widget.caseId,
    );
  }

  @override
  void dispose() {
    _hintTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final view = View.maybeOf(context);
    final keyboardInset = view?.viewInsets.bottom ?? 0;
    final mediaKeyboard = MediaQuery.viewInsetsOf(context).bottom;
    final keyboardOpen = keyboardInset > 80 || mediaKeyboard > 80;
    if (keyboardOpen) return const SizedBox.shrink();

    final bottom =
        (widget.bottomOffset ??
            CleanzaAssistantLauncher.resolveBottomInset(context)) +
        MediaQuery.viewInsetsOf(context).bottom;

    return Positioned(
      right: widget.rightOffset,
      bottom: bottom,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          if (_showHint) ...[
            _FirstUseLabel(onDismiss: _dismissHint),
            const SizedBox(width: 8),
          ],
          Semantics(
            button: true,
            label: widget.role.semanticsLabelTr,
            hint: widget.role.semanticsHintTr,
            child: Material(
              color: AppTheme.backgroundOlive,
              elevation: 6,
              shadowColor: AppTheme.accentMustard.withValues(alpha: 0.35),
              shape: CircleBorder(
                side: BorderSide(color: AppTheme.accentMustard, width: 2),
              ),
              child: InkWell(
                customBorder: const CircleBorder(),
                onTap: _openSheet,
                child: SizedBox(
                  width: 52,
                  height: 52,
                  child: Stack(
                    alignment: Alignment.center,
                    children: [
                      const CleanzaAssistantIcon(size: 28),
                      if (widget.showRecommendationDot)
                        Positioned(
                          top: 10,
                          right: 10,
                          child: Container(
                            width: 8,
                            height: 8,
                            decoration: const BoxDecoration(
                              color: AppTheme.accentMustard,
                              shape: BoxShape.circle,
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _FirstUseLabel extends StatelessWidget {
  const _FirstUseLabel({required this.onDismiss});

  final VoidCallback onDismiss;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppTheme.surfaceOlive,
      elevation: 4,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        onTap: onDismiss,
        borderRadius: BorderRadius.circular(12),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: AppTheme.accentMustard.withValues(alpha: 0.6),
            ),
          ),
          child: const Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                'Cleanza Rehber',
                style: TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.w700,
                  fontSize: 12,
                ),
              ),
              Text(
                'Sor, yönlendireyim',
                style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 10),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Wraps workspace body content with the floating assistant control.
class CleanzaAssistantOverlay extends StatelessWidget {
  const CleanzaAssistantOverlay({
    super.key,
    required this.child,
    required this.role,
    this.jobId,
    this.testRunId,
    this.staff,
    this.caseId,
    this.enabled = true,
    this.bottomOffset,
    this.rightOffset = 16,
    this.showRecommendationDot = false,
  });

  final Widget child;
  final CleanzaAssistantRole role;
  final String? jobId;
  final String? testRunId;
  final StaffModel? staff;
  final String? caseId;
  final bool enabled;
  final double? bottomOffset;
  final double rightOffset;
  final bool showRecommendationDot;

  @override
  Widget build(BuildContext context) {
    return Stack(
      clipBehavior: Clip.none,
      children: [
        child,
        if (enabled)
          CleanzaAssistantLauncher(
            role: role,
            jobId: jobId,
            testRunId: testRunId,
            staff: staff,
            caseId: caseId,
            bottomOffset: bottomOffset,
            rightOffset: rightOffset,
            showRecommendationDot: showRecommendationDot,
          ),
      ],
    );
  }
}

/// @deprecated Use [CleanzaAssistantLauncher] or [CleanzaAssistantOverlay].
typedef CleanzaFloatingAssistantButton = CleanzaAssistantLauncher;
