import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/firebase/auth_session_cleanup.dart';
import '../core/shell/android_app_promo_banner.dart';
import '../core/legal/release/legal_release_acceptance_service.dart';
import '../core/legal/release/legal_release_document.dart';
import '../core/legal/release/legal_release_registry.dart';
import '../core/routing/post_auth_navigation.dart';
import '../core/theme/app_theme.dart';
import '../core/users/real_name_validation.dart';
import '../models/user_model.dart';
import '../services/auth_service.dart';
import '../services/provider_quick_lead_service.dart';
import '../widgets/auth/phone_verification_sheet.dart';
import '../widgets/legal/registration_legal_consent_section.dart';
import 'register_screen.dart';

/// Usta quick sign-up (2026-10-03): name, phone and (since 2026-12-10) e-mail,
/// then one SMS code - no password. The backend (verifyPhoneOtp, role
/// 'provider') opens/returns the usta account for the verified phone; the
/// e-mail lets Google sign-in reach the same account later. From there the
/// existing flow takes over unchanged:
/// provider interview (uzmanlık + bölge) -> "Profilini tamamla" / documents ->
/// staff approval. Approval is never granted here.
class ProviderQuickSignupScreen extends ConsumerStatefulWidget {
  const ProviderQuickSignupScreen({
    super.key,
    this.initialPhone,
    this.initialName,
    this.initialEmail,
  });

  /// The number the usta applied with (any format; last 10 digits are used).
  final String? initialPhone;
  final String? initialName;
  final String? initialEmail;

  @override
  ConsumerState<ProviderQuickSignupScreen> createState() =>
      _ProviderQuickSignupScreenState();
}

class _ProviderQuickSignupScreenState
    extends ConsumerState<ProviderQuickSignupScreen> {
  final _nameController = TextEditingController();
  final _phoneController = TextEditingController();
  final _emailController = TextEditingController();
  bool _platformTermsAccepted = false;
  bool _marketingConsent = false;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _nameController.text = (widget.initialName ?? '').trim();
    _emailController.text = (widget.initialEmail ?? '').trim();
    final digits = (widget.initialPhone ?? '').replaceAll(
      RegExp(r'[^0-9]'),
      '',
    );
    if (digits.length >= 10) {
      _phoneController.text = digits.substring(digits.length - 10);
    }
  }

  @override
  void dispose() {
    _nameController.dispose();
    _phoneController.dispose();
    _emailController.dispose();
    super.dispose();
  }

  /// National 10-digit number (5XX XXX XX XX), tolerating a leading 0 / +90.
  String get _nationalPhone {
    final digits = _phoneController.text.replaceAll(RegExp(r'[^0-9]'), '');
    return digits.length > 10 ? digits.substring(digits.length - 10) : digits;
  }

  Future<void> _start() async {
    final name = RealNameValidation.tidy(_nameController.text.trim());
    final nameError = RealNameValidation.validateFullName(name);
    if (nameError != null) {
      setState(() => _error = nameError);
      return;
    }
    final phone = _nationalPhone;
    if (phone.length != 10 || !phone.startsWith('5')) {
      setState(() => _error = 'Geçerli bir cep telefonu numarası yazın.');
      return;
    }
    final email = _emailController.text.trim();
    if (!isValidSignupEmail(email)) {
      setState(() => _error = 'Geçerli bir e-posta adresi girin.');
      return;
    }
    if (!_platformTermsAccepted) {
      setState(
        () => _error =
            'Devam etmek için Platform Kullanıcı Sözleşmesi’ni kabul edin.',
      );
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final verified = await PhoneVerificationSheet.show(
      context,
      title: 'Telefonunuzu doğrulayın',
      subtitle: 'SMS kodunu girince hesabınız hazır.',
      role: 'provider',
      displayName: name,
      email: email,
      initialPhone: phone,
      autoSend: true,
    );
    if (!mounted) return;
    if (!verified) {
      setState(() => _busy = false);
      return;
    }
    try {
      final uid = FirebaseAuth.instance.currentUser?.uid;
      if (uid == null) throw StateError('no session after phone verification');
      await _recordAcceptances(uid);
      final userModel = await _loadUser(uid);
      if (userModel == null) throw StateError('usta profile not found');
      if (!mounted) return;
      AuthSessionCleanup.beforeUidTransition(ref);
      await PostAuthNavigation.navigateAfterAuth(context, ref, userModel);
    } catch (e) {
      debugPrint('[ProviderQuickSignup] post-verification failed: $e');
      if (!mounted) return;
      setState(
        () => _error =
            'Hesabınız açıldı ama devam edilemedi. Lütfen sayfayı yenileyip giriş yapın.',
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<UserModel?> _loadUser(String uid) async {
    final service = AuthService();
    final first = await service.getUserById(uid);
    if (first != null) return first;
    // The account was just written server-side; allow one short retry.
    await Future<void>.delayed(const Duration(milliseconds: 700));
    return service.getUserById(uid);
  }

  Future<void> _recordAcceptances(String uid) async {
    final service = LegalReleaseAcceptanceService();
    final platform = LegalReleaseRegistry.byDocumentType(
      LegalReleaseDocumentType.platformUserAgreement,
    );
    if (platform != null) {
      try {
        await service.recordAcceptance(
          userId: uid,
          role: 'provider',
          document: platform,
          accepted: true,
        );
      } catch (_) {
        /* hesap açıldı; kabul kaydı çalışma alanı kapısında yeniden istenir */
      }
    }
    if (_marketingConsent) {
      final marketing = LegalReleaseRegistry.byDocumentType(
        LegalReleaseDocumentType.commercialCommunicationConsent,
      );
      if (marketing != null) {
        try {
          await service.recordAcceptance(
            userId: uid,
            role: 'provider',
            document: marketing,
            accepted: true,
          );
        } catch (_) {}
      }
    }
  }

  InputDecoration _decoration(String hint) => InputDecoration(
    hintText: hint,
    hintStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.4)),
    filled: true,
    fillColor: AppTheme.surfaceOlive,
    contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 18),
    border: OutlineInputBorder(
      borderRadius: BorderRadius.circular(14),
      borderSide: BorderSide(color: AppTheme.textCream.withValues(alpha: 0.15)),
    ),
    enabledBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(14),
      borderSide: BorderSide(color: AppTheme.textCream.withValues(alpha: 0.15)),
    ),
    focusedBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(14),
      borderSide: BorderSide(color: AppTheme.accentMustard, width: 2),
    ),
  );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        foregroundColor: AppTheme.textCream,
      ),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const AndroidAppPromoBanner(
                    message:
                        "Yeni işlerden anında haberdar olmak için Cleanza Usta'yı Android'e indir.",
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'Usta hesabınızı oluşturun',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 24,
                      fontWeight: FontWeight.w800,
                      height: 1.25,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Text(
                    'Telefonunuza gelen SMS koduyla hesabınız hazır olur.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.8),
                      fontSize: 15,
                      height: 1.45,
                    ),
                  ),
                  const SizedBox(height: 24),
                  Text(
                    'Ad Soyad',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.85),
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _nameController,
                    enabled: !_busy,
                    textCapitalization: TextCapitalization.words,
                    autofillHints: const [AutofillHints.name],
                    style: TextStyle(color: AppTheme.textCream, fontSize: 18),
                    decoration: _decoration('Örn: Mehmet Yılmaz'),
                  ),
                  const SizedBox(height: 16),
                  Text(
                    'Telefon Numaranız',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.85),
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Container(
                        height: 58,
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: AppTheme.surfaceOlive,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: AppTheme.textCream.withValues(alpha: 0.15),
                          ),
                        ),
                        child: Text(
                          '+90',
                          style: TextStyle(
                            color: AppTheme.textCream,
                            fontSize: 18,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: _phoneController,
                          enabled: !_busy,
                          keyboardType: TextInputType.phone,
                          autofillHints: const [AutofillHints.telephoneNumber],
                          inputFormatters: [
                            FilteringTextInputFormatter.digitsOnly,
                            LengthLimitingTextInputFormatter(11),
                          ],
                          style: TextStyle(
                            color: AppTheme.textCream,
                            fontSize: 18,
                            letterSpacing: 0.5,
                          ),
                          decoration: _decoration('5XX XXX XX XX'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Text(
                    'E-posta Adresiniz',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.85),
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    key: const ValueKey('provider_signup_email'),
                    controller: _emailController,
                    enabled: !_busy,
                    keyboardType: TextInputType.emailAddress,
                    autocorrect: false,
                    autofillHints: const [AutofillHints.email],
                    style: TextStyle(color: AppTheme.textCream, fontSize: 18),
                    decoration: _decoration('ornek@gmail.com'),
                  ),
                  const SizedBox(height: 18),
                  RegistrationLegalConsentSection(
                    platformTermsAccepted: _platformTermsAccepted,
                    marketingConsent: _marketingConsent,
                    onPlatformTermsChanged: (v) =>
                        setState(() => _platformTermsAccepted = v),
                    onMarketingConsentChanged: (v) =>
                        setState(() => _marketingConsent = v),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      _error!,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Color(0xFFE57373),
                        fontSize: 14,
                      ),
                    ),
                  ],
                  const SizedBox(height: 18),
                  SizedBox(
                    height: 58,
                    child: ElevatedButton(
                      onPressed: _busy ? null : _start,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.accentMustard,
                        foregroundColor: Colors.black,
                        disabledBackgroundColor: AppTheme.accentMustard
                            .withValues(alpha: 0.35),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      child: _busy
                          ? const SizedBox(
                              height: 24,
                              width: 24,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Text(
                              'SMS kodu gönder',
                              style: TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 18,
                              ),
                            ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  // Discovery operators still choose their working mode in the
                  // full registration wizard.
                  TextButton(
                    onPressed: _busy
                        ? null
                        : () => Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) => const RegisterScreen(
                                userType: 'provider',
                                preferDiscoveryOperator: true,
                              ),
                            ),
                          ),
                    child: Text(
                      'Keşif operatörü olarak kayıt olmak istiyorum',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.6),
                        fontSize: 13,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
