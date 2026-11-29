import 'package:flutter/material.dart';

import '../core/theme/app_theme.dart';
import '../features/job_create/job_intake_wizard_screen.dart';
import '../features/job_create/widgets/cleanza_halletsin_card.dart';
import '../widgets/guide/category_picker_sheet.dart';

/// Kayıt olmadan hızlı iş oluşturma girişi ("kayıtsız iş oluşturma",
/// 2026-09-28 — müşteri kaybını azaltmak için).
///
/// Telefon doğrulamasını artık burada ÖNDEN istemiyor (2026-11-22 red-team
/// bulgusu): ana ekranın kategori ızgarası (home_screen.dart _openCategory)
/// zaten misafiri doğrudan sihirbaza sokuyor ve asıl yükleme
/// (job_media_upload_service.dart) ile gerçek "İş Talebini Gönder" çağrısı
/// yalnızca _submitJob() içinde, submit anında gerçekleşiyor —
/// job_intake_wizard_screen.dart'taki o fonksiyon zaten oturumu null
/// bulursa aynı PhoneVerificationSheet'i o an araya sokup hiçbir veri
/// kaybı olmadan devam ediyor (2026-09-28 prod olayının düzeltmesi). Bu
/// ekran eskiden kategoriden hemen sonra AYRICA telefon isteyerek misafiri
/// henüz hiçbir şey yazmadan SMS beklemeye zorluyordu — iki giriş noktası
/// arasında gereksiz bir tutarsızlıktı. Artık ikisi de aynı, tek doğrulama
/// noktasını (submit anı) kullanıyor.
class GuestJobStartScreen extends StatefulWidget {
  const GuestJobStartScreen({super.key});

  @override
  State<GuestJobStartScreen> createState() => _GuestJobStartScreenState();
}

class _GuestJobStartScreenState extends State<GuestJobStartScreen> {
  bool _pickerOpen = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _start());
  }

  Future<void> _start() async {
    if (_pickerOpen) return;
    _pickerOpen = true;
    final category = await CategoryPickerSheet.show(context);
    _pickerOpen = false;
    if (!mounted) return;
    if (category == null) {
      // Ad deep links (#/guest-job-start) open this as the app's only route:
      // popping it there left an empty navigator — a blank white page
      // (2026-11-25 red-team finding; the startup cookie banner closing is
      // enough to dismiss the sheet). Only go back when there is somewhere
      // to go back to; otherwise stay and offer the picker again.
      if (Navigator.of(context).canPop()) Navigator.of(context).pop();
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
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  'Hangi hizmete ihtiyacınız var?',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 22,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Kayıt olmadan birkaç adımda anlatın, onaylı ustalar teklif versin.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.75),
                    fontSize: 14,
                  ),
                ),
                const SizedBox(height: 24),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    onPressed: _start,
                    style: FilledButton.styleFrom(
                      backgroundColor: AppTheme.accentMustard,
                      foregroundColor: AppTheme.backgroundOlive,
                      padding: const EdgeInsets.symmetric(vertical: 16),
                    ),
                    child: const Text(
                      'Hizmet seç',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                const CleanzaHalletsinCard(),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
