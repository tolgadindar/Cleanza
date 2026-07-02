import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'register_screen.dart'; // Kayıt ekranına gitmek için
import 'home_screen.dart'; // Müşteri Ana Sayfası
import 'provider_home_screen.dart'; // Usta Ana Sayfası
import 'provider_interview_screen.dart'; // Usta onboarding
import '../features/auth/controller/auth_provider.dart';
import '../core/theme/app_theme.dart';
import '../core/utils/validation_utils.dart';
import '../core/error/error_handler.dart';
import '../utils/feedback_utils.dart';

class LoginScreen extends ConsumerStatefulWidget {
  final String userType; // 'customer' veya 'provider'

  const LoginScreen({super.key, required this.userType});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _formKey = GlobalKey<FormState>();
  bool _isPasswordVisible = false;
  bool _isLoading = false; 

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;
    final bool isCustomer = widget.userType == 'customer';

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
        title: Text(isCustomer ? "MÜŞTERİ GİRİŞİ" : "USTA GİRİŞİ"),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios_new),
          onPressed: () => Navigator.pop(context), 
        ),
      ),
      
      body: SafeArea(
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
                  'assets/images/Welcoming Emblem Logo for Cleanza.png',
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
                  color: colorScheme.onBackground,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                isCustomer 
                  ? "Bağımsız hizmet sağlayıcılarla platformumuz üzerinden güvenli şekilde eşleş."
                  : "Platformda listelenen ilanlara teklif ver, kazancını yönet.",
                textAlign: TextAlign.center,
                style: textTheme.bodyMedium?.copyWith(
                  color: colorScheme.onBackground.withOpacity(0.8),
                ),
              ),
              const SizedBox(height: 24),

              // --- E-posta Alanı ---
              TextFormField(
                controller: _emailController,
                keyboardType: TextInputType.emailAddress,
                style: TextStyle(color: colorScheme.onSurface),
                validator: ValidationUtils.validateEmail,
                decoration: InputDecoration(
                  labelText: "E-posta veya Telefon",
                  labelStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.7)),
                  prefixIcon: Icon(Icons.email_outlined, color: colorScheme.onSurface),
                  enabledBorder: OutlineInputBorder(
                    borderSide: BorderSide(color: colorScheme.outline.withOpacity(0.5)),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  focusedBorder: OutlineInputBorder(
                    borderSide: BorderSide(color: colorScheme.primary, width: 2),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  filled: true,
                  fillColor: colorScheme.surface,
                ),
              ),
              const SizedBox(height: 16),

              // --- Şifre Alanı ---
              TextFormField(
                controller: _passwordController,
                obscureText: !_isPasswordVisible,
                style: TextStyle(color: colorScheme.onSurface),
                validator: ValidationUtils.validatePassword,
                decoration: InputDecoration(
                  labelText: "Şifre",
                  labelStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.7)),
                  prefixIcon: Icon(Icons.lock_outline, color: colorScheme.onSurface),
                  suffixIcon: IconButton(
                    icon: Icon(
                      _isPasswordVisible ? Icons.visibility_outlined : Icons.visibility_off_outlined,
                      color: colorScheme.onSurface,
                    ),
                    onPressed: () => setState(() => _isPasswordVisible = !_isPasswordVisible),
                  ),
                  enabledBorder: OutlineInputBorder(
                    borderSide: BorderSide(color: colorScheme.outline.withOpacity(0.5)),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  focusedBorder: OutlineInputBorder(
                    borderSide: BorderSide(color: colorScheme.primary, width: 2),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  filled: true,
                  fillColor: colorScheme.surface,
                ),
              ),

              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  onPressed: _handleForgotPassword,
                  child: Text(
                    "Şifremi Unuttum?",
                    style: TextStyle(
                      color: colorScheme.primary.withOpacity(0.7),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ),

              const SizedBox(height: 24),

              // --- GİRİŞ YAP BUTONU ---
              ElevatedButton(
                onPressed: _isLoading ? null : _handleLogin,
                style: ElevatedButton.styleFrom(
                  padding: EdgeInsets.symmetric(vertical: 18),
                  elevation: 4,
                ),
                child: _isLoading
                    ? const SizedBox(
                        height: 20,
                        width: 20,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          valueColor: AlwaysStoppedAnimation<Color>(AppTheme.textCream),
                        ),
                      )
                    : const Text("GİRİŞ YAP"),
              ),

              const SizedBox(height: 24),

              // --- "veya" Ayracı ---
              Row(
                children: [
                  Expanded(child: Divider(color: colorScheme.primary.withOpacity(0.2))),
                  Padding(
                    padding: EdgeInsets.symmetric(horizontal: 16),
                    child: Text("veya", style: TextStyle(color: colorScheme.primary.withOpacity(0.5), fontWeight: FontWeight.w500)),
                  ),
                  Expanded(child: Divider(color: colorScheme.primary.withOpacity(0.2))),
                ],
              ),

              const SizedBox(height: 24),

              // --- Sosyal Giriş ---
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: _isLoading ? null : _handleGoogleSignIn,
                      style: socialButtonStyle,
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(Icons.g_mobiledata, size: 28, color: AppTheme.textCream),
                          const SizedBox(width: 8),
                          Text("Google", style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.bold)),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: OutlinedButton(
                      onPressed: _isLoading ? null : _handleAppleSignIn,
                      style: socialButtonStyle,
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(Icons.apple, size: 24, color: AppTheme.textCream),
                          const SizedBox(width: 8),
                          Text("Apple", style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.bold)),
                        ],
                      ),
                    ),
                  ),
                ],
              ),

              const SizedBox(height: 32),

              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text("Hesabınız yok mu?", style: const TextStyle(color: AppTheme.textCream)),
                  TextButton(
                    onPressed: () {
                      Navigator.push(context, MaterialPageRoute(builder: (context) => const RegisterScreen()));
                    },
                    child: const Text("Kayıt Ol", style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.bold)),
                  ),
                ],
              ),
              if (kDebugMode) ...[
                SizedBox(height: 12.h),
                Center(
                  child: TextButton(
                    onPressed: () => Navigator.pushNamed(context, '/dev/admin/provider-review'),
                    style: TextButton.styleFrom(
                      foregroundColor: AppTheme.secondaryGrey,
                      textStyle: TextStyle(fontSize: 11.sp),
                    ),
                    child: const Text('Dev: Usta Başvuru İnceleme'),
                  ),
                ),
              ],
              SizedBox(height: 20.h),
            ],
          ),
        ),
      ),
    ),
  );
}

  Future<void> _handleLogin() async {
    // Validasyon
    if (!_formKey.currentState!.validate()) {
      return;
    }

    setState(() => _isLoading = true);

    try {
      final authController = ref.read(authControllerProvider);
      final userModel = await authController.signIn(
        email: _emailController.text.trim(),
        password: _passwordController.text,
        activeUserType: widget.userType,
      );

      if (userModel != null && mounted) {
        // Giriş başarılı - seçilen role göre ana sayfaya yönlendir
        if (widget.userType == 'customer') {
          Navigator.pushAndRemoveUntil(
            context,
            MaterialPageRoute(builder: (context) => const HomeScreen()),
            (route) => false,
          );
        } else {
          Navigator.pushAndRemoveUntil(
            context,
            MaterialPageRoute(builder: (context) => const ProviderHomeScreen()),
            (route) => false,
          );
        }
      } else if (mounted) {
        showThemedSnackBar(
          context,
          'E-posta veya şifre hatalı, lütfen tekrar deneyin',
          type: FeedbackType.error,
        );
      }
    } catch (e, stack) {
      if (mounted) {
        GlobalErrorHandler.handleError(e, stack, context: context);
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  Future<void> _handleForgotPassword() async {
    if (_emailController.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Lütfen e-posta adresinizi girin')),
      );
      return;
    }

    try {
      final authController = ref.read(authControllerProvider);
      await authController.resetPassword(_emailController.text.trim());
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Şifre sıfırlama e-postası gönderildi'),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString())),
        );
      }
    }
  }

  Future<void> _handleGoogleSignIn() async {
    debugPrint('>>> _handleGoogleSignIn CALLED');
    setState(() => _isLoading = true);

    try {
      debugPrint('>>> Calling authController.signInWithGoogle...');
      final authController = ref.read(authControllerProvider);
      final userModel = await authController.signInWithGoogle(userType: widget.userType);

      if (userModel != null && mounted) {
        if (widget.userType == 'customer') {
          Navigator.pushAndRemoveUntil(
            context,
            MaterialPageRoute(builder: (context) => const HomeScreen()),
            (route) => false,
          );
        } else if (!userModel.needsProviderInterview) {
          Navigator.pushAndRemoveUntil(
            context,
            MaterialPageRoute(builder: (context) => const ProviderHomeScreen()),
            (route) => false,
          );
        } else {
          Navigator.pushAndRemoveUntil(
            context,
            MaterialPageRoute(
              builder: (context) => ProviderInterviewScreen(user: userModel),
            ),
            (route) => false,
          );
        }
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

  Future<void> _handleAppleSignIn() async {
    setState(() => _isLoading = true);

    try {
      final authController = ref.read(authControllerProvider);
      final userModel = await authController.signInWithApple(userType: widget.userType);

      if (userModel != null && mounted) {
        // Giriş başarılı - Ana sayfaya yönlendir
        if (userModel.userType == 'customer') {
          Navigator.pushAndRemoveUntil(
            context,
            MaterialPageRoute(builder: (context) => const HomeScreen()),
            (route) => false,
          );
        } else {
          Navigator.pushAndRemoveUntil(
            context,
            MaterialPageRoute(builder: (context) => const ProviderHomeScreen()),
            (route) => false,
          );
        }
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