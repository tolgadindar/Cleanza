import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

class AppTheme {
  // --- DARK OLIVE PALETTE (Yeni kurumsal kimlik) ---
  static const Color primaryOlive = Color(0xFF2F3520); // Dark green
  static const Color backgroundOlive = Color(0xFF4C523A); // Olive background
  static const Color textCream = Color(0xFFF3F1E6); // Off-white / cream
  static const Color accentMustard = Color(0xFFA17A2F); // Mustard gold
  static const Color secondaryGrey = Color(0xFF6B727C); // Grey/blue-grey
  static const Color surfaceOlive = Color(0xFF3B4130); // Slightly darker for cards
  // Legacy aliases (eski isimler) için geriye uyumluluk
  static const Color navyBlue = primaryOlive;
  static const Color champagneGold = accentMustard;
  static const Color creamPaper = backgroundOlive;
  static const Color softGrey = secondaryGrey;
  static const Color darkText = textCream;
  static const List<String> fontFallback = ['Inter', 'Roboto', 'sans-serif'];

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

  static ThemeData get lightTheme {
    final baseScheme = ColorScheme.fromSeed(
      seedColor: primaryOlive,
      brightness: Brightness.dark,
      primary: primaryOlive,
      background: backgroundOlive,
      surface: surfaceOlive,
    );

    final colorScheme = baseScheme.copyWith(
      primary: primaryOlive,
      onPrimary: textCream,
      secondary: accentMustard,
      onSecondary: textCream,
      tertiary: secondaryGrey,
      onTertiary: textCream,
      background: backgroundOlive,
      onBackground: textCream,
      surface: surfaceOlive,
      onSurface: textCream,
      surfaceTint: primaryOlive,
      surfaceVariant: primaryOlive.withOpacity(0.25),
      onSurfaceVariant: textCream.withOpacity(0.9),
      outline: secondaryGrey,
      outlineVariant: secondaryGrey.withOpacity(0.4),
      shadow: Colors.black.withOpacity(0.45),
      scrim: Colors.black.withOpacity(0.6),
      primaryContainer: primaryOlive.withOpacity(0.85),
      onPrimaryContainer: textCream,
      secondaryContainer: accentMustard.withOpacity(0.25),
      onSecondaryContainer: textCream,
      tertiaryContainer: secondaryGrey.withOpacity(0.3),
      onTertiaryContainer: textCream,
      error: Colors.red.shade300,
      onError: Colors.white,
      inverseSurface: primaryOlive,
      inversePrimary: accentMustard,
      onInverseSurface: textCream,
    );

    final baseTextTheme = GoogleFonts.latoTextTheme().apply(
      bodyColor: textCream,
      displayColor: textCream,
    ).copyWith(
      displayLarge: _lato(size: 32, weight: FontWeight.bold, letterSpacing: 1.1, color: textCream),
      displayMedium: _lato(size: 24, weight: FontWeight.w600, color: textCream),
      titleMedium: _lato(weight: FontWeight.w700, color: textCream),
      bodyLarge: _lato(color: textCream, height: 1.5),
      bodyMedium: _lato(color: textCream.withOpacity(0.92)),
      labelLarge: _lato(color: textCream, weight: FontWeight.w700),
    );

    return ThemeData(
      useMaterial3: true,
      colorScheme: colorScheme,
      scaffoldBackgroundColor: backgroundOlive,
      progressIndicatorTheme: const ProgressIndicatorThemeData(color: textCream),
      textTheme: baseTextTheme,
      appBarTheme: AppBarTheme(
        backgroundColor: backgroundOlive,
        foregroundColor: textCream,
        elevation: 0,
        centerTitle: true,
        iconTheme: const IconThemeData(color: textCream),
        titleTextStyle: _lato(color: textCream, size: 22, weight: FontWeight.w700),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: primaryOlive,
          foregroundColor: textCream,
          elevation: 0,
          padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 14),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          textStyle: GoogleFonts.lato(fontWeight: FontWeight.w700, fontSize: 16),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: textCream,
          side: const BorderSide(color: accentMustard, width: 1.3),
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          textStyle: GoogleFonts.lato(fontWeight: FontWeight.w600),
        ),
      ),
      cardTheme: CardThemeData(
        color: surfaceOlive,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: BorderSide(color: secondaryGrey.withOpacity(0.35)),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: surfaceOlive,
        contentTextStyle: const TextStyle(color: textCream),
        behavior: SnackBarBehavior.floating,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: surfaceOlive,
        labelStyle: TextStyle(color: textCream.withOpacity(0.8)),
        hintStyle: TextStyle(color: textCream.withOpacity(0.65)),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: secondaryGrey.withOpacity(0.4)),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: accentMustard, width: 1.4),
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: surfaceOlive,
        selectedColor: accentMustard.withOpacity(0.2),
        labelStyle: const TextStyle(color: textCream),
        secondaryLabelStyle: const TextStyle(color: textCream),
        side: BorderSide(color: secondaryGrey.withOpacity(0.4)),
      ),
    );
  }
}