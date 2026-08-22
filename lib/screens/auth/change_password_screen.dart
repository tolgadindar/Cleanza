import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../utils/feedback_utils.dart';

class ChangePasswordScreen extends StatefulWidget {
  const ChangePasswordScreen({super.key});

  @override
  State<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends State<ChangePasswordScreen> {
  final _formKey = GlobalKey<FormState>();
  final _currentController = TextEditingController();
  final _newController = TextEditingController();
  final _confirmController = TextEditingController();
  bool _saving = false;
  bool _obscure = true;

  @override
  void dispose() {
    _currentController.dispose();
    _newController.dispose();
    _confirmController.dispose();
    super.dispose();
  }

  Future<void> _changePassword() async {
    if (!_formKey.currentState!.validate()) return;
    final user = FirebaseAuth.instance.currentUser;
    final email = user?.email;
    if (user == null || email == null || email.isEmpty) {
      showThemedSnackBar(
        context,
        'Hesap bilgisi doğrulanamadı. Lütfen yeniden giriş yapın.',
        type: FeedbackType.error,
      );
      return;
    }

    setState(() => _saving = true);
    try {
      await user.reauthenticateWithCredential(
        EmailAuthProvider.credential(
          email: email,
          password: _currentController.text,
        ),
      );
      await user.updatePassword(_newController.text);
      if (!mounted) return;
      showThemedSnackBar(
        context,
        'Şifreniz güvenli şekilde değiştirildi.',
        type: FeedbackType.success,
      );
      Navigator.of(context).pop();
    } on FirebaseAuthException catch (error) {
      if (!mounted) return;
      final message = switch (error.code) {
        'wrong-password' ||
        'invalid-credential' => 'Mevcut şifreniz doğru değil.',
        'weak-password' => 'Yeni şifreniz en az 8 karakter olmalıdır.',
        'too-many-requests' =>
          'Çok fazla deneme yapıldı. Lütfen daha sonra tekrar deneyin.',
        _ => 'Şifre değiştirilemedi. Lütfen tekrar deneyin.',
      };
      showThemedSnackBar(context, message, type: FeedbackType.error);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(title: const Text('Şifre Değiştir')),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Form(
              key: _formKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Icon(
                    Icons.password_rounded,
                    color: AppTheme.accentMustard,
                    size: 52,
                  ),
                  const SizedBox(height: 16),
                  const Text(
                    'Hesap güvenliği',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 22,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 24),
                  _passwordField(
                    controller: _currentController,
                    label: 'Mevcut şifre',
                  ),
                  const SizedBox(height: 14),
                  _passwordField(
                    controller: _newController,
                    label: 'Yeni şifre',
                    validator: (value) => (value?.length ?? 0) < 8
                        ? 'En az 8 karakter girin.'
                        : null,
                  ),
                  const SizedBox(height: 14),
                  _passwordField(
                    controller: _confirmController,
                    label: 'Yeni şifreyi doğrula',
                    validator: (value) => value != _newController.text
                        ? 'Yeni şifreler eşleşmiyor.'
                        : null,
                  ),
                  const SizedBox(height: 22),
                  ElevatedButton.icon(
                    onPressed: _saving ? null : _changePassword,
                    icon: _saving
                        ? const SizedBox.square(
                            dimension: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.lock_reset_rounded),
                    label: const Text('Şifreyi Değiştir'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _passwordField({
    required TextEditingController controller,
    required String label,
    String? Function(String?)? validator,
  }) {
    return TextFormField(
      controller: controller,
      obscureText: _obscure,
      autofillHints: const [AutofillHints.password],
      style: const TextStyle(color: AppTheme.textCream),
      decoration: InputDecoration(
        labelText: label,
        suffixIcon: IconButton(
          tooltip: _obscure ? 'Şifreyi göster' : 'Şifreyi gizle',
          onPressed: () => setState(() => _obscure = !_obscure),
          icon: Icon(_obscure ? Icons.visibility : Icons.visibility_off),
        ),
      ),
      validator:
          validator ??
          (value) => (value?.isEmpty ?? true) ? 'Bu alan zorunludur.' : null,
    );
  }
}
