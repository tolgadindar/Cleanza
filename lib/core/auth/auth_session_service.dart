import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../errors/safe_user_error.dart';
import '../firebase/auth_session_cleanup.dart';
import '../routing/auth_route_guard.dart';
import '../../services/push_notification_service.dart';
import '../../utils/feedback_utils.dart';
import 'app_mode.dart';
import 'google_sign_in_lifecycle.dart';

/// Single logout / session reset entry point for the whole app.
class AuthSessionService {
  AuthSessionService._();

  static bool _isSigningOut = false;

  static bool get isSigningOut => _isSigningOut;

  static BuildContext? _resolveContext(BuildContext? context) {
    if (context != null && context.mounted) return context;
    return PushNotificationService.instance.navigatorKey.currentContext;
  }

  /// Clears auth session and navigates to the public login entry.
  static Future<void> signOut({
    required WidgetRef ref,
    BuildContext? context,
    bool switchAccount = false,
  }) async {
    if (_isSigningOut) return;
    _isSigningOut = true;

    try {
      print('[AuthSession] signOut start switchAccount=$switchAccount');
      AuthSessionCleanup.beforeSignOut(ref);
      ref.read(selectedAppModeProvider.notifier).state = null;

      if (switchAccount) {
        try {
          await GoogleSignInLifecycle.instance.disconnect();
        } catch (e) {
          print('[AuthSession] Google disconnect (ignored): $e');
        }
      }
      await PushNotificationService.instance.detachFromUser();
      await GoogleSignInLifecycle.instance.signOut();
      await FirebaseAuth.instance.signOut();

      // All ref-backed providers were invalidated before the awaited sign-out.
      // The initiating widget may be disposed by the auth-state transition, so
      // using its WidgetRef again here is unsafe and can leave the public login
      // flow reporting a false failure after Firebase Auth already succeeded.
      print('[AuthSession] signOut complete uid=null');

      final navContext = _resolveContext(context);
      if (navContext != null) {
        Navigator.of(navContext, rootNavigator: true).pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => const LoginEntryScreen()),
          (_) => false,
        );
      }
    } catch (e) {
      print('[AuthSession] signOut failed: $e');
      rethrow;
    } finally {
      _isSigningOut = false;
    }
  }

  static Future<void> confirmSignOut({
    required BuildContext context,
    required WidgetRef ref,
    bool switchAccount = false,
    String title = 'Çıkış Yap',
    String message = 'Hesabından çıkış yapmak istediğine emin misin?',
    String confirmLabel = 'Çıkış Yap',
  }) async {
    final rootContext = _resolveContext(context);
    if (rootContext == null) return;

    final confirmed = await showDialog<bool>(
      context: rootContext,
      barrierDismissible: true,
      builder: (ctx) => AlertDialog(
        backgroundColor: const Color(0xFF2F3E2E),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        title: Text(
          title,
          style: const TextStyle(
            color: Colors.white,
            fontWeight: FontWeight.bold,
          ),
        ),
        content: Text(message, style: const TextStyle(color: Colors.white70)),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(
              confirmLabel,
              style: const TextStyle(color: Colors.redAccent),
            ),
          ),
        ],
      ),
    );

    if (confirmed != true) return;

    final loadingContext = _resolveContext(context);
    if (loadingContext == null) return;

    showDialog<void>(
      context: loadingContext,
      barrierDismissible: false,
      useRootNavigator: true,
      builder: (_) => const Center(child: CircularProgressIndicator()),
    );

    try {
      await signOut(
        context: loadingContext,
        ref: ref,
        switchAccount: switchAccount,
      );
    } catch (e) {
      final errContext = _resolveContext(context);
      if (errContext != null && errContext.mounted) {
        final nav = Navigator.of(errContext, rootNavigator: true);
        if (nav.canPop()) nav.pop();
        showThemedSnackBar(
          errContext,
          SafeUserError.messageFor(e, fallback: SafeUserError.generalActionFailure),
          type: FeedbackType.error,
        );
      }
    }
  }

  static Future<void> confirmSwitchAccount({
    required BuildContext context,
    required WidgetRef ref,
  }) {
    return confirmSignOut(
      context: context,
      ref: ref,
      switchAccount: true,
      title: 'Hesap Değiştir',
      message:
          'Başka bir Google hesabı ile giriş yapmak için oturumun kapatılacak.',
      confirmLabel: 'Hesap Değiştir',
    );
  }
}
