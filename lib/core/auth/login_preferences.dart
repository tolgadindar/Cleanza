import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Stores login UX preferences only — never passwords or auth tokens.
class LoginPreferences {
  LoginPreferences._();

  static const _rememberMeKey = 'cleanza_remember_me';
  static const _lastEmailKey = 'cleanza_last_login_email';
  static const _loginTypeKey = 'cleanza_last_login_type';
  static const _activeWorkspaceKey = 'cleanza_active_workspace';

  /// Login entry / workspace: customer | provider | corporate

  static SharedPreferences? _prefs;

  static Future<void> ensureInitialized() async {
    _prefs ??= await SharedPreferences.getInstance();
  }

  static Future<bool> isRememberMeEnabled({String? emailHint}) async {
    await ensureInitialized();
    final saved = _prefs!.getBool(_rememberMeKey);
    if (saved != null) return saved;
    // Varsayılan: oturum hatırla (Firebase LOCAL persistence).
    return true;
  }

  static Future<void> setRememberMe(bool value) async {
    await ensureInitialized();
    await _prefs!.setBool(_rememberMeKey, value);
  }

  static Future<String?> lastSuccessfulEmail() async {
    await ensureInitialized();
    return _prefs!.getString(_lastEmailKey);
  }

  static Future<void> saveLastSuccessfulEmail(String email) async {
    await ensureInitialized();
    final normalized = email.trim().toLowerCase();
    if (normalized.isEmpty) return;
    await _prefs!.setString(_lastEmailKey, normalized);
  }

  static Future<String?> lastLoginType() async {
    await ensureInitialized();
    return _prefs!.getString(_loginTypeKey);
  }

  static Future<void> saveLoginType(String userType) async {
    await ensureInitialized();
    final normalized = userType.trim().toLowerCase();
    if (normalized.isEmpty) return;
    await _prefs!.setString(_loginTypeKey, normalized);
  }

  static Future<String?> activeWorkspace() async {
    await ensureInitialized();
    return _prefs!.getString(_activeWorkspaceKey);
  }

  /// Local UX preference only — never mutates server-side authorizations.
  static Future<void> saveActiveWorkspace(String workspace) async {
    await ensureInitialized();
    final normalized = workspace.trim().toLowerCase();
    if (normalized.isEmpty) return;
    await _prefs!.setString(_activeWorkspaceKey, normalized);
  }

  static Future<void> clearActiveWorkspace() async {
    await ensureInitialized();
    await _prefs!.remove(_activeWorkspaceKey);
  }

  /// Test-only: drop cached SharedPreferences so mocks rebind.
  @visibleForTesting
  static void resetForTest() {
    _prefs = null;
  }
}
