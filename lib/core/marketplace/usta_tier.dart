import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

/// The badge an usta earned with finished jobs. The server decides
/// (functions/src/marketplace/usta_tier_core.ts) and is the only writer of
/// `users.ustaTier`; the app only shows it. Not the staff-set `isBadged`.
enum UstaTier {
  usta('usta', null),
  rozetli('rozetli', 'Rozetli Usta'),
  cleanzaUstasi('cleanza_ustasi', 'Cleanza Ustası');

  const UstaTier(this.id, this.badge);
  final String id;

  /// Null for the first tier: nothing to show.
  final String? badge;

  /// Anything unknown or missing is the first tier.
  static UstaTier fromId(Object? id) =>
      values.firstWhere((tier) => tier.id == id, orElse: () => usta);
}

/// The earned badge as one line; takes no room for the first tier.
class UstaTierBadge extends StatelessWidget {
  const UstaTierBadge(this.tier, {super.key});
  final UstaTier tier;

  @override
  Widget build(BuildContext context) {
    final badge = tier.badge;
    if (badge == null) return const SizedBox.shrink();
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(
          tier == UstaTier.cleanzaUstasi ? Icons.workspace_premium : Icons.verified_rounded,
          size: 18,
          color: AppTheme.accentMustard,
        ),
        const SizedBox(width: 4),
        Flexible(
          child: Text(badge, style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w700)),
        ),
      ],
    );
  }
}
