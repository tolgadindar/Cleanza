import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Stores login UX preferences only — never passwords or auth tokens.
class LoginPreferences {
  LoginPreferences._();

  static const _rememberMeKey = 'cleanza_remember_me';
  static const _lastEmailKey = 'cleanza_last_login_email';
  static const _loginTypeKey = 'cleanza_last_login_type';
  static const _activeWorkspaceKey = 'cleanza_active_workspace';
  static const _onboardingCompletedKey = 'cleanza_onboarding_completed';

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

  static bool _onboardingCompletedCache = false;

  /// Bu cihazda kullanıcının karşılama (onboarding) ekranını daha önce
  /// tamamlayıp tamamlamadığı — main.dart'ta uygulama açılırken bir kez
  /// okunup senkron erişim için önbelleğe alınır (bkz. [onboardingCompletedSync]).
  static Future<bool> hasCompletedOnboarding() async {
    await ensureInitialized();
    _onboardingCompletedCache = _prefs!.getBool(_onboardingCompletedKey) ?? false;
    return _onboardingCompletedCache;
  }

  static Future<void> setOnboardingCompleted() async {
    await ensureInitialized();
    _onboardingCompletedCache = true;
    await _prefs!.setBool(_onboardingCompletedKey, true);
  }

  /// Senkron okuma — yalnızca [hasCompletedOnboarding] uygulama açılışında
  /// bir kez çağrıldıktan sonra güvenilirdir (main.dart'ta yapılır).
  static bool get onboardingCompletedSync => _onboardingCompletedCache;

  /// Test-only: drop cached SharedPreferences so mocks rebind.
  @visibleForTesting
  static void resetForTest() {
    _prefs = null;
    _onboardingCompletedCache = false;
  }
}
