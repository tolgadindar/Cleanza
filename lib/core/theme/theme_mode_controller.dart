import 'dart:async';

import 'package:flutter/material.dart';

import 'app_theme.dart';
import 'theme_mode_preferences.dart';
import 'theme_preference.dart';

/// Resolves the customer's day/night/auto preference into an actual
/// [Brightness] and keeps [AppThemeMode.brightness] in sync so every
/// AppTheme/CleanzaDesignTokens color getter returns the right palette.
///
/// "Auto" is a fixed daylight-hours rule (07:00–19:00 local time = day,
/// otherwise night) — not the OS dark-mode setting. This was an explicit
/// owner choice (2026-09-01): "gündüz/gece" names real day/night hours, not
/// a system light/dark toggle.
class ThemeModeController extends ChangeNotifier {
  ThemeModeController._();
  static final ThemeModeController instance = ThemeModeController._();

  static const int dayStartHour = 7;
  static const int dayEndHour = 19; // exclusive — 19:00 already counts as night

  CleanzaThemePreference _preference = CleanzaThemePreference.auto;
  Timer? _autoCheckTimer;
  bool _initialized = false;

  CleanzaThemePreference get preference => _preference;

  static bool isDayHour(DateTime now) =>
      now.hour >= dayStartHour && now.hour < dayEndHour;

  Brightness _resolveBrightness() {
    switch (_preference) {
      case CleanzaThemePreference.day:
        return Brightness.light;
      case CleanzaThemePreference.night:
        return Brightness.dark;
      case CleanzaThemePreference.auto:
        return isDayHour(DateTime.now()) ? Brightness.light : Brightness.dark;
    }
  }

  /// Call once at app startup, before runApp (mirrors
  /// LoginPreferences.hasCompletedOnboarding in main.dart).
  Future<void> initialize() async {
    if (_initialized) return;
    _initialized = true;
    _preference = await ThemeModePreferences.loadPreference();
    _apply();
    // Auto mode needs to flip at the 07:00/19:00 boundary without the app
    // restarting — a lightweight per-minute check is cheap and simple.
    _autoCheckTimer?.cancel();
    _autoCheckTimer = Timer.periodic(const Duration(minutes: 1), (_) {
      if (_preference == CleanzaThemePreference.auto) _apply();
    });
  }

  Future<void> setPreference(CleanzaThemePreference value) async {
    if (_preference == value) return;
    _preference = value;
    await ThemeModePreferences.savePreference(value);
    _apply();
  }

  void _apply() {
    final resolved = _resolveBrightness();
    final changed = AppThemeMode.brightness.value != resolved;
    if (changed) {
      AppThemeMode.brightness.value = resolved;
    }
    // Always notify — even a same-brightness preference change (e.g.
    // day -> auto during daytime) should re-render the settings screen's
    // selected option.
    notifyListeners();
  }

  @override
  void dispose() {
    _autoCheckTimer?.cancel();
    super.dispose();
  }
}
