import 'package:flutter/material.dart';

import 'app_theme.dart';

/// Phase 20 spacing, radius, and layout tokens.
///
/// Brand colors delegate to the restored Cleanza olive/orange palette in
/// [CleanzaColors] — not the rejected navy/turquoise experiment.
class CleanzaDesignTokens {
  CleanzaDesignTokens._();

  // --- Brand palette (legacy Cleanza identity) ---
  // Getters, not const — mirrors AppTheme's aliases so these also switch
  // with AppThemeMode.brightness (day/night). See app_theme.dart.
  static Color get brandAccent => AppThemeMode.isLight
      ? CleanzaLightColors.accentOrange
      : CleanzaColors.accentOrange;
  static Color get background => AppThemeMode.isLight
      ? CleanzaLightColors.background
      : CleanzaColors.background;
  static Color get surface =>
      AppThemeMode.isLight ? CleanzaLightColors.surface : CleanzaColors.surface;
  static Color get textPrimary => AppThemeMode.isLight
      ? CleanzaLightColors.textPrimary
      : CleanzaColors.textPrimary;
  static Color get textSecondary => AppThemeMode.isLight
      ? CleanzaLightColors.textSecondary
      : CleanzaColors.textSecondary;
  static Color get textMuted => AppThemeMode.isLight
      ? const Color(0x9922301F)
      : const Color(0x99FFFFFF);
  static Color get success =>
      AppThemeMode.isLight ? CleanzaLightColors.success : CleanzaColors.success;
  static Color get warning =>
      AppThemeMode.isLight ? CleanzaLightColors.warning : CleanzaColors.warning;
  static Color get error =>
      AppThemeMode.isLight ? CleanzaLightColors.error : CleanzaColors.error;
  static Color get info =>
      AppThemeMode.isLight ? CleanzaLightColors.info : CleanzaColors.info;
  static Color get border =>
      AppThemeMode.isLight ? CleanzaLightColors.border : CleanzaColors.border;
  static Color get divider =>
      AppThemeMode.isLight ? CleanzaLightColors.divider : CleanzaColors.divider;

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
