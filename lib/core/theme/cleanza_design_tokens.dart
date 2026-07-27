import 'package:flutter/material.dart';

import 'app_theme.dart';

/// Phase 20 spacing, radius, and layout tokens.
///
/// Brand colors delegate to the restored Cleanza olive/orange palette in
/// [CleanzaColors] — not the rejected navy/turquoise experiment.
class CleanzaDesignTokens {
  CleanzaDesignTokens._();

  // --- Brand palette (legacy Cleanza identity) ---
  static const Color brandAccent = CleanzaColors.accentOrange;
  static const Color background = CleanzaColors.background;
  static const Color surface = CleanzaColors.surface;
  static const Color textPrimary = CleanzaColors.textPrimary;
  static const Color textSecondary = CleanzaColors.textSecondary;
  static const Color textMuted = Color(0x99FFFFFF);
  static const Color success = CleanzaColors.success;
  static const Color warning = CleanzaColors.warning;
  static const Color error = CleanzaColors.error;
  static const Color info = CleanzaColors.info;
  static const Color border = CleanzaColors.border;
  static const Color divider = CleanzaColors.divider;

  // --- Spacing scale ---
  static const double space4 = 4;
  static const double space8 = 8;
  static const double space12 = 12;
  static const double space16 = 16;
  static const double space24 = 24;
  static const double space32 = 32;

  static const EdgeInsets pagePadding = EdgeInsets.symmetric(
    horizontal: space16,
    vertical: space16,
  );

  // --- Radius scale ---
  static const double radiusSmall = 8;
  static const double radiusMedium = 12;
  static const double radiusLarge = 16;
  static const double buttonRadius = 12;

  // --- Typography scale ---
  static const double displayTitle = 30;
  static const double pageTitle = 23;
  static const double sectionTitle = 17;
  static const double body = 15;
  static const double supporting = 13;
  static const double button = 15;

  // --- Touch targets ---
  static const double minTouchTarget = 48;

  // --- Layout ---
  static const double maxContentWidth = 1100;
  static const double tabletBreakpoint = 720;
  static const double desktopBreakpoint = 1024;
}
