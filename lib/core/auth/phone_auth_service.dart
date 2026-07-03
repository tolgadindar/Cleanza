import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_auth_platform_interface/firebase_auth_platform_interface.dart';
import 'package:flutter/foundation.dart';

import '../trust/trust_validation.dart';
import 'phone_auth_config.dart';
import 'phone_auth_error_mapper.dart';

/// Holds state between send-code and confirm-code steps.
class PhoneAuthSession {
  const PhoneAuthSession({
    this.verificationId,
    this.confirmationResult,
    this.recaptchaVerifier,
  });

  final String? verificationId;
  final ConfirmationResult? confirmationResult;
  final RecaptchaVerifier? recaptchaVerifier;

  bool get isWebLinkFlow => confirmationResult != null;

  void dispose() {
    try {
      recaptchaVerifier?.clear();
    } catch (_) {}
  }
}

/// Platform-aware Firebase Phone Auth (web uses linkWithPhoneNumber + reCAPTCHA).
class PhoneAuthService {
  PhoneAuthService({FirebaseAuth? auth}) : _auth = auth ?? FirebaseAuth.instance;

  final FirebaseAuth _auth;
  RecaptchaVerifier? _activeVerifier;
  bool _recaptchaRendered = false;

  bool get recaptchaRendered => _recaptchaRendered;

  Future<void> configureForDevelopment() async {
    if (!kDebugMode) return;
    try {
      await _auth.setSettings(appVerificationDisabledForTesting: true);
      debugPrint('[PhoneAuth] DEV ONLY: appVerificationDisabledForTesting=true');
      debugPrint('[PhoneAuth] DEV ONLY: use Firebase Console test phone numbers');
    } catch (e) {
      debugPrint('[PhoneAuth] setSettings failed: $e');
    }
  }

  RecaptchaVerifier _createRecaptchaVerifier({
    void Function(FirebaseAuthException error)? onError,
  }) {
    _clearActiveVerifier();
    final verifier = RecaptchaVerifier(
      auth: FirebaseAuthPlatform.instanceFor(
        app: _auth.app,
        pluginConstants: const {},
      ),
      container: kRecaptchaContainerId,
      size: RecaptchaVerifierSize.compact,
      theme: RecaptchaVerifierTheme.dark,
      onError: (error) {
        logPhoneAuthFailure(error, StackTrace.current);
        onError?.call(error);
      },
    );
    _activeVerifier = verifier;
    _recaptchaRendered = false;
    return verifier;
  }

  /// Creates and renders reCAPTCHA into [kRecaptchaContainerId]. Call after the
  /// HtmlElementView container is mounted in the widget tree.
  Future<RecaptchaVerifier> prepareRecaptcha({
    required bool containerMounted,
  }) async {
    logPhoneAuthDiagnostics(_auth);
    debugPrint('[PhoneAuth] recaptchaContainerId=$kRecaptchaContainerId');
    debugPrint('[PhoneAuth] recaptchaContainerMounted=$containerMounted');

    if (!containerMounted) {
      throw PhoneAuthException(
        code: 'recaptcha-container-missing',
        message: 'reCAPTCHA container henüz hazır değil.',
      );
    }

    final verifier = _createRecaptchaVerifier();
    try {
      await verifier.render().timeout(
        kRecaptchaRenderTimeout,
        onTimeout: () {
          throw TimeoutException('reCAPTCHA render timeout');
        },
      );
      _recaptchaRendered = true;
      debugPrint('[PhoneAuth] recaptchaRendered=true container=$kRecaptchaContainerId');
      return verifier;
    } on TimeoutException catch (e, st) {
      _clearActiveVerifier();
      throw PhoneAuthException(
        code: 'recaptcha-timeout',
        message: 'reCAPTCHA yüklenemedi. Sayfayı yenileyip tekrar dene.',
        stackTrace: st,
      );
    } on FirebaseAuthException catch (e, st) {
      logPhoneAuthFailure(e, st);
      _clearActiveVerifier();
      throw PhoneAuthException.fromFirebase(e, st);
    } catch (e, st) {
      _clearActiveVerifier();
      if (e is PhoneAuthException) rethrow;
      throw PhoneAuthException.unknown(e, st);
    }
  }

  Future<PhoneAuthSession> sendVerificationCode(
    String rawPhone, {
    RecaptchaVerifier? recaptchaVerifier,
  }) async {
    logPhoneAuthDiagnostics(_auth);

    final normalized = TrustValidation.normalizeTurkishPhone(rawPhone);
    if (normalized == null) {
      throw PhoneAuthException(
        code: 'invalid-phone-number',
        message: 'Geçerli bir telefon numarası gir.',
      );
    }

    if (kIsWeb) {
      return _sendWeb(normalized, recaptchaVerifier: recaptchaVerifier);
    }
    return _sendMobile(normalized);
  }

  Future<PhoneAuthSession> _sendWeb(
    String normalizedPhone, {
    RecaptchaVerifier? recaptchaVerifier,
  }) async {
    final user = _auth.currentUser;
    if (user == null) {
      throw PhoneAuthException(
        code: 'requires-recent-login',
        message: 'Telefon doğrulaması için önce giriş yapmalısın.',
      );
    }

    final verifier = recaptchaVerifier ?? _activeVerifier;
    if (verifier == null || !_recaptchaRendered) {
      throw PhoneAuthException(
        code: 'recaptcha-not-ready',
        message: 'Güvenlik doğrulaması hazırlanıyor...',
      );
    }

    try {
      final confirmation = await user
          .linkWithPhoneNumber(normalizedPhone, verifier)
          .timeout(
            kPhoneAuthSendTimeout,
            onTimeout: () => throw TimeoutException('SMS send timeout'),
          );
      debugPrint('[PhoneAuth] linkWithPhoneNumber OK verificationId=${confirmation.verificationId}');
      return PhoneAuthSession(
        confirmationResult: confirmation,
        verificationId: confirmation.verificationId,
        recaptchaVerifier: verifier,
      );
    } on TimeoutException catch (e, st) {
      _clearActiveVerifier();
      throw PhoneAuthException(
        code: 'timeout',
        message: 'Kod gönderme zaman aşımına uğradı. Tekrar dene.',
        stackTrace: st,
      );
    } on FirebaseAuthException catch (e, st) {
      logPhoneAuthFailure(e, st);
      _clearActiveVerifier();
      throw PhoneAuthException.fromFirebase(e, st);
    } catch (e, st) {
      _clearActiveVerifier();
      if (e is PhoneAuthException) rethrow;
      throw PhoneAuthException.unknown(e, st);
    }
  }

  Future<PhoneAuthSession> _sendMobile(String normalizedPhone) async {
    final completer = Completer<PhoneAuthSession>();

    await _auth.verifyPhoneNumber(
      phoneNumber: normalizedPhone,
      timeout: const Duration(seconds: 60),
      verificationCompleted: (credential) {
        debugPrint('[PhoneAuth] mobile auto-verification completed');
        if (!completer.isCompleted) {
          completer.completeError(
            PhoneAuthException(
              code: 'auto-verified',
              message: 'Otomatik doğrulama tamamlandı; kod girişi gerekmez.',
            ),
          );
        }
      },
      verificationFailed: (e) {
        logPhoneAuthFailure(e, StackTrace.current);
        if (!completer.isCompleted) {
          completer.completeError(PhoneAuthException.fromFirebase(e));
        }
      },
      codeSent: (verificationId, _) {
        debugPrint('[PhoneAuth] mobile codeSent verificationId=$verificationId');
        if (!completer.isCompleted) {
          completer.complete(PhoneAuthSession(verificationId: verificationId));
        }
      },
      codeAutoRetrievalTimeout: (verificationId) {
        debugPrint('[PhoneAuth] mobile codeAutoRetrievalTimeout id=$verificationId');
        if (!completer.isCompleted) {
          completer.complete(PhoneAuthSession(verificationId: verificationId));
        }
      },
    );

    return completer.future;
  }

  Future<void> confirmVerificationCode({
    required PhoneAuthSession session,
    required String smsCode,
  }) async {
    if (smsCode.trim().length < 6) {
      throw PhoneAuthException(
        code: 'invalid-verification-code',
        message: 'Doğrulama kodu hatalı.',
      );
    }

    try {
      if (session.isWebLinkFlow) {
        await session.confirmationResult!.confirm(smsCode.trim());
        debugPrint('[PhoneAuth] web confirm() OK uid=${_auth.currentUser?.uid}');
        session.dispose();
        return;
      }

      final verificationId = session.verificationId;
      if (verificationId == null || verificationId.isEmpty) {
        throw PhoneAuthException(
          code: 'missing-verification-id',
          message: 'Önce SMS kodu iste.',
        );
      }

      final credential = PhoneAuthProvider.credential(
        verificationId: verificationId,
        smsCode: smsCode.trim(),
      );

      final user = _auth.currentUser;
      if (user == null) {
        throw PhoneAuthException(
          code: 'requires-recent-login',
          message: 'Telefon doğrulaması için önce giriş yapmalısın.',
        );
      }

      try {
        await user.linkWithCredential(credential);
      } on FirebaseAuthException catch (e) {
        if (e.code == 'provider-already-linked' || e.code == 'credential-already-in-use') {
          await user.updatePhoneNumber(credential);
        } else if (e.code == 'invalid-verification-code') {
          throw PhoneAuthException.fromFirebase(e);
        } else {
          rethrow;
        }
      }
      debugPrint('[PhoneAuth] mobile linkWithCredential OK');
    } on FirebaseAuthException catch (e, st) {
      logPhoneAuthFailure(e, st);
      throw PhoneAuthException.fromFirebase(e, st);
    } on PhoneAuthException {
      rethrow;
    } catch (e, st) {
      throw PhoneAuthException.unknown(e, st);
    }
  }

  void _clearActiveVerifier() {
    try {
      _activeVerifier?.clear();
    } catch (_) {}
    _activeVerifier = null;
    _recaptchaRendered = false;
  }

  void dispose() {
    _clearActiveVerifier();
  }
}
