import 'package:shared_preferences/shared_preferences.dart';

/// Persists dismissal of the web-only "get the Android app" top banner
/// (see [AdaptiveWorkspaceShell]) — once a visitor closes it, it stays
/// closed on that browser.
class AndroidAppPromoBannerState {
  AndroidAppPromoBannerState._();

  static const _key = 'android_app_promo_banner_dismissed';

  static Future<bool> shouldShow() async {
    final prefs = await SharedPreferences.getInstance();
    return !(prefs.getBool(_key) ?? false);
  }

  static Future<void> dismiss() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_key, true);
  }
}
