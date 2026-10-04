import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/auth/provider_phone_verification_resolver.dart';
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
  );
  if (verified) {
    ref.invalidate(currentUserModelProvider);
    if (debugPrefix != null) {
      debugPrint('[$debugPrefix] PHONE_OTP_VERIFY_SUCCESS uid=${current.uid}');
    }
  }
  return verified;
}
