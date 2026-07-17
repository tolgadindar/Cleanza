import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Exact tokens extracted from the Cleanza login landing screen
/// ([LoginEntryScreen] in auth_route_guard.dart).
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

class AppTheme {
  /// Backward-compatible aliases — map to login-screen tokens so existing
  /// `AppTheme.*` usages pick up the new visual identity automatically.
  static const Color primaryOlive = CleanzaColors.primary;
  static const Color backgroundOlive = CleanzaColors.background;
  static const Color textCream = CleanzaColors.textPrimary;
  static const Color accentMustard = CleanzaColors.accentOrange;
  static const Color secondaryGrey = Color(0xFF9AA39A);
  static const Color surfaceOlive = CleanzaColors.surface;
  static const Color navyBlue = CleanzaColors.primary;
  static const Color champagneGold = CleanzaColors.accentOrange;
  static const Color creamPaper = CleanzaColors.background;
  static const Color softGrey = secondaryGrey;
  static const Color darkText = CleanzaColors.textPrimary;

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

  static ColorScheme get colorScheme {
    return const ColorScheme(
      brightness: Brightness.dark,
      primary: CleanzaColors.accentOrange,
      onPrimary: CleanzaColors.background,
      primaryContainer: CleanzaColors.primaryContainer,
      onPrimaryContainer: CleanzaColors.textPrimary,
      secondary: CleanzaColors.accentOrange,
      onSecondary: CleanzaColors.background,
      secondaryContainer: Color(0x33F59E0B),
      onSecondaryContainer: CleanzaColors.textPrimary,
      tertiary: CleanzaColors.surfaceElevated,
      onTertiary: CleanzaColors.textPrimary,
      tertiaryContainer: CleanzaColors.surfaceSelected,
      onTertiaryContainer: CleanzaColors.textPrimary,
      error: CleanzaColors.error,
      onError: CleanzaColors.textPrimary,
      surface: CleanzaColors.surface,
      onSurface: CleanzaColors.textPrimary,
      surfaceContainerHighest: CleanzaColors.surfaceElevated,
      onSurfaceVariant: CleanzaColors.textSecondary,
      outline: CleanzaColors.border,
      outlineVariant: CleanzaColors.divider,
      shadow: Color(0x73000000),
      scrim: Color(0x99000000),
      inverseSurface: CleanzaColors.surfaceElevated,
      onInverseSurface: CleanzaColors.textPrimary,
      inversePrimary: CleanzaColors.accentOrange,
      surfaceTint: CleanzaColors.accentOrange,
    );
  }

  /// Primary app theme (name kept for MaterialApp compatibility).
  static ThemeData get lightTheme {
    final scheme = colorScheme;

    final baseTextTheme = GoogleFonts.latoTextTheme()
        .apply(
          bodyColor: CleanzaColors.textPrimary,
          displayColor: CleanzaColors.textPrimary,
        )
        .copyWith(
          displayLarge: _lato(
            size: 32,
            weight: FontWeight.bold,
            letterSpacing: 1.1,
            color: CleanzaColors.textPrimary,
          ),
          displayMedium: _lato(
            size: 24,
            weight: FontWeight.w600,
            color: CleanzaColors.textPrimary,
          ),
          titleLarge: _lato(
            size: 20,
            weight: FontWeight.w700,
            color: CleanzaColors.textPrimary,
          ),
          titleMedium: _lato(
            weight: FontWeight.w700,
            color: CleanzaColors.textPrimary,
          ),
          bodyLarge: _lato(color: CleanzaColors.textPrimary, height: 1.5),
          bodyMedium: _lato(color: CleanzaColors.textSecondary, height: 1.45),
          bodySmall: _lato(size: 12, color: CleanzaColors.textSecondary),
          labelLarge: _lato(
            color: CleanzaColors.textPrimary,
            weight: FontWeight.w700,
          ),
          labelMedium: _lato(
            size: 12,
            color: CleanzaColors.textSecondary,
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
      brightness: Brightness.dark,
      colorScheme: scheme,
      scaffoldBackgroundColor: CleanzaColors.background,
      canvasColor: CleanzaColors.background,
      progressIndicatorTheme: const ProgressIndicatorThemeData(
        color: CleanzaColors.accentOrange,
        circularTrackColor: CleanzaColors.surfaceElevated,
      ),
      textTheme: baseTextTheme,
      primaryTextTheme: baseTextTheme,
      iconTheme: const IconThemeData(color: CleanzaColors.textPrimary),
      primaryIconTheme: const IconThemeData(color: CleanzaColors.accentOrange),
      dividerTheme: const DividerThemeData(
        color: CleanzaColors.divider,
        thickness: 1,
        space: 1,
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: CleanzaColors.background,
        foregroundColor: CleanzaColors.textPrimary,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: true,
        iconTheme: const IconThemeData(color: CleanzaColors.textPrimary),
        actionsIconTheme: const IconThemeData(color: CleanzaColors.textPrimary),
        titleTextStyle: _lato(
          color: CleanzaColors.textPrimary,
          size: 18,
          weight: FontWeight.w700,
        ),
      ),
      cardTheme: CardThemeData(
        color: CleanzaColors.surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: rounded16.copyWith(
          side: const BorderSide(color: CleanzaColors.border),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: CleanzaColors.surface,
        surfaceTintColor: Colors.transparent,
        elevation: 8,
        shape: rounded16,
        titleTextStyle: _lato(
          color: CleanzaColors.textPrimary,
          size: 18,
          weight: FontWeight.w700,
        ),
        contentTextStyle: _lato(
          color: CleanzaColors.textSecondary,
          size: 14,
          height: 1.45,
        ),
      ),
      bottomNavigationBarTheme: const BottomNavigationBarThemeData(
        backgroundColor: CleanzaColors.surface,
        selectedItemColor: CleanzaColors.accentOrange,
        unselectedItemColor: Color(0x99FFFFFF),
        type: BottomNavigationBarType.fixed,
        elevation: 0,
        selectedLabelStyle: TextStyle(
          fontWeight: FontWeight.w700,
          fontSize: 11,
        ),
        unselectedLabelStyle: TextStyle(fontSize: 11),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: CleanzaColors.surface,
        indicatorColor: CleanzaColors.accentOrange.withValues(alpha: 0.22),
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return TextStyle(
            color: selected
                ? CleanzaColors.accentOrange
                : CleanzaColors.textSecondary,
            fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
            fontSize: 12,
          );
        }),
        iconTheme: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return IconThemeData(
            color: selected
                ? CleanzaColors.accentOrange
                : CleanzaColors.textSecondary,
          );
        }),
      ),
      drawerTheme: const DrawerThemeData(
        backgroundColor: CleanzaColors.surface,
        surfaceTintColor: Colors.transparent,
      ),
      tabBarTheme: const TabBarThemeData(
        labelColor: CleanzaColors.accentOrange,
        unselectedLabelColor: CleanzaColors.textSecondary,
        indicatorColor: CleanzaColors.accentOrange,
        dividerColor: CleanzaColors.divider,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: CleanzaColors.backgroundSecondary.withValues(alpha: 0.65),
        labelStyle: const TextStyle(color: CleanzaColors.textSecondary),
        hintStyle: TextStyle(
          color: CleanzaColors.textPrimary.withValues(alpha: 0.55),
        ),
        helperStyle: const TextStyle(color: CleanzaColors.textSecondary),
        errorStyle: const TextStyle(color: CleanzaColors.error),
        prefixIconColor: CleanzaColors.textSecondary,
        suffixIconColor: CleanzaColors.textSecondary,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 16,
          vertical: 14,
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(fieldRadius),
          borderSide: const BorderSide(color: CleanzaColors.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(fieldRadius),
          borderSide: const BorderSide(
            color: CleanzaColors.accentOrange,
            width: 1.6,
          ),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(fieldRadius),
          borderSide: const BorderSide(color: CleanzaColors.error),
        ),
        focusedErrorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(fieldRadius),
          borderSide: const BorderSide(color: CleanzaColors.error, width: 1.6),
        ),
        disabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(fieldRadius),
          borderSide: BorderSide(
            color: CleanzaColors.border.withValues(alpha: 0.4),
          ),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: CleanzaColors.accentOrange,
          foregroundColor: CleanzaColors.background,
          disabledBackgroundColor: CleanzaColors.surfaceElevated,
          disabledForegroundColor: CleanzaColors.textSecondary,
          elevation: 0,
          padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 14),
          shape: rounded12,
          textStyle: GoogleFonts.lato(
            fontWeight: FontWeight.w700,
            fontSize: 16,
          ),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: CleanzaColors.accentOrange,
          foregroundColor: CleanzaColors.background,
          disabledBackgroundColor: CleanzaColors.surfaceElevated,
          disabledForegroundColor: CleanzaColors.textSecondary,
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 14),
          shape: rounded12,
          textStyle: GoogleFonts.lato(
            fontWeight: FontWeight.w700,
            fontSize: 15,
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: CleanzaColors.accentOrange,
          side: const BorderSide(color: CleanzaColors.accentOrange, width: 1.3),
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12),
          shape: rounded12,
          textStyle: GoogleFonts.lato(fontWeight: FontWeight.w600),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: CleanzaColors.accentOrange,
          textStyle: GoogleFonts.lato(fontWeight: FontWeight.w600),
        ),
      ),
      floatingActionButtonTheme: const FloatingActionButtonThemeData(
        backgroundColor: CleanzaColors.accentOrange,
        foregroundColor: CleanzaColors.background,
        elevation: 2,
      ),
      chipTheme: ChipThemeData(
        backgroundColor: CleanzaColors.surfaceElevated,
        selectedColor: CleanzaColors.accentOrange.withValues(alpha: 0.25),
        disabledColor: CleanzaColors.backgroundSecondary,
        labelStyle: const TextStyle(color: CleanzaColors.textPrimary),
        secondaryLabelStyle: const TextStyle(color: CleanzaColors.textPrimary),
        side: const BorderSide(color: CleanzaColors.border),
        shape: rounded12,
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: CleanzaColors.surfaceElevated,
        contentTextStyle: const TextStyle(color: CleanzaColors.textPrimary),
        actionTextColor: CleanzaColors.accentOrange,
        behavior: SnackBarBehavior.floating,
        shape: rounded12,
      ),
      popupMenuTheme: PopupMenuThemeData(
        color: CleanzaColors.surface,
        surfaceTintColor: Colors.transparent,
        textStyle: const TextStyle(color: CleanzaColors.textPrimary),
        shape: rounded12,
      ),
      tooltipTheme: TooltipThemeData(
        decoration: BoxDecoration(
          color: CleanzaColors.surfaceElevated,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: CleanzaColors.border),
        ),
        textStyle: const TextStyle(
          color: CleanzaColors.textPrimary,
          fontSize: 12,
        ),
      ),
      checkboxTheme: CheckboxThemeData(
        fillColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return CleanzaColors.accentOrange;
          }
          return Colors.transparent;
        }),
        checkColor: const WidgetStatePropertyAll(CleanzaColors.background),
        side: const BorderSide(color: CleanzaColors.border, width: 1.4),
      ),
      radioTheme: RadioThemeData(
        fillColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return CleanzaColors.accentOrange;
          }
          return CleanzaColors.textSecondary;
        }),
      ),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return CleanzaColors.accentOrange;
          }
          return CleanzaColors.textSecondary;
        }),
        trackColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return CleanzaColors.accentOrange.withValues(alpha: 0.35);
          }
          return CleanzaColors.surfaceElevated;
        }),
      ),
      listTileTheme: const ListTileThemeData(
        iconColor: CleanzaColors.textPrimary,
        textColor: CleanzaColors.textPrimary,
        tileColor: Colors.transparent,
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: CleanzaColors.surface,
        surfaceTintColor: Colors.transparent,
        modalBackgroundColor: CleanzaColors.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
        ),
      ),
    );
  }
}
