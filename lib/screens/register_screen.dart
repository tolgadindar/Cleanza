import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'dart:async';
import 'dart:io' show Platform;

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:intl_phone_field/intl_phone_field.dart';
import '../core/routing/post_auth_navigation.dart';
import '../core/constants/app_constants.dart';
import '../core/auth/google_sign_in_button.dart';
import '../core/auth/google_sign_in_lifecycle.dart';
import '../core/auth/post_google_signin_security_gate.dart';
import '../core/crm/staff_authority_service.dart';
import '../core/firebase/auth_session_cleanup.dart';
import '../core/legal/legal_acceptance_matrix.dart';
import '../core/legal/release/legal_release_acceptance_service.dart';
import '../core/legal/release/legal_release_document.dart';
import '../core/legal/release/legal_release_registry.dart';
import '../core/routing/app_routes.dart';
import '../services/phone_otp_service.dart';
import '../widgets/legal/registration_legal_consent_section.dart';
import '../models/user_model.dart';
import 'login_screen.dart';
import '../features/auth/controller/auth_provider.dart';
import '../core/theme/app_theme.dart';
import '../utils/feedback_utils.dart';
import '../core/utils/validation_utils.dart';

class RegisterScreen extends ConsumerStatefulWidget {
  final String?
  userType; // 'customer' veya 'provider' - null ise seçim yapılacak
  final bool preferDiscoveryOperator;

  const RegisterScreen({
    super.key,
    this.userType,
    this.preferDiscoveryOperator = false,
  });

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
  final _phoneOtpService = PhoneOtpService();
  bool _phoneVerified = false;
  bool _isSendingOtp = false;
  String _completePhoneNumber = ''; // E.164 formatında tam numara
  StreamSubscription<GoogleSignInAccount>? _googleAccountSubscription;
  StreamSubscription<Object>? _googleErrorSubscription;
  var _platformTermsAccepted = false;
  var _marketingConsent = false;
  int _currentStep = 0;

  // Giriş kartı artık tek bir "Usta / Keşif Operatörü" seçeneği sunuyor
  // (ayrı kartlar kalabalık yaratıyordu) — hangi çalışma biçimi istendiği
  // burada, sihirbazın kendi adımında sorulur. 'both' seçilirse kullanıcı
  // aynı anda hem normal işlere teklif verebilir hem keşif işleri alabilir;
  // ikisi de aynı acceptsDiscoveryJobs bayrağını true yapar (bkz. auth_service).
  String _providerRoleChoice = 'usta'; // 'usta' | 'kesif' | 'both'

  /// Sihirbaz adımları — rol dışarıdan geldiyse ('role_selection_screen'
  /// üzerinden) rol adımı atlanır. Usta seçildiyse ek bir "çalışma biçimi"
  /// adımı eklenir (Usta / Keşif Operatörü / Her ikisi de).
  List<String> get _stepOrder => [
    if (widget.userType == null) 'role',
    if ((_selectedUserType ?? widget.userType) == 'provider') 'provider_role',
    'method',
    'identity',
    'phone',
    'password',
    'consent',
  ];

  @override
  void initState() {
    super.initState();
    _selectedUserType = widget.userType; // Eğer role_selection'dan geliyorsa
    _providerRoleChoice = widget.preferDiscoveryOperator ? 'kesif' : 'usta';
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

  // Netgsm SMS OTP — Firebase'in kendi phone-auth'u Türk operatörlerinde
  // güvenilir şekilde iletilmiyor, bu yüzden kayıt telefon doğrulaması
  // sunucu tarafı sendPhoneOtp/verifyPhoneOtp callable'ları üzerinden yapılır.
  Future<void> _sendOtpAndShowDialog() async {
    if (_isSendingOtp || _completePhoneNumber.trim().isEmpty) return;
    setState(() => _isSendingOtp = true);
    try {
      await _phoneOtpService.sendOtp(_completePhoneNumber);
      setState(() => _isSendingOtp = false);
      if (!mounted) return;
      final verified = await _showCustomOtpDialog();
      if (verified && mounted) {
        setState(() => _phoneVerified = true);
      }
    } catch (e) {
      setState(() => _isSendingOtp = false);
      if (!mounted) return;
      showThemedSnackBar(
        context,
        phoneOtpUserMessage(e),
        type: FeedbackType.error,
      );
    }
  }

  Future<bool> _showCustomOtpDialog() async {
    final controller = TextEditingController();
    bool verifying = false;
    final result = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (context) {
        final colorScheme = Theme.of(context).colorScheme;
        return StatefulBuilder(
          builder: (context, setDialogState) => AlertDialog(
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
              autofocus: true,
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
                onPressed: verifying
                    ? null
                    : () async {
                        if (controller.text.trim().isEmpty) {
                          showThemedSnackBar(
                            context,
                            "Kod giriniz",
                            type: FeedbackType.error,
                          );
                          return;
                        }
                        setDialogState(() => verifying = true);
                        try {
                          await _phoneOtpService.verifyOtp(
                            phoneE164: _completePhoneNumber,
                            code: controller.text.trim(),
                          );
                          if (context.mounted) Navigator.pop(context, true);
                        } catch (e) {
                          setDialogState(() => verifying = false);
                          if (context.mounted) {
                            showThemedSnackBar(
                              context,
                              "Kod hatalı: ${e.toString().replaceFirst('Exception: ', '')}",
                              type: FeedbackType.error,
                            );
                          }
                        }
                      },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.textCream,
                ),
                child: verifying
                    ? const SizedBox(
                        height: 18,
                        width: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Text("Onayla"),
              ),
            ],
          ),
        );
      },
    );
    return result ?? false;
  }

  void _goBack() {
    if (_currentStep == 0) {
      Navigator.pop(context);
      return;
    }
    setState(() => _currentStep--);
  }

  void _goNext() {
    // Sadece o an ekranda görünen alanları doğrular (Form yalnızca
    // güncel adımın alanlarını sarmalıyor).
    if (_formKey.currentState != null && !_formKey.currentState!.validate()) {
      return;
    }
    final order = _stepOrder;
    if (_currentStep >= order.length - 1) return;
    setState(() => _currentStep++);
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

    final order = _stepOrder;
    if (_currentStep >= order.length) _currentStep = order.length - 1;
    final step = order[_currentStep];
    final totalSteps = order.length;

    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: AppBar(
        title: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Image.asset(AppConstants.logoPath, height: 24, fit: BoxFit.contain),
            SizedBox(width: 10.w),
            Flexible(
              child: Text(
                "Adım ${_currentStep + 1}/$totalSteps",
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios_new),
          onPressed: _goBack,
        ),
      ),
      body: SafeArea(
        child: Column(
          children: [
            LinearProgressIndicator(
              value: (_currentStep + 1) / totalSteps,
              backgroundColor: colorScheme.surface,
              color: AppTheme.accentMustard,
              minHeight: 4,
            ),
            Expanded(
              child: Form(
                key: _formKey,
                child: SingleChildScrollView(
                  padding: EdgeInsets.fromLTRB(24.w, 24.w, 24.w, 24.w),
                  child: switch (step) {
                    'role' => _buildStepRole(colorScheme, textTheme),
                    'provider_role' => _buildStepProviderRole(
                      colorScheme,
                      textTheme,
                    ),
                    'method' => _buildStepMethod(
                      colorScheme,
                      textTheme,
                      socialButtonStyle,
                    ),
                    'identity' => _buildStepIdentity(colorScheme, textTheme),
                    'phone' => _buildStepPhone(colorScheme, textTheme),
                    'password' => _buildStepPassword(colorScheme, textTheme),
                    'consent' => _buildStepConsent(colorScheme, textTheme),
                    _ => const SizedBox.shrink(),
                  },
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildStepRole(ColorScheme colorScheme, TextTheme textTheme) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          "Aramıza Katılın",
          style: textTheme.headlineSmall?.copyWith(
            color: colorScheme.onBackground,
            fontWeight: FontWeight.bold,
          ),
        ),
        SizedBox(height: 8.h),
        Text(
          "Önce hesap türünüzü seçin.",
          style: textTheme.bodyMedium?.copyWith(
            color: colorScheme.onBackground.withOpacity(0.8),
          ),
        ),
        SizedBox(height: 24.h),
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
        SizedBox(height: 32.h),
        ElevatedButton(
          onPressed: _selectedUserType == null ? null : _goNext,
          style: ElevatedButton.styleFrom(
            padding: EdgeInsets.symmetric(vertical: 18),
          ),
          child: const Text("İleri"),
        ),
      ],
    );
  }

  Widget _buildStepProviderRole(ColorScheme colorScheme, TextTheme textTheme) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          "Nasıl çalışmak istersiniz?",
          style: textTheme.headlineSmall?.copyWith(
            color: colorScheme.onBackground,
            fontWeight: FontWeight.bold,
          ),
        ),
        SizedBox(height: 8.h),
        Text(
          "Bu tercihi daha sonra profilinizden de değiştirebilirsiniz.",
          style: textTheme.bodyMedium?.copyWith(
            color: colorScheme.onBackground.withOpacity(0.8),
          ),
        ),
        SizedBox(height: 24.h),
        _buildProviderRoleOption(
          colorScheme: colorScheme,
          value: 'usta',
          label: 'Usta',
          subtitle: 'İş ilanlarını görüntüleyin ve teklif verin.',
        ),
        SizedBox(height: 12.h),
        _buildProviderRoleOption(
          colorScheme: colorScheme,
          value: 'kesif',
          label: 'Keşif Operatörü',
          subtitle: 'Yerinde keşif işlerini görüntüleyin ve yönetin.',
        ),
        SizedBox(height: 12.h),
        _buildProviderRoleOption(
          colorScheme: colorScheme,
          value: 'both',
          label: 'Her ikisi de',
          subtitle: 'Hem normal işlere teklif verin hem keşif işleri alın.',
        ),
        SizedBox(height: 32.h),
        _buildNextBackRow(),
      ],
    );
  }

  Widget _buildProviderRoleOption({
    required ColorScheme colorScheme,
    required String value,
    required String label,
    required String subtitle,
  }) {
    final isSelected = _providerRoleChoice == value;
    return InkWell(
      onTap: () => setState(() => _providerRoleChoice = value),
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: EdgeInsets.symmetric(vertical: 16, horizontal: 16),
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
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label,
              style: TextStyle(
                color: isSelected
                    ? colorScheme.onPrimary
                    : colorScheme.onSurface,
                fontWeight: FontWeight.bold,
              ),
            ),
            SizedBox(height: 4.h),
            Text(
              subtitle,
              style: TextStyle(
                color:
                    (isSelected ? colorScheme.onPrimary : colorScheme.onSurface)
                        .withOpacity(0.8),
                fontSize: 12,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildStepMethod(
    ColorScheme colorScheme,
    TextTheme textTheme,
    ButtonStyle socialButtonStyle,
  ) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          "Nasıl kayıt olmak istersiniz?",
          style: textTheme.headlineSmall?.copyWith(
            color: colorScheme.onBackground,
            fontWeight: FontWeight.bold,
          ),
        ),
        SizedBox(height: 24.h),
        SizedBox(
          height: 48,
          child: buildGoogleSignInButton(enabled: !_isLoading),
        ),
        if (!kIsWeb && (Platform.isIOS || Platform.isMacOS)) ...[
          SizedBox(height: 16.h),
          SizedBox(
            height: 48,
            width: double.infinity,
            child: OutlinedButton(
              onPressed: _isLoading ? null : _handleAppleSignIn,
              style: socialButtonStyle,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(Icons.apple, size: 24, color: AppTheme.textCream),
                  SizedBox(width: 8.w),
                  Text(
                    'Apple ile devam et',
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
        SizedBox(height: 24.h),
        Row(
          children: [
            Expanded(
              child: Divider(color: colorScheme.primary.withOpacity(0.2)),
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
              child: Divider(color: colorScheme.primary.withOpacity(0.2)),
            ),
          ],
        ),
        SizedBox(height: 24.h),
        OutlinedButton(
          onPressed: _isLoading ? null : _goNext,
          style: socialButtonStyle,
          child: const Text("E-posta ile Kayıt Ol"),
        ),
        SizedBox(height: 8.h),
        _buildLoginLink(),
      ],
    );
  }

  Widget _buildStepIdentity(ColorScheme colorScheme, TextTheme textTheme) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          "Sizi nasıl tanıyalım?",
          style: textTheme.headlineSmall?.copyWith(
            color: colorScheme.onBackground,
            fontWeight: FontWeight.bold,
          ),
        ),
        SizedBox(height: 24.h),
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
        SizedBox(height: 32.h),
        _buildNextBackRow(),
      ],
    );
  }

  Widget _buildStepPhone(ColorScheme colorScheme, TextTheme textTheme) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          "Telefon numaranız",
          style: textTheme.headlineSmall?.copyWith(
            color: colorScheme.onBackground,
            fontWeight: FontWeight.bold,
          ),
        ),
        SizedBox(height: 8.h),
        Text(
          "Kayıt tamamlanmadan önce SMS ile doğrulanacak.",
          style: textTheme.bodyMedium?.copyWith(
            color: colorScheme.onBackground.withOpacity(0.8),
          ),
        ),
        SizedBox(height: 24.h),
        IntlPhoneField(
          controller: _phoneController,
          validator: (phone) => ValidationUtils.validatePhone(phone?.number),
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
              borderSide: BorderSide(color: AppTheme.accentMustard, width: 2),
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
            if (_completePhoneNumber != phone.completeNumber) {
              setState(() {
                _completePhoneNumber = phone.completeNumber;
                _phoneVerified = false;
              });
            }
          },
          onCountryChanged: (country) {
            debugPrint('Ülke değişti: ${country.name} (+${country.dialCode})');
          },
        ),
        SizedBox(height: 16.h),
        if (_phoneVerified)
          Row(
            children: [
              const Icon(Icons.check_circle, color: Colors.green, size: 20),
              SizedBox(width: 8.w),
              const Text(
                'Telefon doğrulandı',
                style: TextStyle(
                  color: Colors.green,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ],
          )
        else
          OutlinedButton(
            onPressed: _isSendingOtp ? null : _sendOtpAndShowDialog,
            child: _isSendingOtp
                ? const SizedBox(
                    height: 18,
                    width: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text('Doğrulama Kodu Gönder'),
          ),
        SizedBox(height: 32.h),
        Row(
          children: [
            Expanded(
              child: OutlinedButton(
                onPressed: _goBack,
                child: const Text("Geri"),
              ),
            ),
            SizedBox(width: 12.w),
            Expanded(
              child: ElevatedButton(
                onPressed: _phoneVerified ? _goNext : null,
                style: ElevatedButton.styleFrom(
                  padding: EdgeInsets.symmetric(vertical: 18),
                ),
                child: const Text("İleri"),
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildStepPassword(ColorScheme colorScheme, TextTheme textTheme) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          "Bir şifre belirleyin",
          style: textTheme.headlineSmall?.copyWith(
            color: colorScheme.onBackground,
            fontWeight: FontWeight.bold,
          ),
        ),
        SizedBox(height: 24.h),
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
            prefixIcon: Icon(Icons.lock_outline, color: colorScheme.onSurface),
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
              borderSide: BorderSide(color: colorScheme.primary, width: 2),
              borderRadius: BorderRadius.circular(12),
            ),
            filled: true,
            fillColor: colorScheme.surface,
          ),
        ),
        SizedBox(height: 32.h),
        _buildNextBackRow(),
      ],
    );
  }

  Widget _buildStepConsent(ColorScheme colorScheme, TextTheme textTheme) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          "Son adım",
          style: textTheme.headlineSmall?.copyWith(
            color: colorScheme.onBackground,
            fontWeight: FontWeight.bold,
          ),
        ),
        SizedBox(height: 16.h),
        RegistrationLegalConsentSection(
          platformTermsAccepted: _platformTermsAccepted,
          marketingConsent: _marketingConsent,
          onPlatformTermsChanged: (v) =>
              setState(() => _platformTermsAccepted = v),
          onMarketingConsentChanged: (v) =>
              setState(() => _marketingConsent = v),
        ),
        TextButton(
          onPressed: () =>
              Navigator.of(context).pushNamed(AppRoutes.legalRoute),
          child: Text(
            'Hukuki Metinler',
            style: TextStyle(color: AppTheme.accentMustard),
          ),
        ),
        SizedBox(height: 16.h),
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
              ? SizedBox(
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
        SizedBox(height: 8.h),
        TextButton(
          onPressed: _isLoading ? null : _goBack,
          child: const Text("Geri"),
        ),
        SizedBox(height: 8.h),
        _buildLoginLink(),
      ],
    );
  }

  Widget _buildNextBackRow() {
    return Row(
      children: [
        Expanded(
          child: OutlinedButton(onPressed: _goBack, child: const Text("Geri")),
        ),
        SizedBox(width: 12.w),
        Expanded(
          child: ElevatedButton(
            onPressed: _goNext,
            style: ElevatedButton.styleFrom(
              padding: EdgeInsets.symmetric(vertical: 18),
            ),
            child: const Text("İleri"),
          ),
        ),
      ],
    );
  }

  Widget _buildLoginLink() {
    return Row(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Text(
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
                builder: (_) => LoginScreen(userType: userTypeForLogin),
              ),
            );
          },
          child: Text(
            "Giriş Yap",
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.bold,
            ),
          ),
        ),
      ],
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

    if (!_platformTermsAccepted) {
      showThemedSnackBar(
        context,
        'Devam etmek için Platform Kullanıcı Sözleşmesi’ni kabul etmelisiniz.',
        type: FeedbackType.error,
      );
      return;
    }

    if (!_phoneVerified) {
      showThemedSnackBar(
        context,
        'Devam etmeden önce telefon numaranızı doğrulayın.',
        type: FeedbackType.error,
      );
      return;
    }

    setState(() => _isLoading = true);

    try {
      final authController = ref.read(authControllerProvider);
      final userModel = await authController.signUp(
        email: _emailController.text.trim(),
        password: _passwordController.text,
        userType: _selectedUserType!,
        displayName: _nameController.text.trim(),
        preferDiscoveryOperator:
            _selectedUserType == 'provider' &&
            (_providerRoleChoice == 'kesif' || _providerRoleChoice == 'both'),
        phoneNumber: _completePhoneNumber.isNotEmpty
            ? _completePhoneNumber
            : _phoneController.text.trim(),
      );

      if (userModel != null && mounted) {
        await _recordRegistrationLegalAcceptances(userModel.uid);
        // Telefon numarası bu ekranda zaten gerçek SMS OTP ile zorunlu
        // doğrulanmadan _handleRegister devam etmiyor (bkz. _phoneVerified
        // kontrolü yukarıda) — bizim için öncelikli doğrulama kanalı telefon
        // olduğundan e-posta linkine tıklanmasını beklemeden uygulamaya
        // devam ediyoruz; doğrulama e-postası zaten arka planda gönderildi.
        await _navigateAfterAuth(userModel);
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

  Future<void> _recordRegistrationLegalAcceptances(String uid) async {
    final service = LegalReleaseAcceptanceService();
    final role = _selectedUserType ?? 'customer';
    final platform = LegalReleaseRegistry.byDocumentType(
      LegalReleaseDocumentType.platformUserAgreement,
    );
    if (platform != null) {
      try {
        await service.recordAcceptance(
          userId: uid,
          role: role,
          document: platform,
          accepted: true,
        );
      } catch (_) {
        /* kayıt tamamlandı; kabul kanıtı sunucuda yeniden denenebilir */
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
            role: role,
            document: marketing,
            accepted: true,
          );
        } catch (_) {}
      }
    }
  }

  Future<void> _navigateAfterAuth(UserModel userModel) async {
    if (!mounted) return;
    final authUser = FirebaseAuth.instance.currentUser;
    if (authUser == null || userModel.uid != authUser.uid) {
      throw StateError('Authenticated profile could not be verified.');
    }

    final sameAccount = await ensurePostGoogleSignInSecurity(
      context: context,
      ref: ref,
      userModel: userModel,
    );
    if (!sameAccount || !mounted) return;

    final staffAuthority = await StaffAuthorityService.resolveCurrent(
      authUser: authUser,
    );
    if (staffAuthority?.canAccessCrm == true) {
      if (!mounted) return;
      await PostAuthNavigation.navigateAfterAuth(context, ref, userModel);
      return;
    }
    // No separate publicAccountCreate gate here anymore — this screen's own
    // compact RegistrationLegalConsentSection already collected the one
    // mandatory consent (platformUserAgreement, bridged into
    // platformMembershipAgreement — see legal_acceptance_lookup.dart) a
    // moment ago. Firing this gate again immediately meant a brand-new
    // signup hit a second full-screen contracts interstitial before ever
    // seeing the app, which was causing real drop-off. termsOfUse/
    // privacyPolicy now ride along on the single workspace-activation gate
    // that fires right after this (see legal_acceptance_matrix.dart).
    if (!mounted) return;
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
