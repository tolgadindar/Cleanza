import 'dart:async';
import 'dart:io' show Platform;

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_sign_in/google_sign_in.dart';
import '../core/auth/google_sign_in_button.dart';
import '../core/auth/google_sign_in_lifecycle.dart';
import '../core/auth/post_google_signin_security_gate.dart';
import '../core/routing/post_auth_navigation.dart';
import '../core/auth/app_mode.dart';
import '../core/constants/app_constants.dart';
import '../core/auth/auth_persistence.dart';
import '../core/auth/login_preferences.dart';
import '../core/crm/staff_authority_service.dart';
import '../core/firebase/auth_session_cleanup.dart';
import '../core/legal/legal_acceptance_matrix.dart';
import '../core/legal/legal_action_gate.dart';
import '../core/legal/legal_public_policy_links.dart';
import '../core/routing/app_routes.dart';
import '../core/test_accounts/test_account_constants.dart';
import '../core/theme/app_theme.dart';
import '../core/utils/validation_utils.dart';
import '../core/error/error_handler.dart';
import '../core/workspace/canonical_workspace.dart';
import '../models/user_model.dart';
import '../utils/feedback_utils.dart';
import '../services/phone_otp_service.dart';
import '../widgets/auth/phone_verification_sheet.dart';
import 'provider_quick_signup_screen.dart';
import 'register_screen.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';

class LoginScreen extends ConsumerStatefulWidget {
  /// Login entry workspace: customer | provider | corporate
  final String userType;
  final bool staffEntry;
  final bool preferDiscoveryOperator;

  /// Opens the SMS code sheet right away (the offer link).
  final bool startWithPhoneCode;

  const LoginScreen({
    super.key,
    required this.userType,
    this.staffEntry = false,
    this.preferDiscoveryOperator = false,
    this.startWithPhoneCode = false,
  });

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _formKey = GlobalKey<FormState>();
  bool _isPasswordVisible = false;
  bool _isLoading = false;
  bool _resetInFlight = false;
  bool _rememberMe = true;
  bool _prefsLoaded = false;
  StreamSubscription<GoogleSignInAccount>? _googleAccountSubscription;
  StreamSubscription<Object>? _googleErrorSubscription;

  @override
  void initState() {
    super.initState();
    _loadLoginPreferences();
    unawaited(_initializeGoogleSignIn());
    if (widget.startWithPhoneCode) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) unawaited(_handlePhoneLogin());
      });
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

  @override
  void dispose() {
    unawaited(_googleAccountSubscription?.cancel());
    unawaited(_googleErrorSubscription?.cancel());
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _loadLoginPreferences() async {
    final lastEmail = await LoginPreferences.lastSuccessfulEmail();
    final remember = await LoginPreferences.isRememberMeEnabled(
      emailHint: lastEmail ?? TestAccountConstants.superTestEmail,
    );
    if (!mounted) return;
    setState(() {
      _rememberMe = remember;
      if (lastEmail != null && lastEmail.isNotEmpty) {
        _emailController.text = lastEmail;
      }
      _prefsLoaded = true;
    });
  }

  CanonicalWorkspace get _workspace =>
      CanonicalWorkspaceX.tryParse(widget.userType) ??
      CanonicalWorkspace.customer;

  /// Auth backends still expect customer|provider; corporate uses customer profile.
  String get _authUserType =>
      _workspace == CanonicalWorkspace.provider ? 'provider' : 'customer';

  Future<void> _navigateAfterAuth(
    UserModel userModel, {
    bool requirePublicLegal = false,
  }) async {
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

    // Active staff accounts always land in the CRM, regardless of which
    // workspace tab (Müşteri/Usta/Kurumsal) they signed in from or which
    // sign-in method they used. This used to only run for the Google
    // sign-in path (requirePublicLegal:true) — a plain email/password
    // staff sign-in fell through to the generic workspace path below,
    // which sent staff-without-a-users-doc accounts to /customer-home.
    //
    // Deliberately navigating directly here (matching
    // StaffRouteGuard.redirectIfActiveStaff) rather than delegating to
    // PostAuthNavigation.navigateAfterAuth: that function's own
    // _navigateAfterAuthBody re-resolves routing with a hardcoded
    // "_customerStaffSkipped" staffResolution whenever there's no pending
    // CRM return route (a deliberate perf shortcut for the common
    // customer/provider case), which silently discards the canAccessCrm
    // result computed here and re-sends staff back to /customer-home.
    final staffAuthority = await StaffAuthorityService.resolveCurrent(
      authUser: authUser,
    );
    if (staffAuthority?.canAccessCrm == true) {
      if (!mounted) return;
      AppRoutes.replaceBrowserRoute(AppRoutes.crmDashboardRoute);
      Navigator.of(
        context,
      ).pushNamedAndRemoveUntil(AppRoutes.crmDashboardRoute, (_) => false);
      return;
    }

    ref.read(selectedAppModeProvider.notifier).state = _workspace.asAppUserMode;
    ref.read(activeWorkspaceProvider.notifier).state = _workspace;
    await WorkspaceAccess.persist(_workspace);
    if (!mounted) return;
    if (requirePublicLegal) {
      final allowed = await LegalActionGate.ensureAllowed(
        context,
        ref,
        actionKey: LegalProtectedAction.publicAccountCreate,
        personaRole: _authUserType,
        workspace: _workspace.name,
        placeholderData: {
          'user.fullName': userModel.legalFullName,
          'customer.fullName': userModel.legalFullName,
          'provider.fullName': userModel.legalFullName,
        },
      );
      if (!allowed || !mounted) return;
    }
    await PostAuthNavigation.navigateAfterAuth(
      context,
      ref,
      userModel,
      intendedWorkspace: _workspace,
    );
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;
    final workspace = _workspace;

    final socialButtonStyle = OutlinedButton.styleFrom(
      padding: EdgeInsets.symmetric(vertical: 16),
      side: BorderSide(color: colorScheme.outline, width: 1.2),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      backgroundColor: colorScheme.surface,
      foregroundColor: AppTheme.textCream,
    );

    return Scaffold(
      backgroundColor: colorScheme.surface,
      appBar: AppBar(
        title: Text(
          widget.staffEntry
              ? 'CLEANZA PERSONEL GİRİŞİ'
              : workspace.loginScreenTitleTr,
        ),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios_new),
          onPressed: () => Navigator.pop(context),
        ),
      ),

      body: SafeArea(
        child: AutofillGroup(
          child: Form(
            key: _formKey,
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24.0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const SizedBox(height: 20),

                  // --- LOGO KISMI (DÜZELTİLDİ) ---
                  Center(
                    child: Image.asset(
                      AppConstants.logoPath,
                      width: 160,
                      height: 160,
                      fit: BoxFit.contain, // Logoyu kutuya sığdırır, kesmez
                    ),
                  ),

                  // -------------------------------
                  const SizedBox(height: 24),
                  Text(
                    "Platformumuza tekrar hoş geldiniz",
                    textAlign: TextAlign.center,
                    style: textTheme.headlineSmall?.copyWith(
                      color: colorScheme.onSurface,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    widget.staffEntry
                        ? 'CRM alanına yalnızca yetkili Cleanza personel hesabınızla giriş yapın.'
                        : workspace.loginSubtitleTr,
                    textAlign: TextAlign.center,
                    style: textTheme.bodyMedium?.copyWith(
                      color: colorScheme.onSurface.withValues(alpha: 0.8),
                    ),
                  ),
                  const SizedBox(height: 24),

                  // --- E-posta Alanı ---
                  TextFormField(
                    key: const Key('login_email'),
                    controller: _emailController,
                    keyboardType: TextInputType.emailAddress,
                    autofillHints: const [
                      AutofillHints.username,
                      AutofillHints.email,
                    ],
                    textInputAction: TextInputAction.next,
                    style: TextStyle(color: colorScheme.onSurface),
                    validator: ValidationUtils.validateEmail,
                    decoration: InputDecoration(
                      labelText: "E-posta",
                      labelStyle: TextStyle(
                        color: colorScheme.onSurface.withValues(alpha: 0.7),
                      ),
                      prefixIcon: Icon(
                        Icons.email_outlined,
                        color: colorScheme.onSurface,
                      ),
                      enabledBorder: OutlineInputBorder(
                        borderSide: BorderSide(
                          color: colorScheme.outline.withValues(alpha: 0.5),
                        ),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      focusedBorder: OutlineInputBorder(
                        borderSide: BorderSide(
                          color: colorScheme.primary,
                          width: 2,
                        ),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      filled: true,
                      fillColor: colorScheme.surface,
                    ),
                  ),
                  const SizedBox(height: 16),

                  // --- Şifre Alanı ---
                  TextFormField(
                    key: const Key('login_password'),
                    controller: _passwordController,
                    obscureText: !_isPasswordVisible,
                    autofillHints: const [AutofillHints.password],
                    textInputAction: TextInputAction.done,
                    onFieldSubmitted: (_) => _handleLogin(),
                    style: TextStyle(color: colorScheme.onSurface),
                    validator: ValidationUtils.validatePassword,
                    decoration: InputDecoration(
                      labelText: "Şifre",
                      labelStyle: TextStyle(
                        color: colorScheme.onSurface.withValues(alpha: 0.7),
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
                        tooltip: _isPasswordVisible
                            ? 'Şifreyi Gizle'
                            : 'Şifreyi Göster',
                        onPressed: () => setState(
                          () => _isPasswordVisible = !_isPasswordVisible,
                        ),
                      ),
                      enabledBorder: OutlineInputBorder(
                        borderSide: BorderSide(
                          color: colorScheme.outline.withValues(alpha: 0.5),
                        ),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      focusedBorder: OutlineInputBorder(
                        borderSide: BorderSide(
                          color: colorScheme.primary,
                          width: 2,
                        ),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      filled: true,
                      fillColor: colorScheme.surface,
                    ),
                  ),

                  const SizedBox(height: 8),
                  CheckboxListTile(
                    value: _rememberMe,
                    onChanged: _isLoading || !_prefsLoaded
                        ? null
                        : (v) => setState(() => _rememberMe = v ?? false),
                    title: Text(
                      'Beni Hatırla',
                      style: TextStyle(color: AppTheme.textCream, fontSize: 14),
                    ),
                    controlAffinity: ListTileControlAffinity.leading,
                    contentPadding: EdgeInsets.zero,
                    activeColor: colorScheme.primary,
                  ),

                  Align(
                    alignment: Alignment.centerRight,
                    child: TextButton(
                      onPressed: _handleForgotPassword,
                      child: Text(
                        "Şifremi Unuttum?",
                        style: TextStyle(
                          color: colorScheme.primary.withValues(alpha: 0.7),
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),

                  const SizedBox(height: 24),

                  // --- GİRİŞ YAP BUTONU ---
                  ElevatedButton(
                    key: const Key('login_submit'),
                    onPressed: _isLoading ? null : _handleLogin,
                    style: ElevatedButton.styleFrom(
                      padding: EdgeInsets.symmetric(vertical: 18),
                      elevation: 4,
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
                        : const Text("GİRİŞ YAP"),
                  ),

                  const SizedBox(height: 24),

                  // --- "veya" Ayracı ---
                  Row(
                    children: [
                      Expanded(
                        child: Divider(
                          color: colorScheme.primary.withValues(alpha: 0.2),
                        ),
                      ),
                      Padding(
                        padding: EdgeInsets.symmetric(horizontal: 16),
                        child: Text(
                          "veya",
                          style: TextStyle(
                            color: colorScheme.primary.withValues(alpha: 0.5),
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ),
                      Expanded(
                        child: Divider(
                          color: colorScheme.primary.withValues(alpha: 0.2),
                        ),
                      ),
                    ],
                  ),

                  const SizedBox(height: 24),

                  // --- Sosyal Giriş ---
                  buildGoogleSignInButton(enabled: !_isLoading),
                  // A member who joined with an SMS code has no password.
                  if (!widget.staffEntry &&
                      widget.userType == 'customer') ...[
                    const SizedBox(height: 16),
                    SizedBox(
                      height: 48,
                      child: OutlinedButton.icon(
                        key: const Key('login_phone_code'),
                        onPressed: _isLoading ? null : _handlePhoneLogin,
                        style: socialButtonStyle,
                        icon: const Icon(Icons.sms_outlined, size: 22),
                        label: const Text(
                          'SMS koduyla giriş yap',
                          style: TextStyle(fontWeight: FontWeight.bold),
                        ),
                      ),
                    ),
                  ],
                  if (!kIsWeb && (Platform.isIOS || Platform.isMacOS)) ...[
                    const SizedBox(height: 16),
                    SizedBox(
                      height: 48,
                      width: double.infinity,
                      child: OutlinedButton(
                        onPressed: _isLoading ? null : _handleAppleSignIn,
                        style: socialButtonStyle,
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(
                              Icons.apple,
                              size: 24,
                              color: AppTheme.textCream,
                            ),
                            const SizedBox(width: 8),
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

                  const SizedBox(height: 32),

                  if (!widget.staffEntry)
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text(
                          "Hesabınız yok mu?",
                          style: TextStyle(color: AppTheme.textCream),
                        ),
                        TextButton(
                          onPressed: () {
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                // New ustas get the short phone-only sign-up (no
                                // e-mail/password); discovery operators and all
                                // other workspaces keep the full wizard.
                                builder: (context) =>
                                    widget.userType == 'provider' &&
                                        !widget.preferDiscoveryOperator
                                    ? const ProviderQuickSignupScreen()
                                    : RegisterScreen(
                                        preferDiscoveryOperator:
                                            widget.preferDiscoveryOperator,
                                      ),
                              ),
                            );
                          },
                          child: Text(
                            "Kayıt Ol",
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                      ],
                    ),

                  const SizedBox(height: 16),
                  const LegalPublicPolicyLinks(),
                  TextButton(
                    onPressed: () =>
                        Navigator.of(context).pushNamed(AppRoutes.legalRoute),
                    child: Text(
                      'Hukuki Metinler',
                      style: TextStyle(color: AppTheme.accentMustard),
                    ),
                  ),
                  SizedBox(height: 20.h),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _handleLogin() async {
    if (_isLoading) return;
    // Validasyon
    if (!_formKey.currentState!.validate()) {
      return;
    }

    setState(() => _isLoading = true);

    try {
      await AuthPersistence.applyRememberMe(_rememberMe);
      final authController = ref.read(authControllerProvider);
      final email = _emailController.text.trim();
      final userModel = await authController.signIn(
        email: email,
        password: _passwordController.text,
        activeUserType: _authUserType,
      );

      if (userModel != null && mounted) {
        await LoginPreferences.saveLastSuccessfulEmail(email);
        await LoginPreferences.saveLoginType(_workspace.storageKey);
        TextInput.finishAutofillContext(shouldSave: _rememberMe);
        await _navigateAfterAuth(userModel);
      } else if (mounted) {
        showThemedSnackBar(
          context,
          'E-posta veya şifre hatalı.',
          type: FeedbackType.error,
        );
      }
    } on FirebaseAuthException catch (e, stack) {
      if (mounted) {
        GlobalErrorHandler.handleError(e, stack, context: context);
      }
    } catch (e, stack) {
      if (mounted) {
        final raw = e.toString().replaceFirst(RegExp(r'^Exception:\s*'), '');
        if (raw.contains('hesap profili') ||
            raw.contains('E-posta') ||
            raw.contains('şifre') ||
            raw.contains('Şifre') ||
            raw.contains('devre dışı') ||
            raw.contains('Bağlantı') ||
            raw.contains('Test Araçları') ||
            raw.contains('Süper Test') ||
            raw.contains('Kullanıcı')) {
          showThemedSnackBar(context, raw, type: FeedbackType.error);
        } else {
          GlobalErrorHandler.handleError(e, stack, context: context);
        }
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  Future<void> _handleForgotPassword() async {
    if (_resetInFlight) return;
    if (_emailController.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Lütfen e-posta adresinizi girin')),
      );
      return;
    }

    setState(() => _resetInFlight = true);
    try {
      final authController = ref.read(authControllerProvider);
      await authController.resetPassword(_emailController.text.trim());
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Şifre sıfırlama talimatları e-posta adresinize gönderildi. '
              'E-posta gelmezse spam klasörünü kontrol edin.',
            ),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        final msg = e.toString().replaceFirst(RegExp(r'^Exception:\s*'), '');
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(msg)));
      }
    } finally {
      if (mounted) setState(() => _resetInFlight = false);
    }
  }

  Future<void> _completeGoogleSignIn(GoogleSignInAccount googleUser) async {
    if (!mounted || _isLoading) return;
    setState(() => _isLoading = true);
    try {
      final userModel = await ref
          .read(authControllerProvider)
          .completeGoogleSignIn(
            googleUser: googleUser,
            userType: _authUserType,
          );
      if (!mounted || userModel == null) return;
      AuthSessionCleanup.beforeUidTransition(ref);
      await _navigateAfterAuth(userModel, requirePublicLegal: true);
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

  /// Same code and account as in the request form (verifyPhoneOtp); usta and
  /// staff numbers are refused there, unless they already have a separate
  /// customer account (opened by a request or a product order).
  Future<void> _handlePhoneLogin() async {
    final verified = await PhoneVerificationSheet.show(
      context,
      title: 'Telefon numaranızla giriş yapın',
      purpose: _workspace == CanonicalWorkspace.provider
          ? null
          : PhoneOtpService.customerLoginPurpose,
    );
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (!verified || uid == null || !mounted) return;
    setState(() => _isLoading = true);
    try {
      final userModel = await ref.read(firestoreServiceProvider).getUser(uid);
      if (!mounted || userModel == null) return;
      AuthSessionCleanup.beforeUidTransition(ref);
      await _navigateAfterAuth(userModel, requirePublicLegal: true);
    } catch (error, stack) {
      if (mounted) GlobalErrorHandler.handleError(error, stack, context: context);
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
    setState(() => _isLoading = true);

    try {
      final authController = ref.read(authControllerProvider);
      final userModel = await authController.signInWithApple(
        userType: _authUserType,
      );

      if (userModel != null && mounted) {
        await _navigateAfterAuth(userModel, requirePublicLegal: true);
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }
}
