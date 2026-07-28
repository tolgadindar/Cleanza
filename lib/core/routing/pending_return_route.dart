import 'package:shared_preferences/shared_preferences.dart';

/// Persists a protected deep link while the user signs in.
class PendingReturnRoute {
  PendingReturnRoute._();

  static const _key = 'cleanza_pending_return_route';

  static Future<void> save(String route) async {
    final normalized = route.trim();
    if (normalized.isEmpty || normalized == '/login') return;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_key, normalized);
  }

  static Future<String?> peek() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_key);
  }

  static Future<String?> consume() async {
    final prefs = await SharedPreferences.getInstance();
    final route = prefs.getString(_key);
    if (route != null) {
      await prefs.remove(_key);
    }
    return route;
  }

  static Future<void> clear() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_key);
  }
}
