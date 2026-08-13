import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../core/theme/app_theme.dart';
import '../../core/utils/validation_utils.dart';
import '../../utils/feedback_utils.dart';

/// Shown once to Google-authenticated accounts with no password credential
/// linked yet — lets them add email/şifre as a backup sign-in method and
/// account-recovery path. Skippable; reappears on the next Google login
/// until completed (see [ensurePostGoogleSignInSecurity]).
class CreatePasswordScreen extends StatefulWidget {
  const CreatePasswordScreen({super.key, required this.email});

  final String email;

  @override
  State<CreatePasswordScreen> createState() => _CreatePasswordScreenState();
}

class _CreatePasswordScreenState extends State<CreatePasswordScreen> {
  final _formKey = GlobalKey<FormState>();
  final _passwordController = TextEditingController();
  final _confirmController = TextEditingController();
  bool _obscure = true;
  bool _isSaving = false;
  String? _errorMessage;

  @override
  void dispose() {
    _passwordController.dispose();
    _confirmController.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) {
      Navigator.pop(context, false);
      return;
    }
    setState(() {
      _isSaving = true;
      _errorMessage = null;
    });
    try {
      final credential = EmailAuthProvider.credential(
        email: widget.email,
        password: _passwordController.text,
      );
      await user.linkWithCredential(credential);
      if (!mounted) return;
      showThemedSnackBar(
        context,
        'Şifreniz oluşturuldu.',
        type: FeedbackType.success,
      );
      Navigator.pop(context, true);
    } on FirebaseAuthException catch (e) {
      if (!mounted) return;
      setState(() {
        _isSaving = false;
        _errorMessage = _messageFor(e);
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isSaving = false;
        _errorMessage = 'Şifre oluşturulamadı. Lütfen tekrar deneyin.';
      });
    }
  }

  String _messageFor(FirebaseAuthException e) {
    switch (e.code) {
      case 'credential-already-in-use':
      case 'email-already-in-use':
        return 'Bu e-posta adresi için zaten bir şifre tanımlı. Giriş ekranından e-posta/şifre ile giriş yapabilirsiniz.';
      case 'weak-password':
        return 'Şifre çok zayıf. Daha güçlü bir şifre seçin.';
      case 'requires-recent-login':
        return 'Güvenlik nedeniyle tekrar Google ile giriş yapıp deneyin.';
      default:
        return 'Şifre oluşturulamadı: ${e.message ?? e.code}';
    }
  }

  void _skip() => Navigator.pop(context, false);

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      child: Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        body: SafeArea(
          child: Padding(
            padding: EdgeInsets.all(24.w),
            child: Center(
              child: SingleChildScrollView(
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Icon(
                        Icons.lock_outline,
                        color: AppTheme.accentMustard,
                        size: 48,
                      ),
                      SizedBox(height: 16.h),
                      Text(
                        'Şifre Oluştur',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontSize: 22.sp,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      SizedBox(height: 8.h),
                      Text(
                        'Google ile giriş yaptınız. Hesabınıza e-posta/şifre ile de girebilmek ve hesabınızı kurtarabilmek için bir şifre oluşturun.',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          color: AppTheme.textCream.withValues(alpha: 0.75),
                          fontSize: 14.sp,
                          height: 1.4,
                        ),
                      ),
                      SizedBox(height: 8.h),
                      Text(
                        widget.email,
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          color: AppTheme.accentMustard,
                          fontSize: 14.sp,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      SizedBox(height: 24.h),
                      if (_errorMessage != null) ...[
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: Colors.red.withValues(alpha: 0.15),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: Colors.red.withValues(alpha: 0.35),
                            ),
                          ),
                          child: Text(
                            _errorMessage!,
                            style: const TextStyle(
                              color: Colors.redAccent,
                              fontSize: 13,
                            ),
                          ),
                        ),
                        SizedBox(height: 16.h),
                      ],
                      TextFormField(
                        controller: _passwordController,
                        obscureText: _obscure,
                        style: const TextStyle(color: AppTheme.textCream),
                        validator: ValidationUtils.validatePassword,
                        decoration: InputDecoration(
                          labelText: 'Şifre',
                          labelStyle: TextStyle(
                            color: AppTheme.textCream.withValues(alpha: 0.7),
                          ),
                          suffixIcon: IconButton(
                            icon: Icon(
                              _obscure
                                  ? Icons.visibility_outlined
                                  : Icons.visibility_off_outlined,
                              color: AppTheme.textCream,
                            ),
                            onPressed: () =>
                                setState(() => _obscure = !_obscure),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide(
                              color: AppTheme.secondaryGrey.withValues(
                                alpha: 0.4,
                              ),
                            ),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(
                              color: AppTheme.accentMustard,
                            ),
                          ),
                        ),
                      ),
                      SizedBox(height: 16.h),
                      TextFormField(
                        controller: _confirmController,
                        obscureText: _obscure,
                        style: const TextStyle(color: AppTheme.textCream),
                        validator: (v) => ValidationUtils.validateConfirmPassword(
                          v,
                          _passwordController.text,
                        ),
                        decoration: InputDecoration(
                          labelText: 'Şifre (Tekrar)',
                          labelStyle: TextStyle(
                            color: AppTheme.textCream.withValues(alpha: 0.7),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide(
                              color: AppTheme.secondaryGrey.withValues(
                                alpha: 0.4,
                              ),
                            ),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(
                              color: AppTheme.accentMustard,
                            ),
                          ),
                        ),
                      ),
                      SizedBox(height: 24.h),
                      ElevatedButton(
                        onPressed: _isSaving ? null : _save,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppTheme.accentMustard,
                          foregroundColor: AppTheme.backgroundOlive,
                          padding: EdgeInsets.symmetric(vertical: 14.h),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                        child: _isSaving
                            ? const SizedBox(
                                height: 20,
                                width: 20,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : const Text('Şifreyi Kaydet'),
                      ),
                      SizedBox(height: 8.h),
                      TextButton(
                        onPressed: _isSaving ? null : _skip,
                        child: Text(
                          'Daha sonra oluştur',
                          style: TextStyle(
                            color: AppTheme.textCream.withValues(alpha: 0.7),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
