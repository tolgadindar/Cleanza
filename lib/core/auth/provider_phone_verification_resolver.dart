import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

import '../../models/user_model.dart';
import '../../services/firestore_service.dart';
import '../trust/trust_validation.dart';

/// Account-level phone verification state for providers (and shared user docs).
class ProviderPhoneVerificationResolver {
  ProviderPhoneVerificationResolver(this._firestore);

  final FirestoreService _firestore;

  /// Reads Firestore + optional cache, syncs missing fields, returns account-level status.
  Future<bool> isPhoneVerified({
    required String uid,
    String? authPhone,
    UserModel? cachedUser,
    String? candidatePhone,
  }) async {
    Map<String, dynamic>? userDoc;
    Map<String, dynamic>? providerDoc;

    if (cachedUser != null && cachedUser.uid == uid) {
      userDoc = cachedUser.toMap();
    } else {
      userDoc = await _firestore.getUserDocMap(uid);
    }
    providerDoc = await _firestore.getProviderDocMap(uid);

    final evaluation = evaluate(
      uid: uid,
      authPhone: authPhone,
      userDoc: userDoc,
      providerDoc: providerDoc,
      candidatePhone: candidatePhone,
    );

    _logEvaluation(uid, authPhone, userDoc, providerDoc, evaluation.isVerified);

    if (evaluation.shouldSync) {
      await _firestore.syncPhoneVerificationFields(
        uid: uid,
        phoneNumberE164: evaluation.phoneE164,
        phoneVerifiedAt: evaluation.phoneVerifiedAt,
      );
    }

    return evaluation.isVerified;
  }

  /// Pure evaluation used by tests and [isPhoneVerified].
  static PhoneVerificationEvaluation evaluate({
    required String uid,
    String? authPhone,
    Map<String, dynamic>? userDoc,
    Map<String, dynamic>? providerDoc,
    String? candidatePhone,
  }) {
    final isTestAccount = UserModel.parseBool(userDoc?['isTestAccount']) == true;
    final testPhoneVerified = UserModel.parseBool(userDoc?['phoneVerified']) == true;
    if (isTestAccount && testPhoneVerified) {
      final resolvedPhone = _pickVerifiedPhone(
        authPhone: TrustValidation.normalizeTurkishPhone(authPhone),
        userPhone: _docPhoneE164(userDoc),
        providerPhone: _docPhoneE164(providerDoc),
        candidatePhone: candidatePhone,
      );
      return PhoneVerificationEvaluation(
        uid: uid,
        isVerified: true,
        phoneE164: resolvedPhone,
        phoneVerifiedAt: _docVerifiedAt(userDoc) ?? _docVerifiedAt(providerDoc),
        shouldSync: false,
      );
    }

    final normalizedAuth = TrustValidation.normalizeTurkishPhone(authPhone);
    final userFlag = _docPhoneVerified(userDoc);
    final providerFlag = _docPhoneVerified(providerDoc);
    final userHasVerifiedAt = _docHasVerifiedAt(userDoc);
    final providerHasVerifiedAt = _docHasVerifiedAt(providerDoc);
    final userPhone = _docPhoneE164(userDoc);
    final providerPhone = _docPhoneE164(providerDoc);

    final authPhoneTrusted = normalizedAuth != null &&
        normalizedAuth.isNotEmpty &&
        TrustValidation.hasValidTurkishPhone(normalizedAuth);

    final phonesMatchAuth = authPhoneTrusted &&
        ((userPhone != null && userPhone == normalizedAuth) ||
            (providerPhone != null && providerPhone == normalizedAuth));

    var verified = userFlag ||
        providerFlag ||
        userHasVerifiedAt ||
        providerHasVerifiedAt ||
        authPhoneTrusted ||
        phonesMatchAuth;

    final resolvedPhone = _pickVerifiedPhone(
      authPhone: normalizedAuth,
      userPhone: userPhone,
      providerPhone: providerPhone,
      candidatePhone: candidatePhone,
    );

    if (verified &&
        candidatePhone != null &&
        resolvedPhone != null &&
        requiresReverificationForPhoneChange(
          isCurrentlyVerified: true,
          storedVerifiedPhone: resolvedPhone,
          candidatePhone: candidatePhone,
        )) {
      verified = false;
    }

    final phoneVerifiedAt = _docVerifiedAt(userDoc) ?? _docVerifiedAt(providerDoc);
    final needsUserSync = verified &&
        (!_docPhoneVerified(userDoc) ||
            !_docHasVerifiedAt(userDoc) ||
            (_docPhoneE164(userDoc) == null && resolvedPhone != null));
    final needsProviderSync = verified &&
        providerDoc != null &&
        (!_docPhoneVerified(providerDoc) ||
            !_docHasVerifiedAt(providerDoc) ||
            (_docPhoneE164(providerDoc) == null && resolvedPhone != null));
    final needsProviderDocCreate = verified && providerDoc == null && resolvedPhone != null;

    return PhoneVerificationEvaluation(
      uid: uid,
      isVerified: verified,
      phoneE164: resolvedPhone,
      phoneVerifiedAt: phoneVerifiedAt,
      shouldSync: needsUserSync || needsProviderSync || needsProviderDocCreate,
    );
  }

  static bool requiresReverificationForPhoneChange({
    required bool isCurrentlyVerified,
    required String? storedVerifiedPhone,
    required String? candidatePhone,
  }) {
    if (!isCurrentlyVerified) return true;
    final stored = TrustValidation.normalizeTurkishPhone(storedVerifiedPhone);
    final candidate = TrustValidation.normalizeTurkishPhone(candidatePhone);
    if (stored == null || candidate == null) return false;
    return stored != candidate;
  }

  static void _logEvaluation(
    String uid,
    String? authPhone,
    Map<String, dynamic>? userDoc,
    Map<String, dynamic>? providerDoc,
    bool finalVerified,
  ) {
    debugPrint('[PhoneVerificationResolver] uid=$uid');
    debugPrint('[PhoneVerificationResolver] authPhone=${authPhone ?? ''}');
    debugPrint(
      '[PhoneVerificationResolver] userDocVerified=${_docPhoneVerified(userDoc) || _docHasVerifiedAt(userDoc)}',
    );
    debugPrint(
      '[PhoneVerificationResolver] providerDocVerified=${_docPhoneVerified(providerDoc) || _docHasVerifiedAt(providerDoc)}',
    );
    debugPrint('[PhoneVerificationResolver] finalVerified=$finalVerified');
  }

  static bool _docPhoneVerified(Map<String, dynamic>? doc) {
    if (doc == null) return false;
    return UserModel.parseBool(doc['phoneVerified']) == true;
  }

  static bool _docHasVerifiedAt(Map<String, dynamic>? doc) {
    if (doc == null) return false;
    return doc['phoneVerifiedAt'] != null;
  }

  static DateTime? _docVerifiedAt(Map<String, dynamic>? doc) {
    if (doc == null) return null;
    final value = doc['phoneVerifiedAt'];
    if (value is Timestamp) return value.toDate();
    if (value is DateTime) return value;
    return null;
  }

  static String? _docPhoneE164(Map<String, dynamic>? doc) {
    if (doc == null) return null;
    final e164 = doc['phoneNumberE164'];
    if (e164 is String && e164.trim().isNotEmpty) {
      return TrustValidation.normalizeTurkishPhone(e164.trim());
    }
    return TrustValidation.normalizeTurkishPhone(doc['phoneNumber'] as String?);
  }

  /// Firestore's phoneNumberE164 (written by the Netgsm OTP flow, see
  /// FirestoreService.syncPhoneVerificationFields) is the authoritative
  /// verified-phone source. `authPhone` (FirebaseAuth.currentUser.phoneNumber)
  /// is a legacy signal from the pre-Netgsm native phone-auth era and can be
  /// stale/mismatched on accounts that predate the migration — it must not
  /// outrank the Firestore-tracked number, or a correctly-verified candidate
  /// phone gets spuriously flagged as "changed, re-verify" against it.
  static String? _pickVerifiedPhone({
    String? authPhone,
    String? userPhone,
    String? providerPhone,
    String? candidatePhone,
  }) {
    for (final phone in [userPhone, providerPhone, authPhone, candidatePhone]) {
      final normalized = TrustValidation.normalizeTurkishPhone(phone);
      if (normalized != null && TrustValidation.hasValidTurkishPhone(normalized)) {
        return normalized;
      }
    }
    return null;
  }
}

class PhoneVerificationEvaluation {
  const PhoneVerificationEvaluation({
    required this.uid,
    required this.isVerified,
    required this.phoneE164,
    required this.phoneVerifiedAt,
    required this.shouldSync,
  });

  final String uid;
  final bool isVerified;
  final String? phoneE164;
  final DateTime? phoneVerifiedAt;
  final bool shouldSync;
}
