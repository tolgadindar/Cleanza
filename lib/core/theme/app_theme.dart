import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Global current-mode holder. AppTheme's color getters read this instead of
/// a fixed constant so the whole app can switch between the night (original)
/// and day palettes. Written only by [ThemeModeController]
/// (theme_mode_controller.dart) — never set this directly elsewhere.
///
/// A [ValueNotifier] rather than a plain field so main.dart's root widget
/// can key its MaterialApp off it and force a full remount on change —
/// static getters aren't part of Flutter's InheritedWidget rebuild chain, so
/// without that remount, already-built screens would keep showing stale
/// colors after a mode switch.
class AppThemeMode {
  AppThemeMode._();

  static final ValueNotifier<Brightness> brightness = ValueNotifier<Brightness>(
    Brightness.dark,
  );

  static bool get isLight => brightness.value == Brightness.light;
}

/// Exact tokens extracted from the Cleanza login landing screen
/// ([LoginEntryScreen] in auth_route_guard.dart). This is the app's fixed
/// brand-identity dark palette — the pre-auth landing screen intentionally
/// stays on this regardless of the signed-in customer's day/night
/// preference, so these values are NOT mode-aware and must stay literal
/// constants.
///
/// Source values (do not change without updating the login landing):
/// - scaffold / page background: `Color(0xFF2F3E2E)`
/// - card / elevated surface: `Color(0xFF3D4F3C)`
/// - accent orange: `Color(0xFFF59E0B)`
/// - primary text: white
class CleanzaColors {
  CleanzaColors._();

  // --- Login-screen source of truth ---
  static const Color background = Color(0xFF2F3E2E);
  static const Color surface = Color(0xFF3D4F3C);
  static const Color accentOrange = Color(0xFFF59E0B);
  static const Color textPrimary = Color(0xFFFFFFFF);
  static const Color textSecondary = Color(0xCCFFFFFF); // white ~80%

  // --- Progressive green hierarchy ---
  static const Color backgroundSecondary = Color(0xFF25332A);
  static const Color surfaceElevated = Color(0xFF4A5F48);
  static const Color surfaceSelected = Color(0xFF455A43);
  static const Color primary = Color(0xFF2F3E2E);
  static const Color primaryContainer = Color(0xFF3D4F3C);

  static const Color border = Color(0x66FFFFFF); // white ~40%
  static const Color divider = Color(0x33FFFFFF); // white ~20%

  // --- Semantic status (preserved, readable on olive) ---
  static const Color success = Color(0xFF4CAF7A);
  static const Color error = Color(0xFFE57373);
  static const Color warning = Color(0xFFF59E0B);
  static const Color info = Color(0xFF64B5F6);
  static const Color testMode = Color(0xFFB39DDB);
}

/// Gündüz (day) palette — derived from the owner-supplied brand reference
/// (cream background, deep-ink-green headings, mustard/orange accent,
/// warm-grey body text). Same accent hue as [CleanzaColors] so the brand
/// reads consistently in both modes; only the ink/background pairing flips.
class CleanzaLightColors {
  CleanzaLightColors._();

  static const Color background = Color(0xFFF7F3EA); // warm cream
  static const Color surface = Color(0xFFFFFFFF);
  static const Color accentOrange = Color(0xFFF59E0B); // same brand accent
  static const Color textPrimary = Color(0xFF22301F); // deep ink green
  static const Color textSecondary = Color(0xFF6E6A5C); // warm grey

  static const Color backgroundSecondary = Color(0xFFEFE9DA);
  static const Color surfaceElevated = Color(0xFFFFFFFF);
  static const Color surfaceSelected = Color(0xFFF3E7C9);
  static const Color primary = Color(0xFF2F3E2E);
  static const Color primaryContainer = Color(0xFFFBEAC7);

  static const Color border = Color(0x1F22301F); // ink ~12%
  static const Color divider = Color(0x1422301F); // ink ~8%

  // Deepened versus the dark-mode values for AA contrast on a light ground.
  static const Color success = Color(0xFF2F8F5B);
  static const Color error = Color(0xFFD64545);
  static const Color warning = Color(0xFFB8792C);
  static const Color info = Color(0xFF2E7DD6);
  static const Color testMode = Color(0xFF7C5CBF);
}

class AppTheme {
  /// Backward-compatible aliases — map to the current-mode tokens so
  /// existing `AppTheme.*` usages pick up day/night switching automatically.
  /// These are getters (not `const`) specifically so they can react to
  /// [AppThemeMode]; any call site that needs a compile-time constant must
  /// use a literal color instead.
  static Color get primaryOlive =>
      AppThemeMode.isLight ? CleanzaLightColors.primary : CleanzaColors.primary;
  static Color get backgroundOlive => AppThemeMode.isLight
      ? CleanzaLightColors.background
      : CleanzaColors.background;
  static Color get textCream => AppThemeMode.isLight
      ? CleanzaLightColors.textPrimary
      : CleanzaColors.textPrimary;
  static Color get accentMustard => AppThemeMode.isLight
      ? CleanzaLightColors.accentOrange
      : CleanzaColors.accentOrange;
  static Color get secondaryGrey => AppThemeMode.isLight
      ? CleanzaLightColors.textSecondary
      : const Color(0xFF9AA39A);
  static Color get surfaceOlive =>
      AppThemeMode.isLight ? CleanzaLightColors.surface : CleanzaColors.surface;
  static Color get navyBlue => primaryOlive;
  static Color get champagneGold => accentMustard;
  static Color get creamPaper => backgroundOlive;
  static Color get softGrey => secondaryGrey;
  static Color get darkText => textCream;

  static const List<String> fontFallback = ['Inter', 'Roboto', 'sans-serif'];
  static const double cardRadius = 16;
  static const double fieldRadius = 12;
  static const EdgeInsets pagePadding = EdgeInsets.symmetric(
    horizontal: 20,
    vertical: 16,
  );

  static TextStyle _lato({
    double? size,
    FontWeight? weight,
    double? letterSpacing,
    double? height,
    Color? color,
  }) {
    return GoogleFonts.lato(
      fontSize: size,
      fontWeight: weight,
      letterSpacing: letterSpacing,
      height: height,
      color: color,
    ).copyWith(fontFamilyFallback: fontFallback);
  }

  static ColorScheme colorSchemeFor(Brightness brightness) {
    final isLight = brightness == Brightness.light;
    final bg = isLight ? CleanzaLightColors.background : CleanzaColors.background;
    final surface = isLight ? CleanzaLightColors.surface : CleanzaColors.surface;
    final accent = isLight
        ? CleanzaLightColors.accentOrange
        : CleanzaColors.accentOrange;
    final textPrimary = isLight
        ? CleanzaLightColors.textPrimary
        : CleanzaColors.textPrimary;
    final textSecondary = isLight
        ? CleanzaLightColors.textSecondary
        : CleanzaColors.textSecondary;
    final surfaceElevated = isLight
        ? CleanzaLightColors.surfaceElevated
        : CleanzaColors.surfaceElevated;
    final surfaceSelected = isLight
        ? CleanzaLightColors.surfaceSelected
        : CleanzaColors.surfaceSelected;
    final primaryContainer = isLight
        ? CleanzaLightColors.primaryContainer
        : CleanzaColors.primaryContainer;
    final error = isLight ? CleanzaLightColors.error : CleanzaColors.error;
    final border = isLight ? CleanzaLightColors.border : CleanzaColors.border;
    final divider = isLight ? CleanzaLightColors.divider : CleanzaColors.divider;
    // The two modes' surfaces, swapped — used for Material's "inverse"
    // slots (e.g. SnackBar-on-light-theme uses a dark chip and vice versa).
    final inverseSurface = isLight ? CleanzaColors.surface : CleanzaLightColors.surface;
    final onInverseSurface =
        isLight ? CleanzaColors.textPrimary : CleanzaLightColors.textPrimary;

    return ColorScheme(
      brightness: brightness,
      primary: accent,
      onPrimary: bg,
      primaryContainer: primaryContainer,
      onPrimaryContainer: textPrimary,
      secondary: accent,
      onSecondary: bg,
      secondaryContainer: accent.withValues(alpha: isLight ? 0.16 : 0.2),
      onSecondaryContainer: textPrimary,
      tertiary: surfaceElevated,
      onTertiary: textPrimary,
      tertiaryContainer: surfaceSelected,
      onTertiaryContainer: textPrimary,
      error: error,
      onError: isLight ? Colors.white : CleanzaColors.textPrimary,
      surface: surface,
      onSurface: textPrimary,
      surfaceContainerHighest: surfaceElevated,
      onSurfaceVariant: textSecondary,
      outline: border,
      outlineVariant: divider,
      shadow: isLight ? const Color(0x1F000000) : const Color(0x73000000),
      scrim: const Color(0x99000000),
      inverseSurface: inverseSurface,
      onInverseSurface: onInverseSurface,
      inversePrimary: accent,
      surfaceTint: accent,
    );
  }

  static ColorScheme get colorScheme =>
      colorSchemeFor(AppThemeMode.brightness.value);

  /// Full ThemeData for one explicit [brightness] — every color below comes
  /// from CleanzaColors (night) or CleanzaLightColors (day), never a bare
  /// literal, so the two modes can never drift out of sync structurally.
  static ThemeData themeDataFor(Brightness brightness) {
    final isLight = brightness == Brightness.light;
    final scheme = colorSchemeFor(brightness);

    final bg = isLight ? CleanzaLightColors.background : CleanzaColors.background;
    final surface = isLight ? CleanzaLightColors.surface : CleanzaColors.surface;
    final accent = isLight
        ? CleanzaLightColors.accentOrange
        : CleanzaColors.accentOrange;
    final textPrimary = isLight
        ? CleanzaLightColors.textPrimary
        : CleanzaColors.textPrimary;
    final textSecondary = isLight
        ? CleanzaLightColors.textSecondary
        : CleanzaColors.textSecondary;
    final backgroundSecondary = isLight
        ? CleanzaLightColors.backgroundSecondary
        : CleanzaColors.backgroundSecondary;
    final surfaceElevated = isLight
        ? CleanzaLightColors.surfaceElevated
        : CleanzaColors.surfaceElevated;
    final border = isLight ? CleanzaLightColors.border : CleanzaColors.border;
    final divider = isLight ? CleanzaLightColors.divider : CleanzaColors.divider;
    final error = isLight ? CleanzaLightColors.error : CleanzaColors.error;
    // Unselected nav/label chrome: dark mode uses translucent white (reads
    // on olive); light mode needs translucent ink instead (reads on cream).
    final unselectedChrome = isLight
        ? textPrimary.withValues(alpha: 0.55)
        : const Color(0x99FFFFFF);

    final baseTextTheme = GoogleFonts.latoTextTheme()
        .apply(bodyColor: textPrimary, displayColor: textPrimary)
        .copyWith(
          displayLarge: _lato(
            size: 32,
            weight: FontWeight.bold,
            letterSpacing: 1.1,
            color: textPrimary,
          ),
          displayMedium: _lato(
            size: 24,
            weight: FontWeight.w600,
            color: textPrimary,
          ),
          titleLarge: _lato(size: 20, weight: FontWeight.w700, color: textPrimary),
          titleMedium: _lato(weight: FontWeight.w700, color: textPrimary),
          bodyLarge: _lato(color: textPrimary, height: 1.5),
          bodyMedium: _lato(color: textSecondary, height: 1.45),
          bodySmall: _lato(size: 12, color: textSecondary),
          labelLarge: _lato(color: textPrimary, weight: FontWeight.w700),
          labelMedium: _lato(
            size: 12,
            color: textSecondary,
            weight: FontWeight.w600,
          ),
        );

    final rounded12 = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(fieldRadius),
    );
    final rounded16 = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(cardRadius),
    );

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      colorScheme: scheme,
      scaffoldBackgroundColor: bg,
      canvasColor: bg,
      progressIndicatorTheme: ProgressIndicatorThemeData(
        color: accent,
        circularTrackColor: surfaceElevated,
      ),
      textTheme: baseTextTheme,
      primaryTextTheme: baseTextTheme,
      iconTheme: IconThemeData(color: textPrimary),
      primaryIconTheme: IconThemeData(color: accent),
      dividerTheme: DividerThemeData(color: divider, thickness: 1, space: 1),
      appBarTheme: AppBarTheme(
        backgroundColor: bg,
        foregroundColor: textPrimary,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: true,
        iconTheme: IconThemeData(color: textPrimary),
        actionsIconTheme: IconThemeData(color: textPrimary),
        titleTextStyle: _lato(color: textPrimary, size: 18, weight: FontWeight.w700),
      ),
      cardTheme: CardThemeData(
        color: surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: rounded16.copyWith(side: BorderSide(color: border)),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: surface,
        surfaceTintColor: Colors.transparent,
        elevation: 8,
        shape: rounded16,
        titleTextStyle: _lato(color: textPrimary, size: 18, weight: FontWeight.w700),
        contentTextStyle: _lato(color: textSecondary, size: 14, height: 1.45),
      ),
      bottomNavigationBarTheme: BottomNavigationBarThemeData(
        backgroundColor: surface,
        selectedItemColor: accent,
        unselectedItemColor: unselectedChrome,
        type: BottomNavigationBarType.fixed,
        elevation: 0,
        selectedLabelStyle: const TextStyle(
          fontWeight: FontWeight.w700,
          fontSize: 11,
        ),
        unselectedLabelStyle: const TextStyle(fontSize: 11),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: surface,
        indicatorColor: accent.withValues(alpha: 0.22),
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return TextStyle(
            color: selected ? accent : textSecondary,
            fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
            fontSize: 12,
          );
        }),
        iconTheme: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return IconThemeData(color: selected ? accent : textSecondary);
        }),
      ),
      drawerTheme: DrawerThemeData(
        backgroundColor: surface,
        surfaceTintColor: Colors.transparent,
      ),
      tabBarTheme: TabBarThemeData(
        labelColor: accent,
        unselectedLabelColor: textSecondary,
        indicatorColor: accent,
        dividerColor: divider,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: backgroundSecondary.withValues(alpha: isLight ? 0.9 : 0.65),
        labelStyle: TextStyle(color: textSecondary),
        hintStyle: TextStyle(color: textPrimary.withValues(alpha: 0.55)),
        helperStyle: TextStyle(color: textSecondary),
        errorStyle: TextStyle(color: error),
        prefixIconColor: textSecondary,
        suffixIconColor: textSecondary,
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(fieldRadius),
          borderSide: BorderSide(color: border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(fieldRadius),
          borderSide: BorderSide(color: accent, width: 1.6),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(fieldRadius),
          borderSide: BorderSide(color: error),
        ),
        focusedErrorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(fieldRadius),
          borderSide: BorderSide(color: error, width: 1.6),
        ),
        disabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(fieldRadius),
          borderSide: BorderSide(color: border.withValues(alpha: 0.4)),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: accent,
          foregroundColor: bg,
          disabledBackgroundColor: surfaceElevated,
          disabledForegroundColor: textSecondary,
          elevation: 0,
          padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 14),
          shape: rounded12,
          textStyle: GoogleFonts.lato(fontWeight: FontWeight.w700, fontSize: 16),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: accent,
          foregroundColor: bg,
          disabledBackgroundColor: surfaceElevated,
          disabledForegroundColor: textSecondary,
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 14),
          shape: rounded12,
          textStyle: GoogleFonts.lato(fontWeight: FontWeight.w700, fontSize: 15),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: accent,
          side: BorderSide(color: accent, width: 1.3),
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12),
          shape: rounded12,
          textStyle: GoogleFonts.lato(fontWeight: FontWeight.w600),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: accent,
          textStyle: GoogleFonts.lato(fontWeight: FontWeight.w600),
        ),
      ),
      floatingActionButtonTheme: FloatingActionButtonThemeData(
        backgroundColor: accent,
        foregroundColor: bg,
        elevation: 2,
      ),
      chipTheme: ChipThemeData(
        backgroundColor: surfaceElevated,
        selectedColor: accent.withValues(alpha: 0.25),
        disabledColor: backgroundSecondary,
        labelStyle: TextStyle(color: textPrimary),
        secondaryLabelStyle: TextStyle(color: textPrimary),
        side: BorderSide(color: border),
        shape: rounded12,
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: surfaceElevated,
        contentTextStyle: TextStyle(color: textPrimary),
        actionTextColor: accent,
        behavior: SnackBarBehavior.floating,
        shape: rounded12,
      ),
      popupMenuTheme: PopupMenuThemeData(
        color: surface,
        surfaceTintColor: Colors.transparent,
        textStyle: TextStyle(color: textPrimary),
        shape: rounded12,
      ),
      tooltipTheme: TooltipThemeData(
        decoration: BoxDecoration(
          color: surfaceElevated,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: border),
        ),
        textStyle: TextStyle(color: textPrimary, fontSize: 12),
      ),
      checkboxTheme: CheckboxThemeData(
        fillColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return accent;
          return Colors.transparent;
        }),
        checkColor: WidgetStatePropertyAll(bg),
        side: BorderSide(color: border, width: 1.4),
      ),
      radioTheme: RadioThemeData(
        fillColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return accent;
          return textSecondary;
        }),
      ),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return accent;
          return textSecondary;
        }),
        trackColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return accent.withValues(alpha: 0.35);
          }
          return surfaceElevated;
        }),
      ),
      listTileTheme: ListTileThemeData(
        iconColor: textPrimary,
        textColor: textPrimary,
        tileColor: Colors.transparent,
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: surface,
        surfaceTintColor: Colors.transparent,
        modalBackgroundColor: surface,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
        ),
      ),
    );
  }

  /// Primary app theme (name kept for MaterialApp compatibility) — always
  /// reflects the CURRENT mode. main.dart keys its MaterialApp off
  /// [AppThemeMode.brightness] so this is re-evaluated on every real switch.
  static ThemeData get lightTheme => themeDataFor(AppThemeMode.brightness.value);
}
