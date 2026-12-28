import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:intl_phone_field/intl_phone_field.dart';

import '../../core/auth/google_sign_in_button.dart';
import '../../core/auth/google_sign_in_lifecycle.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../services/phone_otp_service.dart';

/// Reusable phone + SMS OTP verification bottom sheet. On success, the
/// caller already has a real Firebase Auth session (PhoneOtpService signs
/// in transparently via the backend's custom token when the caller had no
/// session — see verifyPhoneOtp) — this widget just drives the UI.
///
/// Used both as the guest quick-start entry point AND as an inline recovery
/// step wherever a customer-facing action discovers mid-flow that their
/// session is gone (see job_intake_wizard_screen.dart) — the entered wizard
/// data is never lost, only this sheet is shown on top of it.
class PhoneVerificationSheet extends ConsumerStatefulWidget {
  const PhoneVerificationSheet({
    super.key,
    this.title = 'Devam etmek için telefonunuzu doğrulayın',
    this.subtitle,
    this.showGoogleOption = false,
    this.role,
    this.displayName,
    this.email,
    this.initialPhone,
    this.autoSend = false,
    this.allowAccountSwitch = false,
    this.purpose,
  });

  final String title;
  final String? subtitle;

  /// See [PhoneOtpService.verifyOtp].
  final bool allowAccountSwitch;

  /// See [PhoneOtpService.verifyOtp].
  final String? purpose;

  /// 'provider' = usta quick sign-up (backend opens an usta account for the
  /// verified phone). Null = the customer guest behavior, unchanged.
  final String? role;
  final String? displayName;

  /// Usta sign-up only: lets Google sign-in reach the same account later.
  final String? email;

  /// Pre-filled phone (e.g. the number the usta applied with).
  final String? initialPhone;

  /// Send the SMS code as soon as the sheet opens (phone already known).
  final bool autoSend;

  /// Adds a "Google ile devam et" alternative below the phone field. Only
  /// safe where the caller context is always customer (job-creation guest
  /// entry points) — left false for `phone_verification_gate.dart`'s
  /// `requireVerifiedPhoneBefore`, which also serves provider screens and
  /// would sign a provider in with the wrong (customer) role otherwise.
  final bool showGoogleOption;

  /// Shows the sheet modally. Returns true once the user is verified and
  /// signed in, false/null if they dismissed it without completing.
  static Future<bool> show(
    BuildContext context, {
    String title = 'Devam etmek için telefonunuzu doğrulayın',
    String? subtitle,
    bool showGoogleOption = false,
    String? role,
    String? displayName,
    String? email,
    String? initialPhone,
    bool autoSend = false,
    bool allowAccountSwitch = false,
    String? purpose,
  }) async {
    final result = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => PhoneVerificationSheet(
        title: title,
        subtitle: subtitle,
        showGoogleOption: showGoogleOption,
        role: role,
        displayName: displayName,
        email: email,
        initialPhone: initialPhone,
        autoSend: autoSend,
        allowAccountSwitch: allowAccountSwitch,
        purpose: purpose,
      ),
    );
    return result ?? false;
  }

  @override
  ConsumerState<PhoneVerificationSheet> createState() =>
      _PhoneVerificationSheetState();
}

class _PhoneVerificationSheetState
    extends ConsumerState<PhoneVerificationSheet> {
  final _phoneOtpService = PhoneOtpService();
  final _phoneController = TextEditingController();
  final List<TextEditingController> _digitControllers = List.generate(
    6,
    (_) => TextEditingController(),
  );
  final List<FocusNode> _digitFocusNodes = List.generate(6, (_) => FocusNode());

  String _completePhoneNumber = '';
  bool _codeSent = false;
  bool _busy = false;
  String? _error;
  Timer? _timer;
  int _secondsLeft = 180;

  StreamSubscription<GoogleSignInAccount>? _googleAccountSubscription;
  StreamSubscription<Object>? _googleErrorSubscription;

  @override
  void initState() {
    super.initState();
    if (_offersGoogle) {
      unawaited(_initializeGoogleSignIn());
    }
    final digits = (widget.initialPhone ?? '').replaceAll(
      RegExp(r'[^0-9]'),
      '',
    );
    if (digits.length >= 10) {
      final national = digits.substring(digits.length - 10);
      _phoneController.text = national;
      _completePhoneNumber = '+90$national';
      if (widget.autoSend) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) unawaited(_sendCode());
        });
      }
    }
  }

  Future<void> _initializeGoogleSignIn() async {
    _googleAccountSubscription ??= GoogleSignInLifecycle
        .instance
        .signedInAccounts
        .listen(_completeGoogleSignIn);
    _googleErrorSubscription ??= GoogleSignInLifecycle
        .instance
        .authenticationErrors
        .listen(_handleGoogleAuthenticationError);
    try {
      await GoogleSignInLifecycle.instance.initialize();
    } catch (_) {
      if (kIsWeb) rethrow;
    }
  }

  Future<void> _completeGoogleSignIn(GoogleSignInAccount googleUser) async {
    if (!mounted || _busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final userModel = await ref
          .read(authControllerProvider)
          .completeGoogleSignIn(googleUser: googleUser, userType: 'customer');
      if (!mounted) return;
      if (userModel == null) {
        // Kullanıcı Google hesabı seçimini iptal etti — sessizce bekle.
        setState(() => _busy = false);
        return;
      }
      Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  void _handleGoogleAuthenticationError(Object error) {
    if (!mounted || FirebaseAuth.instance.currentUser != null) return;
    setState(() {
      _busy = false;
      _error = 'Google ile giriş tamamlanamadı. Lütfen tekrar deneyin.';
    });
  }

  /// App Store guideline 4.8: where Google sign-in is offered, an equivalent
  /// private login must be offered too. This sheet has none, so on iPhone it
  /// asks for the phone number only. Apple sign-in stays on the login screens.
  bool get _offersGoogle =>
      widget.showGoogleOption &&
      (kIsWeb || defaultTargetPlatform != TargetPlatform.iOS);

  @override
  void dispose() {
    unawaited(_googleAccountSubscription?.cancel());
    unawaited(_googleErrorSubscription?.cancel());
    _timer?.cancel();
    _phoneController.dispose();
    for (final c in _digitControllers) {
      c.dispose();
    }
    for (final f in _digitFocusNodes) {
      f.dispose();
    }
    super.dispose();
  }

  void _startTimer() {
    _timer?.cancel();
    setState(() => _secondsLeft = 180);
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) return;
      if (_secondsLeft <= 1) {
        t.cancel();
        setState(() => _secondsLeft = 0);
      } else {
        setState(() => _secondsLeft--);
      }
    });
  }

  String get _timerText {
    final m = (_secondsLeft ~/ 60).toString().padLeft(2, '0');
    final s = (_secondsLeft % 60).toString().padLeft(2, '0');
    return '$m:$s';
  }

  String get _maskedPhone {
    final p = _completePhoneNumber;
    if (p.length < 6) return p;
    return '${p.substring(0, p.length - 6)}****${p.substring(p.length - 2)}';
  }

  Future<void> _sendCode() async {
    if (_completePhoneNumber.trim().isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await _phoneOtpService.sendOtp(_completePhoneNumber);
      if (!mounted) return;
      setState(() {
        _codeSent = true;
        _busy = false;
      });
      _startTimer();
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted)
          FocusScope.of(context).requestFocus(_digitFocusNodes.first);
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = phoneOtpUserMessage(e);
      });
    }
  }

  Future<void> _verify() async {
    final code = _digitControllers.map((c) => c.text).join();
    if (code.length < 6) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final switched = await _phoneOtpService.verifyOtp(
        phoneE164: _completePhoneNumber,
        code: code,
        role: widget.role,
        displayName: widget.displayName,
        email: widget.email,
        allowAccountSwitch: widget.allowAccountSwitch,
        purpose: widget.purpose,
      );
      if (!mounted) return;
      if (switched) {
        ScaffoldMessenger.maybeOf(context)?.showSnackBar(
          const SnackBar(
            content: Text(
              'Bu numarayla zaten hesabınız vardı; o hesaba geçtik. Bundan sonra telefon numaranızla giriş yapın.',
            ),
            duration: Duration(seconds: 8),
          ),
        );
      }
      Navigator.of(context).pop(true);
    } catch (e) {
      // The user sees a safe message; the real cause stays in the log.
      debugPrint('[PhoneVerificationSheet] verifyOtp failed: $e');
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = phoneOtpUserMessage(e);
      });
      for (final c in _digitControllers) {
        c.clear();
      }
      _digitFocusNodes.first.requestFocus();
    }
  }

  void _onDigitChanged(int index, String value) {
    if (value.isNotEmpty && index < 5) {
      _digitFocusNodes[index + 1].requestFocus();
    } else if (value.isEmpty && index > 0) {
      _digitFocusNodes[index - 1].requestFocus();
    }
    final code = _digitControllers.map((c) => c.text).join();
    if (code.length == 6) _verify();
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.only(bottom: bottomInset),
      child: Container(
        decoration: BoxDecoration(
          color: AppTheme.backgroundOlive,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
        ),
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                margin: const EdgeInsets.only(bottom: 20),
                decoration: BoxDecoration(
                  color: AppTheme.textCream.withValues(alpha: 0.25),
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
            ),
            if (!_codeSent) ..._buildPhoneStep() else ..._buildOtpStep(),
          ],
        ),
      ),
    );
  }

  List<Widget> _buildPhoneStep() {
    return [
      Row(
        children: [
          if (Navigator.of(context).canPop())
            IconButton(
              onPressed: () => Navigator.of(context).pop(false),
              icon: Icon(Icons.close, color: AppTheme.textCream),
              padding: EdgeInsets.zero,
              constraints: const BoxConstraints(),
            ),
        ],
      ),
      const SizedBox(height: 4),
      Text(
        widget.title,
        style: TextStyle(
          color: AppTheme.textCream,
          fontSize: 20,
          fontWeight: FontWeight.w800,
          height: 1.25,
        ),
      ),
      if (widget.subtitle != null) ...[
        const SizedBox(height: 6),
        Text(
          widget.subtitle!,
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.75),
            fontSize: 13,
            height: 1.35,
          ),
        ),
      ],
      const SizedBox(height: 20),
      // Google leads here, phone follows (2026-10-26: red-team flagged the
      // mandatory SMS wait as a drop-off risk for ad traffic that just spent
      // several minutes on the intake wizard). Phone stays fully available
      // for users without a Google account — nothing is removed, just
      // reordered.
      if (_offersGoogle) ...[
        buildGoogleSignInButton(enabled: !_busy),
        const SizedBox(height: 14),
        Row(
          children: [
            Expanded(
              child: Divider(color: AppTheme.textCream.withValues(alpha: 0.15)),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10),
              child: Text(
                'veya telefon numarasıyla',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.55),
                  fontSize: 12,
                ),
              ),
            ),
            Expanded(
              child: Divider(color: AppTheme.textCream.withValues(alpha: 0.15)),
            ),
          ],
        ),
        const SizedBox(height: 14),
      ],
      Container(
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: AppTheme.textCream.withValues(alpha: 0.12)),
        ),
        child: IntlPhoneField(
          controller: _phoneController,
          enabled: !_busy,
          style: TextStyle(color: AppTheme.textCream, fontSize: 16),
          dropdownTextStyle: TextStyle(color: AppTheme.textCream),
          decoration: const InputDecoration(
            border: InputBorder.none,
            enabledBorder: InputBorder.none,
            focusedBorder: InputBorder.none,
            contentPadding: EdgeInsets.symmetric(vertical: 16, horizontal: 4),
            counterText: '',
            hintText: '5XX XXX XX XX',
          ),
          initialCountryCode: 'TR',
          languageCode: 'tr',
          disableLengthCheck: false,
          showCountryFlag: true,
          onChanged: (phone) => _completePhoneNumber = phone.completeNumber,
        ),
      ),
      if (_error != null) ...[
        const SizedBox(height: 10),
        Text(
          _error!,
          style: const TextStyle(color: Color(0xFFE57373), fontSize: 13),
        ),
      ],
      const SizedBox(height: 18),
      SizedBox(
        height: 52,
        child: ElevatedButton(
          onPressed: _busy ? null : _sendCode,
          style: ElevatedButton.styleFrom(
            backgroundColor: AppTheme.accentMustard,
            foregroundColor: AppTheme.backgroundOlive,
            disabledBackgroundColor: AppTheme.accentMustard.withValues(
              alpha: 0.35,
            ),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
            ),
          ),
          child: _busy
              ? const SizedBox(
                  height: 22,
                  width: 22,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Text(
                  'Kod Gönder',
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
                ),
        ),
      ),
    ];
  }

  List<Widget> _buildOtpStep() {
    return [
      Row(
        children: [
          IconButton(
            onPressed: _busy
                ? null
                : () => setState(() {
                    _codeSent = false;
                    _timer?.cancel();
                    for (final c in _digitControllers) {
                      c.clear();
                    }
                  }),
            icon: Icon(Icons.arrow_back, color: AppTheme.textCream),
            padding: EdgeInsets.zero,
            constraints: const BoxConstraints(),
          ),
        ],
      ),
      const SizedBox(height: 4),
      Text(
        'Son bir adım kaldı',
        style: TextStyle(
          color: AppTheme.textCream,
          fontSize: 20,
          fontWeight: FontWeight.w800,
        ),
      ),
      const SizedBox(height: 6),
      Text(
        '$_maskedPhone numaralı telefonunuza gönderdiğimiz 6 haneli kodu girin.',
        style: TextStyle(
          color: AppTheme.textCream.withValues(alpha: 0.75),
          fontSize: 13,
          height: 1.35,
        ),
      ),
      const SizedBox(height: 20),
      Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            'Doğrulama Kodu',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.85),
              fontSize: 13,
              fontWeight: FontWeight.w600,
            ),
          ),
          if (_secondsLeft > 0)
            Row(
              children: [
                Icon(
                  Icons.access_time,
                  size: 15,
                  color: AppTheme.accentMustard,
                ),
                const SizedBox(width: 4),
                Text(
                  _timerText,
                  style: TextStyle(
                    color: AppTheme.accentMustard,
                    fontWeight: FontWeight.w700,
                    fontSize: 13,
                  ),
                ),
              ],
            )
          else
            TextButton(
              onPressed: _busy ? null : _sendCode,
              style: TextButton.styleFrom(
                padding: EdgeInsets.zero,
                minimumSize: const Size(0, 0),
              ),
              child: Text(
                'Kodu tekrar gönder',
                style: TextStyle(
                  color: AppTheme.accentMustard,
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
        ],
      ),
      const SizedBox(height: 10),
      Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: List.generate(6, (i) => _digitBox(i)),
      ),
      if (_error != null) ...[
        const SizedBox(height: 12),
        Text(
          _error!,
          style: const TextStyle(color: Color(0xFFE57373), fontSize: 13),
        ),
      ],
      const SizedBox(height: 20),
      SizedBox(
        height: 52,
        child: ElevatedButton(
          onPressed: _busy ? null : _verify,
          style: ElevatedButton.styleFrom(
            backgroundColor: AppTheme.accentMustard,
            foregroundColor: AppTheme.backgroundOlive,
            disabledBackgroundColor: AppTheme.accentMustard.withValues(
              alpha: 0.35,
            ),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
            ),
          ),
          child: _busy
              ? const SizedBox(
                  height: 22,
                  width: 22,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Text(
                  'Onayla',
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
                ),
        ),
      ),
    ];
  }

  Widget _digitBox(int index) {
    return SizedBox(
      width: 44,
      height: 54,
      child: TextField(
        controller: _digitControllers[index],
        focusNode: _digitFocusNodes[index],
        enabled: !_busy,
        textAlign: TextAlign.center,
        keyboardType: TextInputType.number,
        maxLength: 1,
        style: TextStyle(
          color: AppTheme.textCream,
          fontSize: 20,
          fontWeight: FontWeight.w700,
        ),
        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
        decoration: InputDecoration(
          counterText: '',
          filled: true,
          fillColor: AppTheme.surfaceOlive,
          contentPadding: EdgeInsets.zero,
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: BorderSide(
              color: AppTheme.textCream.withValues(alpha: 0.12),
            ),
          ),
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: BorderSide(
              color: AppTheme.textCream.withValues(alpha: 0.12),
            ),
          ),
          focusedBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: BorderSide(color: AppTheme.accentMustard, width: 2),
          ),
        ),
        onChanged: (v) => _onDigitChanged(index, v),
      ),
    );
  }
}
