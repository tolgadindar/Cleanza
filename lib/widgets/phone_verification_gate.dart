import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/auth/provider_phone_verification_resolver.dart';
import '../core/theme/app_theme.dart';
import '../core/trust/trust_validation.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/auth/controller/auth_provider.dart';
import '../models/user_model.dart';
import '../services/firestore_service.dart';
import '../services/phone_otp_service.dart';
import '../utils/feedback_utils.dart';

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

  final verified = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) =>
        PhoneVerificationGate(user: current, explanation: explanation),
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
  ConsumerState<PhoneVerificationGate> createState() =>
      _PhoneVerificationGateState();
}

class _PhoneVerificationGateState extends ConsumerState<PhoneVerificationGate> {
  final _phoneController = TextEditingController();
  final _codeController = TextEditingController();
  final _phoneOtp = PhoneOtpService();
  bool _codeSent = false;
  bool _isSending = false;
  bool _isVerifying = false;
  String? _errorMessage;

  bool get _canSendCode {
    return !_codeSent && !_isSending && !_isVerifying;
  }

  @override
  void initState() {
    super.initState();
    if (widget.user.phoneNumber != null) {
      _phoneController.text = widget.user.phoneNumber!;
    }
  }

  @override
  void dispose() {
    _phoneController.dispose();
    _codeController.dispose();
    super.dispose();
  }

  void _setError(Object error, [StackTrace? stackTrace]) {
    final message = phoneOtpUserMessage(error);
    if (stackTrace != null) {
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

    final phoneError = TrustValidation.validateTurkishPhone(
      _phoneController.text.trim(),
    );
    if (phoneError != null) {
      _setError(ArgumentError(phoneError));
      return;
    }

    setState(() {
      _isSending = true;
      _errorMessage = null;
      _codeSent = false;
    });

    try {
      final normalized = TrustValidation.normalizeTurkishPhone(
        _phoneController.text.trim(),
      )!;
      await _phoneOtp.sendOtp(normalized);
      if (!mounted) return;
      setState(() {
        _codeSent = true;
        _isSending = false;
        _errorMessage = null;
      });
      showThemedSnackBar(
        context,
        'Kod gönderildi.',
        type: FeedbackType.success,
      );
    } catch (e, st) {
      if (!mounted) return;
      _setError(e, st);
    }
  }

  Future<void> _verifyCode() async {
    if (!_codeSent) {
      _setError(StateError('Önce SMS kodu iste.'));
      return;
    }

    setState(() {
      _isVerifying = true;
      _errorMessage = null;
    });

    try {
      final normalized = TrustValidation.normalizeTurkishPhone(
        _phoneController.text.trim(),
      )!;
      await _phoneOtp.verifyOtp(
        phoneE164: normalized,
        code: _codeController.text.trim(),
      );
      ref.invalidate(currentUserModelProvider);
      if (!mounted) return;
      debugPrint('PHONE_OTP_VERIFY_SUCCESS uid=${widget.user.uid}');
      showThemedSnackBar(
        context,
        'Telefon numarası doğrulandı.',
        type: FeedbackType.success,
      );
      Navigator.pop(context, true);
    } catch (e, st) {
      if (mounted) _setError(e, st);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        bottom: MediaQuery.of(context).viewInsets.bottom,
      ),
      child: Container(
        margin: const EdgeInsets.all(16),
        padding: const EdgeInsets.all(24),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: AppTheme.accentMustard.withValues(alpha: 0.35),
          ),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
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
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.8),
              ),
            ),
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
            const SizedBox(height: 20),
            TextField(
              controller: _phoneController,
              keyboardType: TextInputType.phone,
              enabled: !_codeSent && !_isSending && !_isVerifying,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: InputDecoration(
                labelText: 'Telefon',
                labelStyle: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.7),
                ),
                hintText: '05xx xxx xx xx',
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(
                    color: AppTheme.secondaryGrey.withValues(alpha: 0.4),
                  ),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: const BorderSide(color: AppTheme.accentMustard),
                ),
              ),
            ),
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
                  labelStyle: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.7),
                  ),
                  enabledBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: BorderSide(
                      color: AppTheme.secondaryGrey.withValues(alpha: 0.4),
                    ),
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
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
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
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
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
