import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// İsteğe bağlı çerez/analitik tercihleri — zorunlu çerezler her zaman açık.
class CookiePreferencesService {
  CookiePreferencesService._();

  /// Her başarılı [save] sonrası artar; banner ve AnalyticsService buradan
  /// tercih değişikliğini duyar (tek bildirim yolu).
  static final ValueNotifier<int> revision = ValueNotifier<int>(0);

  static const _keyAnalytics = 'cleanza_cookie_analytics';
  static const _keyPreferences = 'cleanza_cookie_preferences';
  static const _keyDecided = 'cleanza_cookie_decided';

  static Future<CookiePreferences> load() async {
    final prefs = await SharedPreferences.getInstance();
    return CookiePreferences(
      analyticsEnabled: prefs.getBool(_keyAnalytics) ?? false,
      preferencesEnabled: prefs.getBool(_keyPreferences) ?? false,
      hasDecided: prefs.getBool(_keyDecided) ?? false,
    );
  }

  static Future<void> save(CookiePreferences value) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_keyAnalytics, value.analyticsEnabled);
    await prefs.setBool(_keyPreferences, value.preferencesEnabled);
    await prefs.setBool(_keyDecided, true);
    revision.value++;
  }

  /// Açık kabul: analitik + tercih çerezleri (banner "Kabul et").
  static Future<void> acceptAll() => save(
    const CookiePreferences(
      analyticsEnabled: true,
      preferencesEnabled: true,
      hasDecided: true,
    ),
  );

  static Future<void> acceptNecessaryOnly() => save(
    const CookiePreferences(
      analyticsEnabled: false,
      preferencesEnabled: false,
      hasDecided: true,
    ),
  );

  static Future<void> rejectOptional() => acceptNecessaryOnly();
}

class CookiePreferences {
  const CookiePreferences({
    required this.analyticsEnabled,
    required this.preferencesEnabled,
    required this.hasDecided,
  });

  final bool analyticsEnabled;
  final bool preferencesEnabled;
  final bool hasDecided;

  bool get allowsOptionalCookies => analyticsEnabled || preferencesEnabled;

  CookiePreferences copyWith({
    bool? analyticsEnabled,
    bool? preferencesEnabled,
    bool? hasDecided,
  }) {
    return CookiePreferences(
      analyticsEnabled: analyticsEnabled ?? this.analyticsEnabled,
      preferencesEnabled: preferencesEnabled ?? this.preferencesEnabled,
      hasDecided: hasDecided ?? this.hasDecided,
    );
  }
}
