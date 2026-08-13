import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/user_model.dart';
import '../../screens/auth/create_password_screen.dart';
import '../../widgets/phone_verification_gate.dart';

/// One-time post-Google-sign-in hardening: offers a password (account
/// recovery / email+şifre fallback) then phone OTP verification, for
/// accounts that authenticated via Google and don't have those yet.
/// No-op for accounts that never used Google (they already have a
/// password by definition). Both steps are skippable — declining now
/// simply means the same gates catch the user again next Google login
/// (password, checked live via [User.providerData]) or at the next
/// transaction point that already requires phone verification.
Future<void> ensurePostGoogleSignInSecurity({
  required BuildContext context,
  required WidgetRef ref,
  required UserModel userModel,
}) async {
  final authUser = FirebaseAuth.instance.currentUser;
  if (authUser == null) return;
  final providerIds = authUser.providerData.map((p) => p.providerId).toSet();
  if (!providerIds.contains('google.com')) return;

  if (!providerIds.contains('password')) {
    if (!context.mounted) return;
    await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => CreatePasswordScreen(email: userModel.email),
      ),
    );
  }

  if (!context.mounted) return;
  await requireVerifiedPhoneBefore(
    context: context,
    ref: ref,
    user: userModel,
    debugPrefix: 'POST_GOOGLE_SIGNIN_OTP',
    explanation:
        'Google ile giriş yaptınız. Hesabınızın güvenliği için telefon numaranızı doğrulayın.',
  );
}
