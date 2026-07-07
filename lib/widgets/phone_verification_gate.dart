import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/auth/phone_auth_config.dart';
import '../core/auth/phone_auth_error_mapper.dart';
import '../core/auth/phone_auth_service.dart';
import '../core/auth/provider_phone_verification_resolver.dart';
import '../core/theme/app_theme.dart';
import '../core/trust/trust_validation.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/auth/controller/auth_provider.dart';
import '../models/user_model.dart';
import '../services/firestore_service.dart';
import '../utils/feedback_utils.dart';
import 'recaptcha_container.dart';

final phoneAuthServiceProvider = Provider<PhoneAuthService>((ref) {
  return PhoneAuthService();
});

/// Persists verified phone on users/{uid} after Firebase Auth confirmation.
class PhoneVerificationService {
  PhoneVerificationService(this._phoneAuth, this._firestore);

  final PhoneAuthService _phoneAuth;
  final FirestoreService _firestore;

  Future<UserModel?> verifySmsAndSave({
    required UserModel user,
    required String rawPhone,
    required PhoneAuthSession session,
    required String smsCode,
  }) async {
    final normalized = TrustValidation.normalizeTurkishPhone(rawPhone);
    if (normalized == null) {
      throw PhoneAuthException(
        code: 'invalid-phone-number',
        message: 'Geçerli bir telefon numarası gir.',
      );
    }

    final canUseDevBypass = kLocalDevPhoneBypass &&
        kDebugMode &&
        isLocalDevHost() &&
        smsCode.trim() == kLocalDevPhoneBypassCode;

    if (!canUseDevBypass) {
      await _phoneAuth.confirmVerificationCode(
        session: session,
        smsCode: smsCode,
      );
    } else {
      debugPrint('[PhoneVerification] DEV BYPASS active on localhost');
    }

    await _firestore.markPhoneVerified(
      uid: user.uid,
      phoneNumber: normalized,
    );

    return user.copyWith(
      phoneNumber: normalized,
      phoneVerified: true,
      phoneVerifiedAt: DateTime.now(),
      phoneVerificationRequired: false,
    );
  }
}

final phoneVerificationServiceProvider = Provider<PhoneVerificationService>((ref) {
  return PhoneVerificationService(
    ref.watch(phoneAuthServiceProvider),
    ref.watch(firestoreServiceProvider),
  );
});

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
      debugPrint('[$debugPrefix] phoneVerified=true reason=test_account_bypass');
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

  final verified = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => PhoneVerificationGate(
      user: current,
      explanation: explanation,
    ),
  );
  return verified == true;
}

class PhoneVerificationGate extends ConsumerStatefulWidget {
  const PhoneVerificationGate({
    super.key,
    required this.user,
    this.explanation,
  });

  final UserModel user;
  final String? explanation;

  @override
  ConsumerState<PhoneVerificationGate> createState() => _PhoneVerificationGateState();
}

class _PhoneVerificationGateState extends ConsumerState<PhoneVerificationGate> {
  final _phoneController = TextEditingController();
  final _codeController = TextEditingController();
  PhoneAuthSession? _session;
  late final PhoneAuthService _phoneAuth;
  bool _codeSent = false;
  bool _isSending = false;
  bool _isVerifying = false;
  bool _recaptchaLoading = false;
  bool _recaptchaReady = false;
  bool _recaptchaRendered = false;
  String? _errorMessage;
  String? _debugLine;
  RecaptchaVerifier? _webVerifier;

  bool get _devBypassActive =>
      kLocalDevPhoneBypass && kDebugMode && isLocalDevHost();

  bool get _canSendCode {
    if (_codeSent || _isSending || _isVerifying) return false;
    if (!kIsWeb) return true;
    return _recaptchaReady && !_recaptchaLoading;
  }

  @override
  void initState() {
    super.initState();
    _phoneAuth = ref.read(phoneAuthServiceProvider);
    if (widget.user.phoneNumber != null) {
      _phoneController.text = widget.user.phoneNumber!;
    }
    if (kIsWeb) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _prepareRecaptcha());
    } else {
      _recaptchaReady = true;
    }
    _updateDebugLine();
  }

  @override
  void dispose() {
    _session?.dispose();
    _phoneAuth.dispose();
    _phoneController.dispose();
    _codeController.dispose();
    super.dispose();
  }

  void _updateDebugLine({PhoneAuthException? error}) {
    if (!kDebugMode) {
      _debugLine = null;
      return;
    }
    final authUser = FirebaseAuth.instance.currentUser;
    _debugLine = [
      'platform=${kIsWeb ? 'web' : defaultTargetPlatform.name}',
      'recaptchaContainerId=$kRecaptchaContainerId',
      'recaptchaRendered=$_recaptchaRendered',
      'containerInDom=${isRecaptchaContainerInDom()}',
      if (error != null) 'firebase=${error.code}/${error.message}',
      'uid=${authUser?.uid}',
    ].join(' | ');
  }

  Future<bool> _waitForRecaptchaContainer() async {
    final deadline = DateTime.now().add(kRecaptchaRenderTimeout);
    while (DateTime.now().isBefore(deadline)) {
      if (isRecaptchaContainerInDom()) return true;
      await Future<void>.delayed(const Duration(milliseconds: 100));
      if (!mounted) return false;
    }
    return isRecaptchaContainerInDom();
  }

  Future<void> _prepareRecaptcha() async {
    if (!kIsWeb || !mounted) return;

    setState(() {
      _recaptchaLoading = true;
      _recaptchaReady = false;
      _recaptchaRendered = false;
      _errorMessage = null;
    });
    _updateDebugLine();

    final containerReady = await _waitForRecaptchaContainer();
    if (!mounted) return;

    if (!containerReady) {
      setState(() {
        _recaptchaLoading = false;
        _recaptchaReady = false;
        _recaptchaRendered = false;
        _errorMessage =
            'reCAPTCHA yüklenemedi. Sayfayı yenileyip tekrar dene.';
      });
      _updateDebugLine();
      return;
    }

    try {
      _webVerifier = await _phoneAuth.prepareRecaptcha(
        containerMounted: true,
      );
      if (!mounted) return;
      setState(() {
        _recaptchaLoading = false;
        _recaptchaReady = true;
        _recaptchaRendered = _phoneAuth.recaptchaRendered;
        _errorMessage = null;
      });
      _updateDebugLine();
    } on PhoneAuthException catch (e, st) {
      if (!mounted) return;
      final message = kDebugMode ? e.devDetail : e.userMessage;
      setState(() {
        _recaptchaLoading = false;
        _recaptchaReady = false;
        _recaptchaRendered = false;
        _errorMessage = 'reCAPTCHA yüklenemedi: $message';
      });
      _updateDebugLine(error: e);
      debugPrint('[PhoneVerificationGate] recaptcha prepare failed: $e\n$st');
    } catch (e, st) {
      if (!mounted) return;
      setState(() {
        _recaptchaLoading = false;
        _recaptchaReady = false;
        _recaptchaRendered = false;
        _errorMessage = 'reCAPTCHA yüklenemedi: $e';
      });
      debugPrint('[PhoneVerificationGate] recaptcha prepare unknown error: $e\n$st');
    }
  }

  void _setError(Object error, [StackTrace? stackTrace]) {
    final message = error is PhoneAuthException
        ? (kDebugMode ? error.devDetail : error.userMessage)
        : error.toString().replaceFirst('Exception: ', '');

    if (error is PhoneAuthException) {
      debugPrint('[PhoneVerificationGate] ${error.code}: ${error.message}');
      if (error.stackTrace != null || stackTrace != null) {
        debugPrint('[PhoneVerificationGate] stackTrace=${error.stackTrace ?? stackTrace}');
      }
      _updateDebugLine(error: error);
    } else if (stackTrace != null) {
      debugPrint('[PhoneVerificationGate] error=$error');
      debugPrint('[PhoneVerificationGate] stackTrace=$stackTrace');
    }

    setState(() {
      _errorMessage = message;
      _isSending = false;
      _isVerifying = false;
    });
    showThemedSnackBar(context, message, type: FeedbackType.error);
  }

  Future<void> _sendCode() async {
    if (!_canSendCode) return;

    final phoneError = TrustValidation.validateTurkishPhone(_phoneController.text.trim());
    if (phoneError != null) {
      _setError(PhoneAuthException(code: 'invalid-phone-number', message: phoneError));
      return;
    }

    _session?.dispose();
    _session = null;

    setState(() {
      _isSending = true;
      _errorMessage = null;
      _codeSent = false;
    });

    try {
      debugPrint('PHONE_OTP_SEND_STARTED phone=${_phoneController.text.trim()}');
      final session = await _phoneAuth.sendVerificationCode(
        _phoneController.text.trim(),
        recaptchaVerifier: kIsWeb ? _webVerifier : null,
      );
      if (!mounted) return;
      setState(() {
        _session = session;
        _codeSent = true;
        _isSending = false;
        _errorMessage = null;
      });
      showThemedSnackBar(context, 'Kod gönderildi.', type: FeedbackType.success);
    } on PhoneAuthException catch (e, st) {
      if (!mounted) return;
      _setError(e, st);
      if (kIsWeb) {
        await _prepareRecaptcha();
      }
    } catch (e, st) {
      if (!mounted) return;
      _setError(PhoneAuthException.unknown(e, st), st);
      if (kIsWeb) {
        await _prepareRecaptcha();
      }
    }
  }

  Future<void> _verifyCode() async {
    final session = _session;
    if (session == null && !_devBypassActive) {
      _setError(PhoneAuthException(
        code: 'missing-verification-id',
        message: 'Önce SMS kodu iste.',
      ));
      return;
    }

    setState(() {
      _isVerifying = true;
      _errorMessage = null;
    });

    try {
      final service = ref.read(phoneVerificationServiceProvider);
      await service.verifySmsAndSave(
        user: widget.user,
        rawPhone: _phoneController.text.trim(),
        session: session ?? const PhoneAuthSession(),
        smsCode: _codeController.text.trim(),
      );
      ref.invalidate(currentUserModelProvider);
      if (!mounted) return;
      debugPrint('PHONE_OTP_VERIFY_SUCCESS uid=${widget.user.uid}');
      showThemedSnackBar(context, 'Telefon numarası doğrulandı.', type: FeedbackType.success);
      Navigator.pop(context, true);
    } on PhoneAuthException catch (e, st) {
      debugPrint('PHONE_OTP_VERIFY_FAILED error=$e\n$st');
      if (mounted) _setError(e, st);
    } catch (e, st) {
      if (mounted) _setError(PhoneAuthException.unknown(e, st), st);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: Container(
        margin: const EdgeInsets.all(16),
        padding: const EdgeInsets.all(24),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.35)),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_devBypassActive)
              Container(
                margin: const EdgeInsets.only(bottom: 12),
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: Colors.orange.withValues(alpha: 0.2),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  'DEV BYPASS aktif (localhost). Test kodu: $kLocalDevPhoneBypassCode',
                  style: const TextStyle(color: Colors.orange, fontSize: 12),
                ),
              ),
            const Text(
              'Telefon Doğrulama',
              style: TextStyle(
                color: AppTheme.textCream,
                fontSize: 20,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              widget.explanation ??
                  'Devam etmek için telefon numaranı doğrulamalısın.',
              style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.8)),
            ),
            if (kIsWeb && !_codeSent) ...[
              const SizedBox(height: 8),
              Text(
                _recaptchaLoading
                    ? 'Güvenlik doğrulaması hazırlanıyor...'
                    : 'Web doğrulaması reCAPTCHA kullanır. Kutuyu tamamlayıp Kod Gönder\'e bas.',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.65),
                  fontSize: 12,
                ),
              ),
            ],
            if (_errorMessage != null) ...[
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.red.withValues(alpha: 0.15),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: Colors.red.withValues(alpha: 0.35)),
                ),
                child: Text(
                  _errorMessage!,
                  style: const TextStyle(color: Colors.redAccent, fontSize: 13),
                ),
              ),
            ],
            if (kDebugMode && _debugLine != null) ...[
              const SizedBox(height: 8),
              Text(
                _debugLine!,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.45),
                  fontSize: 10,
                ),
              ),
            ],
            const SizedBox(height: 20),
            TextField(
              controller: _phoneController,
              keyboardType: TextInputType.phone,
              enabled: !_codeSent && !_isSending && !_isVerifying,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: InputDecoration(
                labelText: 'Telefon',
                labelStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
                hintText: '05xx xxx xx xx',
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(color: AppTheme.secondaryGrey.withValues(alpha: 0.4)),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: const BorderSide(color: AppTheme.accentMustard),
                ),
              ),
            ),
            if (kIsWeb && !_codeSent) ...[
              const SizedBox(height: 12),
              SizedBox(
                height: 78,
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    const RecaptchaContainer(),
                    if (_recaptchaLoading)
                      Container(
                        color: AppTheme.surfaceOlive.withValues(alpha: 0.75),
                        alignment: Alignment.center,
                        child: const CircularProgressIndicator(
                          color: AppTheme.accentMustard,
                        ),
                      ),
                  ],
                ),
              ),
            ],
            if (_codeSent) ...[
              const SizedBox(height: 16),
              TextField(
                controller: _codeController,
                keyboardType: TextInputType.number,
                maxLength: 6,
                enabled: !_isVerifying,
                style: const TextStyle(color: AppTheme.textCream),
                decoration: InputDecoration(
                  labelText: 'SMS Kodu',
                  counterText: '',
                  labelStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
                  enabledBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: BorderSide(color: AppTheme.secondaryGrey.withValues(alpha: 0.4)),
                  ),
                  focusedBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: const BorderSide(color: AppTheme.accentMustard),
                  ),
                ),
              ),
            ],
            const SizedBox(height: 20),
            if (!_codeSent)
              ElevatedButton(
                onPressed: _canSendCode ? _sendCode : null,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.backgroundOlive,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
                child: _isSending
                    ? const SizedBox(
                        height: 20,
                        width: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Text('Kod Gönder'),
              )
            else
              ElevatedButton(
                onPressed: _isVerifying ? null : _verifyCode,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.backgroundOlive,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
                child: _isVerifying
                    ? const SizedBox(
                        height: 20,
                        width: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Text('Doğrula'),
              ),
            TextButton(
              onPressed: (_isSending || _isVerifying)
                  ? null
                  : () => Navigator.pop(context, false),
              child: const Text('Vazgeç'),
            ),
          ],
        ),
      ),
    );
  }
}
