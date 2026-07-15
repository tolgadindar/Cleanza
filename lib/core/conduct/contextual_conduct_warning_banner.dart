import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'contextual_warning_catalog.dart';
import '../../screens/legal/prohibited_conduct_policy_screen.dart';

/// Compact contextual warning banner for protected actions.
class ContextualConductWarningBanner extends StatelessWidget {
  const ContextualConductWarningBanner({
    super.key,
    required this.placement,
    this.dense = false,
  });

  final String placement;
  final bool dense;

  @override
  Widget build(BuildContext context) {
    final warning = ContextualWarningCatalog.forPlacement(placement);
    if (warning == null) return const SizedBox.shrink();

    return Container(
      width: double.infinity,
      margin: EdgeInsets.only(bottom: dense ? 8 : 12),
      padding: EdgeInsets.all(dense ? 10 : 12),
      decoration: BoxDecoration(
        color: Colors.orange.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: Colors.orange.withValues(alpha: 0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            warning.titleTr,
            style: const TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w700,
              fontSize: 13,
            ),
          ),
          const SizedBox(height: 6),
          for (final b in warning.bulletsTr)
            Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '• ',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.9),
                    ),
                  ),
                  Expanded(
                    child: Text(
                      b,
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.9),
                        fontSize: dense ? 11.5 : 12.5,
                        height: 1.35,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          Align(
            alignment: Alignment.centerRight,
            child: TextButton(
              onPressed: () {
                Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => ProhibitedConductPolicyScreen(
                      initialRoleHint: _roleHint(placement),
                    ),
                  ),
                );
              },
              child: const Text('Yasaklı Davranış ve Yaptırımlar'),
            ),
          ),
        ],
      ),
    );
  }

  static String _roleHint(String placement) {
    switch (placement) {
      case ConductWarningPlacement.corporateApproval:
        return 'corporate';
      case ConductWarningPlacement.teamLeaderReview:
        return 'team_leader';
      case ConductWarningPlacement.offerSubmission:
      case ConductWarningPlacement.pestControl:
      case ConductWarningPlacement.periodicControl:
      case ConductWarningPlacement.evidenceUpload:
      case ConductWarningPlacement.addressReveal:
        return 'provider';
      case ConductWarningPlacement.payment:
        return 'customer';
      default:
        return 'customer';
    }
  }
}
