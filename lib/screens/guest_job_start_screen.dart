import 'package:flutter/material.dart';

import '../core/theme/app_theme.dart';
import '../features/job_create/job_intake_wizard_screen.dart';
import '../widgets/auth/phone_verification_sheet.dart';
import '../widgets/guide/category_picker_sheet.dart';

/// Kayıt olmadan hızlı iş oluşturma girişi ("kayıtsız iş oluşturma",
/// 2026-09-28 — müşteri kaybını azaltmak için). Sadece telefon OTP ile
/// doğrulama yapar, isim/e-posta/şifre istemez — bkz. PhoneVerificationSheet
/// (aynı bileşen job_intake_wizard_screen.dart'ta oturum kaybı kurtarma için
/// de kullanılıyor).
class GuestJobStartScreen extends StatelessWidget {
  const GuestJobStartScreen({super.key});

  Future<void> _start(BuildContext context) async {
    final category = await CategoryPickerSheet.show(context);
    if (!context.mounted) return;
    if (category == null) {
      Navigator.of(context).pop();
      return;
    }

    final verified = await PhoneVerificationSheet.show(
      context,
      title: 'Kayıt olmadan devam edin',
      subtitle:
          'Sadece telefon numaranızı doğrulayın, hemen talebinizi oluşturun. '
          'İsterseniz daha sonra hesabınızı tamamlayabilirsiniz.',
      showGoogleOption: true,
    );
    if (!context.mounted) return;
    if (!verified) {
      Navigator.of(context).pop();
      return;
    }

    Navigator.of(context).pushReplacement(
      MaterialPageRoute(
        builder: (_) => JobIntakeWizardScreen(categoryName: category),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    WidgetsBinding.instance.addPostFrameCallback((_) => _start(context));
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      body: const Center(child: CircularProgressIndicator()),
    );
  }
}
