import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'dart:async';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:intl_phone_field/intl_phone_field.dart';
import '../core/routing/post_auth_navigation.dart';
import '../core/auth/google_sign_in_button.dart';
import '../core/auth/google_sign_in_lifecycle.dart';
import '../core/crm/staff_authority_service.dart';
import '../core/firebase/auth_session_cleanup.dart';
import '../core/legal/legal_acceptance_matrix.dart';
import '../core/legal/legal_action_gate.dart';
import '../core/legal/legal_public_policy_links.dart';
import '../models/user_model.dart';
import 'login_screen.dart';
import '../features/auth/controller/auth_provider.dart';
import '../core/theme/app_theme.dart';
import '../utils/feedback_utils.dart';
import '../core/utils/validation_utils.dart';

class RegisterScreen extends ConsumerStatefulWidget {
  final String?
  userType; // 'customer' veya 'provider' - null ise seçim yapılacak

  const RegisterScreen({super.key, this.userType});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  // Form verilerini tutacak kontrolcüler
  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _phoneController = TextEditingController();
  final _formKey = GlobalKey<FormState>();

  bool _isPasswordVisible = false;
  bool _isLoading = false;
  String? _selectedUserType; // Kullanıcı tipi seçimi

  final List<String> _allowedEmailDomains = const [
    'gmail.com',
    'hotmail.com',
    'outlook.com',
    'yahoo.com',
    'icloud.com',
  ];
  String? _verificationId;
  PhoneAuthCredential? _phoneCredential;
  bool _isVerifyingPhone = false;
  bool _isOtpDialogOpen = false;
  String _completePhoneNumber = ''; // E.164 formatında tam numara
  StreamSubscription<GoogleSignInAccount>? _googleAccountSubscription;
  StreamSubscription<Object>? _googleErrorSubscription;

  @override
  void initState() {
    super.initState();
    _selectedUserType = widget.userType; // Eğer role_selection'dan geliyorsa
    unawaited(_initializeGoogleSignIn());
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

  @override
  void dispose() {
    unawaited(_googleAccountSubscription?.cancel());
    unawaited(_googleErrorSubscription?.cancel());
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _phoneController.dispose();
    super.dispose();
  }

  Future<bool> _startPhoneVerification(String phone) async {
    if (_isVerifyingPhone) return false;
    setState(() => _isVerifyingPhone = true);
    final completer = Completer<bool>();

    await FirebaseAuth.instance.verifyPhoneNumber(
      phoneNumber: phone,
      verificationCompleted: (credential) async {
        _phoneCredential = credential;
        if (!completer.isCompleted) completer.complete(true);
        setState(() => _isVerifyingPhone = false);
      },
      verificationFailed: (e) {
        showThemedSnackBar(
          context,
          'Telefon doğrulama başarısız: ${e.message}',
          type: FeedbackType.error,
        );
        if (!completer.isCompleted) completer.complete(false);
        setState(() => _isVerifyingPhone = false);
      },
      codeSent: (verificationId, _) async {
        _verificationId = verificationId;
        if (!_isOtpDialogOpen) {
          _isOtpDialogOpen = true;
          final result = await _showOtpDialog();
          _isOtpDialogOpen = false;
          completer.complete(result);
        }
        setState(() => _isVerifyingPhone = false);
      },
      codeAutoRetrievalTimeout: (verificationId) {
        _verificationId = verificationId;
        setState(() => _isVerifyingPhone = false);
      },
      timeout: const Duration(seconds: 60),
    );

    return completer.future;
  }

  Future<bool> _showOtpDialog() async {
    final controller = TextEditingController();
    final result = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (context) {
        final colorScheme = Theme.of(context).colorScheme;
        return AlertDialog(
          backgroundColor: colorScheme.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
          ),
          title: Text(
            "Telefon Doğrulama",
            style: TextStyle(
              color: colorScheme.onSurface,
              fontWeight: FontWeight.bold,
            ),
          ),
          content: TextField(
            controller: controller,
            keyboardType: TextInputType.number,
            style: TextStyle(color: colorScheme.onSurface),
            decoration: InputDecoration(
              labelText: "SMS Kodu",
              labelStyle: TextStyle(
                color: colorScheme.onSurface.withOpacity(0.7),
              ),
              filled: true,
              fillColor: colorScheme.surface,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
                borderSide: BorderSide(
                  color: colorScheme.onSurface.withOpacity(0.25),
                ),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: const BorderRadius.all(Radius.circular(12)),
                borderSide: BorderSide(
                  color: AppTheme.accentMustard,
                  width: 1.5,
                ),
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text("İptal"),
            ),
            ElevatedButton(
              onPressed: () async {
                if (_verificationId == null || controller.text.trim().isEmpty) {
                  showThemedSnackBar(
                    context,
                    "Kod giriniz",
                    type: FeedbackType.error,
                  );
                  return;
                }
                try {
                  final credential = PhoneAuthProvider.credential(
                    verificationId: _verificationId!,
                    smsCode: controller.text.trim(),
                  );
                  _phoneCredential = credential;
                  if (mounted) Navigator.pop(context, true);
                } catch (e) {
                  showThemedSnackBar(
                    context,
                    "Kod hatalı: $e",
                    type: FeedbackType.error,
                  );
                }
              },
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: AppTheme.textCream,
              ),
              child: const Text("Onayla"),
            ),
          ],
        );
      },
    );
    return result ?? false;
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;

    // DÜZELTİLEN KISIM: Buton stili artık silik değil, net!
    final socialButtonStyle = OutlinedButton.styleFrom(
      padding: EdgeInsets.symmetric(vertical: 16),
      side: BorderSide(color: colorScheme.outline, width: 1.2),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      backgroundColor: colorScheme.surface,
      foregroundColor: AppTheme.textCream,
    );

    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: AppBar(
        title: Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Text("KAYIT OL"),
        ),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios_new),
          onPressed: () => Navigator.pop(context),
        ),
      ),
      body: SafeArea(
        child: Form(
          key: _formKey,
          child: SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(24.w, 20.w, 24.w, 24.w),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SizedBox(height: 8.h),

                Text(
                  "Aramıza Katılın",
                  style: textTheme.headlineSmall?.copyWith(
                    color: colorScheme.onBackground,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                SizedBox(height: 8.h),
                Text(
                  "Platformumuz üzerinden bağımsız uzmanlarla eşleş.",
                  style: textTheme.bodyMedium?.copyWith(
                    color: colorScheme.onBackground.withOpacity(0.8),
                  ),
                ),
                SizedBox(height: 24.h),

                // --- KULLANICI TİPİ SEÇİMİ (Eğer gelmediyse) ---
                if (_selectedUserType == null) ...[
                  Text(
                    "Hesap Türü Seçin",
                    style: textTheme.titleMedium?.copyWith(
                      color: colorScheme.onBackground,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  SizedBox(height: 12.h),
                  Row(
                    children: [
                      Expanded(
                        child: _buildUserTypeChip(
                          label: 'Müşteri',
                          value: 'customer',
                          colorScheme: colorScheme,
                        ),
                      ),
                      SizedBox(width: 12.w),
                      Expanded(
                        child: _buildUserTypeChip(
                          label: 'Usta',
                          value: 'provider',
                          colorScheme: colorScheme,
                        ),
                      ),
                    ],
                  ),
                  SizedBox(height: 24.h),
                ],

                // --- FORM ALANLARI ---
                _buildTextField(
                  controller: _nameController,
                  label: "Ad Soyad",
                  icon: Icons.person_outline,
                  colorScheme: colorScheme,
                  validator: ValidationUtils.validateName,
                ),
                SizedBox(height: 16.h),

                _buildTextField(
                  controller: _emailController,
                  label: "E-posta Adresi",
                  icon: Icons.email_outlined,
                  keyboardType: TextInputType.emailAddress,
                  colorScheme: colorScheme,
                  validator: ValidationUtils.validateEmail,
                ),
                SizedBox(height: 16.h),

                // Bayraklı Ülke Kodu Seçici Telefon Alanı
                IntlPhoneField(
                  controller: _phoneController,
                  validator: (phone) =>
                      ValidationUtils.validatePhone(phone?.number),
                  decoration: InputDecoration(
                    labelText: 'Telefon Numarası',
                    labelStyle: TextStyle(
                      color: colorScheme.onSurface.withOpacity(0.75),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderSide: BorderSide(
                        color: colorScheme.onSurface.withOpacity(0.3),
                      ),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    focusedBorder: OutlineInputBorder(
                      borderSide: BorderSide(
                        color: AppTheme.accentMustard,
                        width: 2,
                      ),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    filled: true,
                    fillColor: colorScheme.surface,
                    counterText: '',
                  ),
                  style: TextStyle(color: colorScheme.onSurface),
                  dropdownTextStyle: TextStyle(color: colorScheme.onSurface),
                  initialCountryCode: 'TR',
                  languageCode: 'tr',
                  disableLengthCheck: false,
                  showCountryFlag: true,
                  showDropdownIcon: true,
                  dropdownIcon: Icon(
                    Icons.arrow_drop_down,
                    color: colorScheme.onSurface,
                  ),
                  flagsButtonPadding: const EdgeInsets.only(left: 12),
                  onChanged: (phone) {
                    _completePhoneNumber = phone.completeNumber;
                  },
                  onCountryChanged: (country) {
                    debugPrint(
                      'Ülke değişti: ${country.name} (+${country.dialCode})',
                    );
                  },
                ),
                SizedBox(height: 16.h),

                TextFormField(
                  controller: _passwordController,
                  obscureText: !_isPasswordVisible,
                  style: TextStyle(color: colorScheme.onSurface),
                  validator: ValidationUtils.validatePassword,
                  decoration: InputDecoration(
                    labelText: "Şifre",
                    labelStyle: TextStyle(
                      color: colorScheme.onSurface.withOpacity(0.7),
                    ),
                    prefixIcon: Icon(
                      Icons.lock_outline,
                      color: colorScheme.onSurface,
                    ),
                    suffixIcon: IconButton(
                      icon: Icon(
                        _isPasswordVisible
                            ? Icons.visibility_outlined
                            : Icons.visibility_off_outlined,
                        color: colorScheme.onSurface,
                      ),
                      onPressed: () {
                        setState(() {
                          _isPasswordVisible = !_isPasswordVisible;
                        });
                      },
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderSide: BorderSide(
                        color: colorScheme.outline.withOpacity(0.5),
                      ),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    focusedBorder: OutlineInputBorder(
                      borderSide: BorderSide(
                        color: colorScheme.primary,
                        width: 2,
                      ),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    filled: true,
                    fillColor: colorScheme.surface,
                  ),
                ),

                SizedBox(height: 24.h),

                // --- KAYIT OL BUTONU ---
                ElevatedButton(
                  onPressed: _isLoading || _selectedUserType == null
                      ? null
                      : _handleRegister,
                  style: ElevatedButton.styleFrom(
                    padding: EdgeInsets.symmetric(vertical: 18),
                    elevation: 4,
                    shadowColor: colorScheme.primary.withOpacity(0.4),
                  ),
                  child: _isLoading
                      ? const SizedBox(
                          height: 20,
                          width: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            valueColor: AlwaysStoppedAnimation<Color>(
                              AppTheme.textCream,
                            ),
                          ),
                        )
                      : const Text("HESAP OLUŞTUR"),
                ),

                SizedBox(height: 24.h),

                // --- VEYA AYRACI ---
                Row(
                  children: [
                    Expanded(
                      child: Divider(
                        color: colorScheme.primary.withOpacity(0.2),
                      ),
                    ),
                    Padding(
                      padding: EdgeInsets.symmetric(horizontal: 16),
                      child: Text(
                        "veya",
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                    Expanded(
                      child: Divider(
                        color: colorScheme.primary.withOpacity(0.2),
                      ),
                    ),
                  ],
                ),

                SizedBox(height: 24.h),

                // --- SOSYAL GİRİŞ BUTONLARI ---
                Row(
                  children: [
                    // Google Butonu
                    Expanded(
                      child: SizedBox(
                        height: 48,
                        child: Center(
                          child: buildGoogleSignInButton(
                            enabled: !_isLoading && _selectedUserType != null,
                          ),
                        ),
                      ),
                    ),

                    SizedBox(width: 16.w),

                    // Apple Butonu
                    Expanded(
                      child: OutlinedButton(
                        onPressed: _isLoading || _selectedUserType == null
                            ? null
                            : _handleAppleSignIn,
                        style: socialButtonStyle,
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(
                              Icons.apple,
                              size: 24,
                              color: AppTheme.textCream,
                            ),
                            SizedBox(width: 8.w),
                            Text(
                              "Apple",
                              style: TextStyle(
                                color: AppTheme.textCream,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),

                SizedBox(height: 16.h),
                const LegalPublicPolicyLinks(),
                SizedBox(height: 16.h),

                // Giriş Yap Linki (doğrudan ilgili login ekranına gider)
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Text(
                      "Zaten hesabınız var mı?",
                      style: TextStyle(color: AppTheme.textCream),
                    ),
                    TextButton(
                      onPressed: () {
                        final userTypeForLogin =
                            _selectedUserType ?? widget.userType ?? 'customer';
                        Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) =>
                                LoginScreen(userType: userTypeForLogin),
                          ),
                        );
                      },
                      child: const Text(
                        "Giriş Yap",
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                  ],
                ),
                SizedBox(height: 20.h),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildUserTypeChip({
    required String label,
    required String value,
    required ColorScheme colorScheme,
  }) {
    final isSelected = _selectedUserType == value;
    return InkWell(
      onTap: () => setState(() => _selectedUserType = value),
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: EdgeInsets.symmetric(vertical: 16, horizontal: 12),
        decoration: BoxDecoration(
          color: isSelected ? colorScheme.primary : colorScheme.surface,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: isSelected
                ? colorScheme.primary
                : colorScheme.outline.withOpacity(0.5),
            width: 2,
          ),
        ),
        child: Text(
          label,
          textAlign: TextAlign.center,
          style: TextStyle(
            color: isSelected ? colorScheme.onPrimary : colorScheme.onSurface,
            fontWeight: FontWeight.bold,
          ),
        ),
      ),
    );
  }

  Future<void> _handleRegister() async {
    // Validasyon
    if (!_formKey.currentState!.validate()) {
      return;
    }

    if (_selectedUserType == null) {
      showThemedSnackBar(
        context,
        'Lütfen hesap türü seçin',
        type: FeedbackType.error,
      );
      return;
    }

    if (_phoneCredential == null) {
      final ok = await _startPhoneVerification(_completePhoneNumber);
      if (!ok || _phoneCredential == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Telefon doğrulaması tamamlanamadı')),
        );
        return;
      }
    }

    setState(() => _isLoading = true);

    try {
      final authController = ref.read(authControllerProvider);
      final userModel = await authController.signUp(
        email: _emailController.text.trim(),
        password: _passwordController.text,
        userType: _selectedUserType!,
        displayName: _nameController.text.trim(),
        phoneNumber: _phoneController.text.trim(),
        phoneCredential: _phoneCredential!,
      );

      if (userModel != null && mounted) {
        // E-posta doğrulama bekliyor - ana sayfaya gitmeden önce doğrulama gerekli
        await _showEmailVerificationPendingDialog();
      } else if (mounted) {
        showThemedSnackBar(
          context,
          'Kayıt başarısız. Lütfen tekrar deneyin',
          type: FeedbackType.error,
        );
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(context, e.toString(), type: FeedbackType.error);
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  Future<void> _navigateAfterAuth(UserModel userModel) async {
    if (!mounted) return;
    final authUser = FirebaseAuth.instance.currentUser;
    if (authUser == null || userModel.uid != authUser.uid) {
      throw StateError('Authenticated profile could not be verified.');
    }
    final staffAuthority = await StaffAuthorityService.resolveCurrent(
      authUser: authUser,
    );
    if (staffAuthority?.canAccessCrm == true) {
      if (!mounted) return;
      await PostAuthNavigation.navigateAfterAuth(context, ref, userModel);
      return;
    }
    final allowed = await LegalActionGate.ensureAllowed(
      context,
      ref,
      actionKey: LegalProtectedAction.publicAccountCreate,
      personaRole: _selectedUserType ?? userModel.userType ?? 'customer',
      placeholderData: {
        'user.fullName': userModel.legalFullName,
        'customer.fullName': userModel.legalFullName,
        'provider.fullName': userModel.legalFullName,
      },
    );
    if (!allowed || !mounted) return;
    await PostAuthNavigation.navigateAfterAuth(context, ref, userModel);
  }

  Future<void> _completeGoogleSignIn(GoogleSignInAccount googleUser) async {
    if (!mounted || _isLoading || _selectedUserType == null) return;
    setState(() => _isLoading = true);
    try {
      final userModel = await ref
          .read(authControllerProvider)
          .completeGoogleSignIn(
            googleUser: googleUser,
            userType: _selectedUserType!,
          );
      if (userModel != null && mounted) {
        AuthSessionCleanup.beforeUidTransition(ref);
        await _navigateAfterAuth(userModel);
      }
    } catch (error) {
      if (!mounted) return;
      showThemedSnackBar(
        context,
        error.toString().replaceFirst('Exception: ', ''),
        type: FeedbackType.error,
      );
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  void _handleGoogleAuthenticationError(Object error) {
    if (!mounted || FirebaseAuth.instance.currentUser != null) return;
    showThemedSnackBar(
      context,
      'Google ile giriş tamamlanamadı. Lütfen tekrar deneyin.',
      type: FeedbackType.error,
    );
  }

  Future<void> _handleAppleSignIn() async {
    if (_selectedUserType == null) {
      showThemedSnackBar(
        context,
        'Lütfen hesap türü seçin',
        type: FeedbackType.error,
      );
      return;
    }

    setState(() => _isLoading = true);

    try {
      final authController = ref.read(authControllerProvider);
      final userModel = await authController.signInWithApple(
        userType: _selectedUserType!,
      );

      if (userModel != null && mounted) {
        await _navigateAfterAuth(userModel);
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          e.toString().replaceFirst('Exception: ', ''),
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  Future<void> _showEmailVerificationPendingDialog() async {
    final colorScheme = Theme.of(context).colorScheme;

    await showDialog(
      context: context,
      barrierDismissible: false,
      builder: (context) => AlertDialog(
        backgroundColor: colorScheme.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        title: Row(
          children: [
            Icon(Icons.email_outlined, color: AppTheme.accentMustard, size: 28),
            SizedBox(width: 12.w),
            Flexible(
              child: Text(
                "E-posta Doğrulama",
                style: TextStyle(
                  color: colorScheme.onSurface,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              "Hesabınızı aktifleştirmek için e-posta adresinize gönderilen doğrulama linkine tıklayın.",
              style: TextStyle(
                color: colorScheme.onSurface.withOpacity(0.85),
                height: 1.5,
              ),
            ),
            SizedBox(height: 16.h),
            Container(
              padding: EdgeInsets.all(12.w),
              decoration: BoxDecoration(
                color: AppTheme.accentMustard.withOpacity(0.1),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Row(
                children: [
                  Icon(
                    Icons.info_outline,
                    color: AppTheme.accentMustard,
                    size: 20,
                  ),
                  SizedBox(width: 8.w),
                  Expanded(
                    child: Text(
                      "E-postanızı doğrulamadan giriş yapamazsınız.",
                      style: TextStyle(
                        color: colorScheme.onSurface.withOpacity(0.9),
                        fontSize: 12,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () async {
              // Doğrulama mailini tekrar gönder
              final user = FirebaseAuth.instance.currentUser;
              if (user != null && !user.emailVerified) {
                await user.sendEmailVerification();
                showThemedSnackBar(
                  context,
                  "Doğrulama e-postası tekrar gönderildi",
                  type: FeedbackType.info,
                );
              }
            },
            child: const Text("Tekrar Gönder"),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.pop(context);
              // Çıkış yap ve login sayfasına yönlendir
              FirebaseAuth.instance.signOut();
              Navigator.pushAndRemoveUntil(
                context,
                MaterialPageRoute(
                  builder: (_) =>
                      LoginScreen(userType: _selectedUserType ?? 'customer'),
                ),
                (route) => false,
              );
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
              foregroundColor: AppTheme.textCream,
            ),
            child: const Text("Giriş Sayfasına Git"),
          ),
        ],
      ),
    );
  }

  Widget _buildTextField({
    required TextEditingController controller,
    required String label,
    required IconData icon,
    required ColorScheme colorScheme,
    TextInputType keyboardType = TextInputType.text,
    String? Function(String?)? validator,
  }) {
    return TextFormField(
      controller: controller,
      keyboardType: keyboardType,
      validator: validator,
      style: TextStyle(color: colorScheme.onSurface),
      decoration: InputDecoration(
        labelText: label,
        labelStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.75)),
        prefixIcon: Icon(icon, color: colorScheme.onSurface),
        enabledBorder: OutlineInputBorder(
          borderSide: BorderSide(color: colorScheme.onSurface.withOpacity(0.3)),
          borderRadius: BorderRadius.circular(12),
        ),
        focusedBorder: OutlineInputBorder(
          borderSide: BorderSide(color: AppTheme.accentMustard, width: 2),
          borderRadius: BorderRadius.circular(12),
        ),
        filled: true,
        fillColor: colorScheme.surface,
      ),
    );
  }
}
