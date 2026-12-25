import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/user_model.dart';
import '../../screens/auth/create_password_screen.dart';
import '../../widgets/phone_verification_gate.dart';

/// One-time post-Google-sign-in hardening: phone OTP verification, then a
/// password (account recovery / email+şifre fallback), for accounts that
/// authenticated via Google and don't have those yet. No-op for accounts that
/// never used Google (they already have a password by definition). Both steps
/// are skippable — declining now simply means the same gates catch the user
/// again next Google login (password, checked live via [User.providerData]) or
/// at the next transaction point that already requires phone verification.
///
/// Phone comes first: if it already has an account, the session moves there and
/// nothing more is set up on the new one. Returns false in that case, and the
/// caller must stop its own navigation.
Future<bool> ensurePostGoogleSignInSecurity({
  required BuildContext context,
  required WidgetRef ref,
  required UserModel userModel,
}) async {
  final authUser = FirebaseAuth.instance.currentUser;
  if (authUser == null) return true;
  final providerIds = authUser.providerData.map((p) => p.providerId).toSet();
  if (!providerIds.contains('google.com')) return true;

  if (!context.mounted) return true;
  await requireVerifiedPhoneBefore(
    context: context,
    ref: ref,
    user: userModel,
    debugPrefix: 'POST_GOOGLE_SIGNIN_OTP',
    explanation:
        'Google ile giriş yaptınız. Hesabınızın güvenliği için telefon numaranızı doğrulayın.',
    allowAccountSwitch: true,
  );
  if (FirebaseAuth.instance.currentUser?.uid != userModel.uid) return false;

  if (!providerIds.contains('password')) {
    if (!context.mounted) return true;
    await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => CreatePasswordScreen(email: userModel.email),
      ),
    );
  }
  return true;
}
