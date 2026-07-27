import 'package:shared_preferences/shared_preferences.dart';

/// Persists first-use “Cleanza Rehber” label dismissal per role.
class CleanzaAssistantHintState {
  CleanzaAssistantHintState._();

  static const _prefix = 'cleanza_rehber_hint_dismissed_';

  static Future<bool> shouldShowHint(String roleKey) async {
    final prefs = await SharedPreferences.getInstance();
    return !(prefs.getBool('$_prefix$roleKey') ?? false);
  }

  static Future<void> dismissHint(String roleKey) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('$_prefix$roleKey', true);
  }
}
