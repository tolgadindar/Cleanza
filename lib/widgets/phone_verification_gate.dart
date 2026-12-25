import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/auth/provider_phone_verification_resolver.dart';
import '../core/firebase/auth_session_cleanup.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/user_model.dart';
import 'auth/phone_verification_sheet.dart';

/// Returns true when the account has a verified phone; otherwise opens verification UI once.
Future<bool> requireVerifiedPhoneBefore({
  required BuildContext context,
  required WidgetRef ref,
  UserModel? user,
  String? debugPrefix,
  String? candidatePhone,
  String? explanation,
  bool allowAccountSwitch = false,
}) async {
  final current = user ?? ref.read(currentUserModelProvider).valueOrNull;
  if (current == null) return false;

  if (current.bypassesPhoneVerificationGate) {
    if (debugPrefix != null) {
      debugPrint(
        '[$debugPrefix] phoneVerified=true reason=test_account_bypass',
      );
    }
    return true;
  }

  final resolver = ProviderPhoneVerificationResolver(
    ref.read(firestoreServiceProvider),
  );
  final authPhone = FirebaseAuth.instance.currentUser?.phoneNumber;
  final alreadyVerified = await resolver.isPhoneVerified(
    uid: current.uid,
    authPhone: authPhone,
    cachedUser: current,
    candidatePhone: candidatePhone ?? current.phoneNumber,
  );

  if (debugPrefix != null) {
    debugPrint('[$debugPrefix] phoneVerified=$alreadyVerified');
    debugPrint('[$debugPrefix] showingPhoneModal=${!alreadyVerified}');
  }

  if (alreadyVerified) return true;

  final verified = await PhoneVerificationSheet.show(
    context,
    title: 'Telefon Doğrulama',
    subtitle:
        explanation ?? 'Devam etmek için telefon numaranı doğrulamalısın.',
    allowAccountSwitch: allowAccountSwitch,
  );
  final activeUid = FirebaseAuth.instance.currentUser?.uid;
  if (verified && allowAccountSwitch && activeUid != current.uid) {
    // The phone already had an account and the session moved to it: whatever
    // was started for the new account stops here and routing starts over.
    if (context.mounted) {
      AuthSessionCleanup.beforeUidTransition(ref);
      Navigator.of(
        context,
        rootNavigator: true,
      ).pushNamedAndRemoveUntil('/', (_) => false);
    }
    return false;
  }
  if (verified) {
    ref.invalidate(currentUserModelProvider);
    if (debugPrefix != null) {
      debugPrint('[$debugPrefix] PHONE_OTP_VERIFY_SUCCESS uid=${current.uid}');
    }
  }
  return verified;
}
