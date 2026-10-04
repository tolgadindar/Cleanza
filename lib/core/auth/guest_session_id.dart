import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

/// A random id persisted on-device for a visitor who hasn't signed in —
/// lets a guest keep one continuous Cleanza Rehber conversation across app
/// restarts without creating a Firebase Auth session. Deliberately NOT tied
/// to Firebase Auth (e.g. via signInAnonymously()): AuthRouteGuard treats
/// any non-null authUid as a real account and reroutes `/` away from the
/// guest-capable HomeScreen into AuthenticatedRouteResolver, which expects a
/// users/{uid} profile doc that a guest doesn't have (see
/// cleanza_rehber_chat.ts, 2026-10-01).
class GuestSessionId {
  GuestSessionId._();

  static const _key = 'cleanza_guest_session_id';
  static String? _cached;

  static Future<String> get() async {
    if (_cached != null) return _cached!;
    final prefs = await SharedPreferences.getInstance();
    final existing = prefs.getString(_key);
    if (existing != null && existing.isNotEmpty) {
      _cached = existing;
      return existing;
    }
    final generated = const Uuid().v4();
    await prefs.setString(_key, generated);
    _cached = generated;
    return generated;
  }
}
