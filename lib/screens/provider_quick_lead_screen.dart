import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import '../widgets/provider/provider_home_guide.dart' show providerTrustIcon;
import '../widgets/provider/provider_training_video_card.dart';
import '../widgets/support/support_call_chip.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../config/support_config.dart';
import '../core/presentation/category_image_assets.dart';
import '../core/legal/release/legal_release_document.dart';
import '../core/legal/release/legal_release_registry.dart';
import '../core/services/provider_onboarding_guide.dart';
import '../features/job_create/job_intake_config.dart';
import '../core/theme/app_theme.dart';
import '../core/users/real_name_validation.dart';
import '../services/analytics_service.dart';
import '../services/provider_quick_lead_service.dart';
import '../utils/feedback_utils.dart';
import 'legal/legal_release_document_screen.dart';
import 'login_screen.dart';
import 'provider_quick_signup_screen.dart';

/// Default logged-out landing on the provider-only host
/// (cleanza-app-35ca2.web.app) — ad traffic lands here first. Deliberately
/// ad soyad + telefon + e-posta, no password: submitting opens the usta
/// account on the server (2026-12-10) and staff follows up over WhatsApp from
/// the CRM "Ustalar" tab to collect documents. The full
/// registration/interview flow (login_screen.dart -> provider_interview_
/// screen.dart) stays reachable via "Zaten hesabım var" for returning
/// ustas — this screen does not replace it, only fronts it for new leads.
///
/// A real ad comment flagged that older/less tech-comfortable ustas
/// struggled with the original form (flag/country-code picker, small
/// text) — so the phone field is now a plain fixed-"+90" digits box, text
/// and buttons are larger, and a one-tap "WhatsApp'tan Yaz" option sits
/// above the form for anyone who'd rather not type a form at all. A phone
/// call button was deliberately rejected here — staff can't guarantee
/// picking up calls, but can answer WhatsApp on their own time (2026-10-01).
class ProviderQuickLeadScreen extends StatefulWidget {
  const ProviderQuickLeadScreen({super.key});

  @override
  State<ProviderQuickLeadScreen> createState() =>
      _ProviderQuickLeadScreenState();
}

class _ProviderQuickLeadScreenState extends State<ProviderQuickLeadScreen> {
  /// The same canonical list the customer screens use (JobIntakeConfig). It
  /// used to be a hand-written copy of 9 labels: it drifted from the platform
  /// (15 categories) and labels such as "Bahçe / Peyzaj" did not match the
  /// category image lookup, so tiles rendered blank (2026-10-03).
  static const List<String> _providerCategories =
      JobIntakeConfig.mainCategoryLabels;

  /// Experience bands (one tap, optional). The ids are what the backend
  /// stores; keep in sync with provider_quick_lead.ts EXPERIENCE_BANDS.
  static const _experienceBands = <MapEntry<String, String>>[
    MapEntry('0-2', '0-2 yıl'),
    MapEntry('3-5', '3-5 yıl'),
    MapEntry('6-10', '6-10 yıl'),
    MapEntry('10+', '10+ yıl'),
  ];

  final _service = ProviderQuickLeadService();
  final Set<String> _selectedTrades = <String>{};
  String? _experienceBand;
  final _nameController = TextEditingController();
  final _phoneController = TextEditingController();
  final _emailController = TextEditingController();
  bool _busy = false;
  bool _submitted = false;
  bool _accountReady = false;

  /// The number and address the usta applied with - handed to sign-in so they
  /// do not type them again and the lead and the account share them.
  String _submittedPhone = '';
  String _submittedEmail = '';
  String? _error;

  @override
  void dispose() {
    _nameController.dispose();
    _phoneController.dispose();
    _emailController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final name = RealNameValidation.tidy(_nameController.text.trim());
    final phone = _phoneController.text.trim();
    if (name.isEmpty || phone.length < 10) {
      setState(() => _error = 'Ad soyad ve telefon numaranızı eksiksiz girin.');
      return;
    }
    final nameError = RealNameValidation.validateFullName(name);
    if (nameError != null) {
      setState(() => _error = nameError);
      return;
    }
    final email = _emailController.text.trim();
    if (!isValidSignupEmail(email)) {
      setState(() => _error = 'Geçerli bir e-posta adresi girin.');
      return;
    }
    if (_selectedTrades.isEmpty) {
      setState(() => _error = 'Lütfen en az bir iş kolu seçin.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final accountReady = await _service.submit(
        fullName: name,
        phone: phone,
        email: email,
        trades: _orderedSelectedTrades(),
        experienceBand: _experienceBand,
      );
      unawaited(AnalyticsService.instance.logProviderLeadSubmitted());
      if (!mounted) return;
      setState(() {
        _busy = false;
        _submitted = true;
        _submittedPhone = phone;
        _submittedEmail = email;
        _accountReady = accountReady;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = providerQuickLeadUserMessage(e);
      });
    }
  }

  /// Selected trades in the on-screen order (stable for the CRM and the
  /// WhatsApp message).
  List<String> _orderedSelectedTrades() => [
    for (final trade in _providerCategories)
      if (_selectedTrades.contains(trade)) trade,
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: _submitted ? _successBody() : _formBody(),
            ),
          ),
        ),
      ),
    );
  }

  Widget _formBody() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          'Hallet, kazan.',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: AppTheme.textCream,
            fontSize: 26,
            fontWeight: FontWeight.w800,
            height: 1.3,
          ),
        ),
        const SizedBox(height: 12),
        Text(
          'İzmir’de işin kayıtlı, ödemen güvende, puanın rozete dönüşür. '
          'Formu doldurun, ekibimiz sizi en kısa sürede arasın.',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.8),
            fontSize: 16,
            height: 1.45,
          ),
        ),
        const SizedBox(height: 24),
        _providerPromiseCard(),
        const SizedBox(height: 14),
        const ProviderTrainingVideoCard(),
        const SizedBox(height: 24),
        Text(
          'Hangi işleri yapıyorsunuz?',
          style: TextStyle(
            color: AppTheme.textCream,
            fontSize: 18,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          'Birden fazla seçebilirsiniz. Dokunarak işaretleyin.',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.7),
            fontSize: 13,
          ),
        ),
        const SizedBox(height: 14),
        GridView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          itemCount: _providerCategories.length,
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 3,
            crossAxisSpacing: 10,
            mainAxisSpacing: 10,
            childAspectRatio: 0.88,
          ),
          itemBuilder: (context, index) {
            final label = _providerCategories[index];
            return _ProviderCategoryTile(
              label: label,
              selected: _selectedTrades.contains(label),
              onTap: _busy
                  ? null
                  : () => setState(() {
                      if (!_selectedTrades.remove(label)) {
                        _selectedTrades.add(label);
                      }
                      _error = null;
                    }),
            );
          },
        ),
        const SizedBox(height: 22),
        Text(
          'Kaç yıldır bu işi yapıyorsunuz? (isteğe bağlı)',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.75),
            fontSize: 14,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final band in _experienceBands)
              ChoiceChip(
                label: Text(band.value),
                selected: _experienceBand == band.key,
                onSelected: _busy
                    ? null
                    : (on) => setState(
                        () => _experienceBand = on ? band.key : null,
                      ),
              ),
          ],
        ),
        const SizedBox(height: 24),
        Text(
          'Ad Soyad',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.75),
            fontSize: 14,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 8),
        Container(
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: AppTheme.textCream.withValues(alpha: 0.12),
            ),
          ),
          child: TextField(
            controller: _nameController,
            enabled: !_busy,
            textCapitalization: TextCapitalization.words,
            style: TextStyle(color: AppTheme.textCream, fontSize: 19),
            decoration: InputDecoration(
              border: InputBorder.none,
              contentPadding: const EdgeInsets.symmetric(
                vertical: 18,
                horizontal: 18,
              ),
              hintText: 'Örn: Mehmet Yılmaz',
              hintStyle: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.4),
                fontSize: 19,
              ),
            ),
          ),
        ),
        const SizedBox(height: 18),
        Text(
          'Telefon Numarası',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.75),
            fontSize: 14,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 8),
        Container(
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: AppTheme.textCream.withValues(alpha: 0.12),
            ),
          ),
          child: Row(
            children: [
              Padding(
                padding: const EdgeInsets.only(left: 18, right: 6),
                child: Text(
                  '+90',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.7),
                    fontSize: 19,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              Container(
                height: 26,
                width: 1,
                color: AppTheme.textCream.withValues(alpha: 0.18),
              ),
              Expanded(
                child: TextField(
                  controller: _phoneController,
                  enabled: !_busy,
                  keyboardType: TextInputType.phone,
                  inputFormatters: [
                    FilteringTextInputFormatter.digitsOnly,
                    LengthLimitingTextInputFormatter(10),
                  ],
                  style: TextStyle(color: AppTheme.textCream, fontSize: 19),
                  decoration: InputDecoration(
                    border: InputBorder.none,
                    contentPadding: const EdgeInsets.symmetric(
                      vertical: 18,
                      horizontal: 10,
                    ),
                    hintText: '5XX XXX XX XX',
                    hintStyle: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.4),
                      fontSize: 19,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 18),
        Text(
          'E-posta Adresi',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.75),
            fontSize: 14,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 8),
        Container(
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: AppTheme.textCream.withValues(alpha: 0.12),
            ),
          ),
          child: TextField(
            key: const ValueKey('provider_lead_email'),
            controller: _emailController,
            enabled: !_busy,
            keyboardType: TextInputType.emailAddress,
            autocorrect: false,
            autofillHints: const [AutofillHints.email],
            style: TextStyle(color: AppTheme.textCream, fontSize: 19),
            decoration: InputDecoration(
              border: InputBorder.none,
              contentPadding: const EdgeInsets.symmetric(
                vertical: 18,
                horizontal: 18,
              ),
              hintText: 'ornek@gmail.com',
              hintStyle: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.4),
                fontSize: 19,
              ),
            ),
          ),
        ),
        const SizedBox(height: 6),
        Text(
          'Uygulamaya bu e-postayla girersiniz.',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.7),
            fontSize: 13,
          ),
        ),
        if (_error != null) ...[
          const SizedBox(height: 14),
          Text(
            _error!,
            style: const TextStyle(color: Color(0xFFE57373), fontSize: 14),
          ),
        ],
        const SizedBox(height: 22),
        SizedBox(
          height: 58,
          child: ElevatedButton(
            onPressed: _busy ? null : _submit,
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
                    height: 24,
                    width: 24,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text(
                    'Başvur',
                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18),
                  ),
          ),
        ),
        const SizedBox(height: 10),
        _kvkkNotice(),
        const SizedBox(height: 12),
        Center(
          child: TextButton(
            onPressed: _busy
                ? null
                : () => Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => const ProviderQuickSignupScreen(),
                    ),
                  ),
            child: Text(
              'Başvurdum, hesabımı oluşturmak istiyorum',
              textAlign: TextAlign.center,
              style: TextStyle(color: AppTheme.accentMustard, fontSize: 14),
            ),
          ),
        ),
        Center(
          child: TextButton(
            onPressed: _busy
                ? null
                : () => Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => const LoginScreen(userType: 'provider'),
                    ),
                  ),
            child: Text(
              'Zaten hesabım var, giriş yap',
              style: TextStyle(color: AppTheme.accentMustard, fontSize: 14),
            ),
          ),
        ),
        const SizedBox(height: 10),
        const SupportCallChip(label: 'Sorularınız için arayın'),
      ],
    );
  }

  Widget _providerPromiseCard() {
    // Same four points as the usta home page (ProviderOnboardingGuide).
    final benefits = <({IconData icon, String title, String body})>[
      for (final point in ProviderOnboardingGuide.trustPoints)
        (icon: providerTrustIcon(point.id), title: point.title, body: point.body),
    ];

    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.35),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            ProviderOnboardingGuide.trustTitle,
            style: TextStyle(
              color: AppTheme.textCream,
              fontSize: 18,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 14),
          for (final benefit in benefits) ...[
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(benefit.icon, color: AppTheme.accentMustard, size: 23),
                const SizedBox(width: 11),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        benefit.title,
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        benefit.body,
                        style: TextStyle(
                          color: AppTheme.textCream.withValues(alpha: 0.68),
                          fontSize: 12.5,
                          height: 1.35,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            if (benefit != benefits.last) const SizedBox(height: 14),
          ],
        ],
      ),
    );
  }

  /// After applying the usta used to see only "we will call you" and nothing
  /// to do — the lead went cold while waiting. Now the screen lays out the
  /// real next steps (ProviderOnboardingGuide, same text as the CRM's WhatsApp
  /// follow-up) and lets the usta start the account right away instead of
  /// waiting for the team's message (2026-10-03).
  Widget _successBody() {
    final steps = ProviderOnboardingGuide.steps;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(Icons.check_circle, color: AppTheme.accentMustard, size: 64),
        const SizedBox(height: 16),
        Text(
          'Başvurunuz alındı!',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: AppTheme.textCream,
            fontSize: 22,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 10),
        Text(
          _accountReady
              ? 'Son adım: şifrenizi oluşturun. Ekibimiz de sizi '
                    'WhatsApp\'tan arayacak.'
              : 'Ekibimiz sizi WhatsApp\'tan arayacak. Beklemeden başlayabilirsiniz:',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.8),
            fontSize: 16,
            height: 1.45,
          ),
        ),
        const SizedBox(height: 20),
        const ProviderTrainingVideoCard(),
        const SizedBox(height: 14),
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(
              color: AppTheme.accentMustard.withValues(alpha: 0.35),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Bundan sonra ne yapacaksınız?',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 14),
              for (var i = 0; i < steps.length; i++) ...[
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      width: 26,
                      height: 26,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: AppTheme.accentMustard,
                        shape: BoxShape.circle,
                      ),
                      child: Text(
                        '${i + 1}',
                        style: const TextStyle(
                          color: Colors.black,
                          fontWeight: FontWeight.w800,
                          fontSize: 13,
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            steps[i].title,
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            steps[i].body,
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.7),
                              fontSize: 13,
                              height: 1.35,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                if (i != steps.length - 1) const SizedBox(height: 14),
              ],
            ],
          ),
        ),
        const SizedBox(height: 20),
        if (kIsWeb) ...[
          // On the web the real workspace is the Android app: send the usta
          // there first (primary), registration on the web stays available.
          SizedBox(
            height: 56,
            child: ElevatedButton.icon(
              onPressed: _openPlayStore,
              icon: const Icon(Icons.android),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: Colors.black,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
              label: const Text(
                'Android uygulamasını indir',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18),
              ),
            ),
          ),
          const SizedBox(height: 10),
          Text(
            '$_submittedPhoneLabel numaranıza SMS ile bir bağlantı '
            'göndereceğiz; dokunup şifrenizi oluşturun. Zaten hesabınız '
            'varsa uygulamada "Google ile devam et" ile ya da SMS koduyla girin.',
            textAlign: TextAlign.center,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.7),
              fontSize: 13,
              height: 1.35,
            ),
          ),
          const SizedBox(height: 14),
        ],
        SizedBox(
          height: 52,
          child: kIsWeb
              ? OutlinedButton(
                  onPressed: _openRegistration,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.accentMustard,
                    side: BorderSide(color: AppTheme.accentMustard),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  child: const Text(
                    'Tarayıcıdan devam et',
                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
                  ),
                )
              : ElevatedButton(
                  onPressed: _openRegistration,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: Colors.black,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  child: Text(
                    _accountReady ? 'Hesabıma gir' : 'Hesabımı oluştur',
                    style: const TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 18,
                    ),
                  ),
                ),
        ),
      ],
    );
  }

  /// The form collects name + phone, so the KVKK information notice must be
  /// reachable before submit (2026-11-26 legal red-team finding). Informational
  /// only — no consent checkbox; reuses the registration flow's release text.
  Widget _kvkkNotice() {
    final kvkk = LegalReleaseRegistry.byDocumentType(
      LegalReleaseDocumentType.kvkkInformationNotice,
    );
    final style = TextStyle(
      color: AppTheme.textCream.withValues(alpha: 0.7),
      fontSize: 12,
      height: 1.35,
    );
    return Column(
      children: [
        Text(
          'Ad, telefon ve e-posta adresiniz, başvurunuzu değerlendirmek, '
          'sizinle iletişime geçmek ve usta hesabınızı açmak için işlenir.',
          textAlign: TextAlign.center,
          style: style,
        ),
        if (kvkk != null)
          TextButton(
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => LegalReleaseDocumentScreen(entry: kvkk),
              ),
            ),
            style: TextButton.styleFrom(
              foregroundColor: AppTheme.accentMustard,
              padding: const EdgeInsets.symmetric(horizontal: 8),
              minimumSize: const Size(0, 32),
            ),
            child: const Text(
              'KVKK Aydınlatma Metni',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                decoration: TextDecoration.underline,
              ),
            ),
          ),
      ],
    );
  }

  String get _submittedPhoneLabel {
    final digits = _submittedPhone.replaceAll(RegExp(r'[^0-9]'), '');
    final national = digits.length > 10
        ? digits.substring(digits.length - 10)
        : digits;
    if (national.length != 10) return 'başvuru yaptığınız';
    return '0${national.substring(0, 3)} ${national.substring(3, 6)} '
        '${national.substring(6, 8)} ${national.substring(8)}';
  }

  Future<void> _openPlayStore() async {
    try {
      final opened = await launchUrl(
        Uri.parse(androidPlayStoreUrl),
        mode: LaunchMode.externalApplication,
      );
      if (!opened && mounted) {
        showThemedSnackBar(
          context,
          'Google Play açılamadı.',
          type: FeedbackType.error,
        );
      }
    } catch (_) {
      if (mounted) {
        showThemedSnackBar(
          context,
          'Google Play açılamadı.',
          type: FeedbackType.error,
        );
      }
    }
  }

  void _openRegistration() {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => ProviderQuickSignupScreen(
          initialPhone: _submittedPhone,
          initialName: _nameController.text,
          initialEmail: _submittedEmail,
        ),
      ),
    );
  }
}

class _ProviderCategoryTile extends StatelessWidget {
  const _ProviderCategoryTile({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final image = CategoryImageAssets.resolve({'name': label});
    return Semantics(
      button: true,
      selected: selected,
      label: label,
      child: GestureDetector(
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 150),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: selected ? AppTheme.accentMustard : Colors.transparent,
              width: 3,
            ),
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(13),
            child: Stack(
              fit: StackFit.expand,
              children: [
                if (image != null)
                  Image.asset(image, fit: BoxFit.cover)
                else
                  ColoredBox(color: AppTheme.surfaceOlive),
                DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [
                        Colors.transparent,
                        AppTheme.backgroundOlive.withValues(alpha: 0.94),
                      ],
                    ),
                  ),
                ),
                Align(
                  alignment: Alignment.bottomCenter,
                  child: Padding(
                    padding: const EdgeInsets.all(8),
                    child: Text(
                      label,
                      textAlign: TextAlign.center,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: AppTheme.textCream,
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        shadows: const [
                          Shadow(color: Colors.black54, blurRadius: 4),
                        ],
                      ),
                    ),
                  ),
                ),
                if (selected)
                  Positioned(
                    top: 6,
                    right: 6,
                    child: Icon(
                      Icons.check_circle,
                      color: AppTheme.accentMustard,
                      size: 24,
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
