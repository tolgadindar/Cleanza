import 'package:flutter/material.dart';

import '../../core/orchestration/current_action_result.dart';
import '../../core/theme/app_theme.dart';

/// Renders exactly one primary directive from [CurrentActionResult].
///
/// Future workflow steps must not appear as clickable controls here.
class CurrentActionDirectiveCard extends StatelessWidget {
  const CurrentActionDirectiveCard({
    super.key,
    required this.result,
    this.onPrimaryAction,
    this.onSecondary,
    this.busy = false,
    this.addressNavigation,
    this.showSecondaryUtilities = true,
  });

  final CurrentActionResult result;
  final VoidCallback? onPrimaryAction;
  final void Function(String utilityId)? onSecondary;
  final bool busy;
  final Widget? addressNavigation;

  /// False where no [onSecondary] handler is wired (the buttons would do
  /// nothing) or the same links already appear elsewhere on the screen.
  final bool showSecondaryUtilities;

  @override
  Widget build(BuildContext context) {
    final utilities = result.secondaryUtilityIds
        .where(
          (id) =>
              id != CurrentActionKeys.secondaryMapsGoogle &&
              id != CurrentActionKeys.secondaryMapsYandex,
        )
        .toList();
    final navUtilities =
        result.addressAccess == AddressAccessClassification.fullAuthorized
        ? result.secondaryUtilityIds
              .where(
                (id) =>
                    id == CurrentActionKeys.secondaryMapsGoogle ||
                    id == CurrentActionKeys.secondaryMapsYandex,
              )
              .toList()
        : const <String>[];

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
          Text(
            result.labelTr,
            style: TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w700,
              fontSize: 16,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            result.descriptionTr,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.9),
              height: 1.35,
            ),
          ),
          if (result.progressPercent != null) ...[
            const SizedBox(height: 10),
            LinearProgressIndicator(
              value: (result.progressPercent!.clamp(0, 100)) / 100,
              backgroundColor: Colors.white12,
              color: AppTheme.accentMustard,
            ),
          ],
          if ((result.safeBlockingMessageTr ?? '').isNotEmpty &&
              !result.isExecutable &&
              result.safeBlockingMessageTr != result.descriptionTr) ...[
            const SizedBox(height: 10),
            Text(
              result.safeBlockingMessageTr!,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.85),
                height: 1.35,
              ),
            ),
          ],
          if (addressNavigation != null &&
              result.addressAccess ==
                  AddressAccessClassification.fullAuthorized) ...[
            const SizedBox(height: 12),
            addressNavigation!,
          ],
          if (result.isExecutable) ...[
            const SizedBox(height: 14),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                key: const Key('current_action_primary'),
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
                    : Text(result.labelTr),
              ),
            ),
          ],
          if (showSecondaryUtilities &&
              (utilities.isNotEmpty || navUtilities.isNotEmpty)) ...[
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final id in [...utilities, ...navUtilities])
                  TextButton(
                    key: Key('current_action_secondary_$id'),
                    onPressed: onSecondary == null
                        ? null
                        : () => onSecondary!(id),
                    child: Text(
                      _utilityLabel(id),
                      style: TextStyle(
                        color: AppTheme.accentMustard,
                        fontSize: 13,
                      ),
                    ),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  static String _utilityLabel(String id) {
    switch (id) {
      case CurrentActionKeys.secondaryDetail:
        return 'Detayları Gör';
      case CurrentActionKeys.secondaryHelp:
        return 'Yardım';
      case CurrentActionKeys.secondaryReport:
        return 'Sorun Bildir';
      case CurrentActionKeys.secondaryHistory:
        return 'Geçmişi Gör';
      case CurrentActionKeys.secondaryMapsGoogle:
        return 'Google Haritalar';
      case CurrentActionKeys.secondaryMapsYandex:
        return 'Yandex Navigasyon';
      default:
        return id;
    }
  }
}
