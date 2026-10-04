import 'package:shared_preferences/shared_preferences.dart';

import 'theme_preference.dart';

/// Persists the customer's day/night/auto theme choice on this device only —
/// mirrors LoginPreferences' pattern (core/auth/login_preferences.dart).
class ThemeModePreferences {
  ThemeModePreferences._();

  static const _key = 'cleanza_theme_preference';
  static SharedPreferences? _prefs;

  static Future<void> _ensureInitialized() async {
    _prefs ??= await SharedPreferences.getInstance();
  }

  static Future<CleanzaThemePreference> loadPreference() async {
    await _ensureInitialized();
    final raw = _prefs!.getString(_key);
    return CleanzaThemePreference.values.firstWhere(
      (v) => v.name == raw,
      orElse: () => CleanzaThemePreference.auto,
    );
  }

  static Future<void> savePreference(CleanzaThemePreference value) async {
    await _ensureInitialized();
    await _prefs!.setString(_key, value.name);
  }
}
