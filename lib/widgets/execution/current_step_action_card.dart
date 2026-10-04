import 'package:flutter/material.dart';

import '../../core/execution/current_step.dart';
import '../../core/theme/app_theme.dart';

/// Reusable requester/worker presentation of a single [CurrentStepSnapshot].
class CurrentStepActionCard extends StatelessWidget {
  const CurrentStepActionCard({
    super.key,
    required this.snapshot,
    this.onPrimaryAction,
    this.busy = false,
    this.showPackage = true,
    this.addressNavigation,
  });

  final CurrentStepSnapshot snapshot;
  final VoidCallback? onPrimaryAction;
  final bool busy;
  final bool showPackage;

  /// Optional authorized address + Google/Yandex (shown above primary action).
  final Widget? addressNavigation;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: Colors.white12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (showPackage &&
              (snapshot.packageTitle ?? '').trim().isNotEmpty) ...[
            Text(
              snapshot.packageTitle!,
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w800,
                fontSize: 16,
              ),
            ),
            const SizedBox(height: 6),
          ],
          if ((snapshot.assignedWorkerName ?? '').trim().isNotEmpty)
            Text(
              'Atanan: ${snapshot.assignedWorkerName}',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.75),
                fontSize: 13,
              ),
            ),
          const SizedBox(height: 8),
          Text(
            snapshot.currentStepLabel,
            style: TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            snapshot.currentStatusDescription,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.9),
              height: 1.35,
            ),
          ),
          if ((snapshot.completedStepSummary ?? '').isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              'Tamamlanan: ${snapshot.completedStepSummary}',
              style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.38), fontSize: 12),
            ),
          ],
          if ((snapshot.waitingReason ?? '').isNotEmpty &&
              !snapshot.hasPrimaryAction) ...[
            const SizedBox(height: 10),
            Text(
              snapshot.waitingReason!,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.8),
                height: 1.35,
              ),
            ),
          ],
          if (addressNavigation != null) ...[
            const SizedBox(height: 12),
            addressNavigation!,
          ],
          if (snapshot.hasPrimaryAction) ...[
            const SizedBox(height: 14),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: busy ? null : onPrimaryAction,
                style: FilledButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: Colors.black,
                  minimumSize: const Size.fromHeight(44),
                ),
                child: busy
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : Text(snapshot.primaryActionLabel),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
