import 'provider_document_status.dart';

/// One step of the usta journey after a quick-lead application.
class ProviderOnboardingStep {
  const ProviderOnboardingStep({required this.title, required this.body});

  final String title;
  final String body;
}

/// Single source of the "what does a usta do after applying" steps, so the
/// post-application screen (provider_quick_lead_screen.dart) and the CRM's
/// pre-filled WhatsApp follow-up (crm_providers_section.dart) always say the
/// same thing. Mirrors the real flow: LoginScreen("Kayıt Ol") ->
/// provider_interview_screen.dart (uzmanlık/bölge + onay) -> Belgelerim
/// (ProviderDocumentType.alwaysRequired) -> staff review -> offers.
class ProviderOnboardingGuide {
  ProviderOnboardingGuide._();

  /// Usta-only host: its root is the usta landing; the login screen is one tap away.
  static const String providerHost = 'https://cleanza-app-35ca2.web.app';

  static const String providerLink =
      '$providerHost/?utm_source=whatsapp&utm_medium=crm&utm_campaign=usta_onboarding';

  /// Static player page (web/usta-egitim.html) — shown on the usta landing,
  /// the post-application screen, the Akademi guide tab and the CRM follow-up.
  static const String trainingVideoUrl = '$providerHost/usta-egitim.html';

  static String get requiredDocumentsText => ProviderDocumentType.alwaysRequired
      .map(ProviderDocumentType.label)
      .join(', ');

  static List<ProviderOnboardingStep> get steps => [
    const ProviderOnboardingStep(
      title: 'Hesabınızı oluşturun',
      body: 'Telefon numaranızla kayıt olun. Bir dakika sürer.',
    ),
    const ProviderOnboardingStep(
      title: 'Uzmanlığınızı ve bölgenizi seçin',
      body:
          'En fazla 3 uzmanlık ve çalışmak istediğiniz mahalleleri işaretleyin.',
    ),
    ProviderOnboardingStep(
      title: 'Belgelerinizi yükleyin',
      body:
          '$requiredDocumentsText. Seçtiğiniz uzmanlığa göre ek belge '
          'istenebilir. Belgeleri telefonunuzdan fotoğraf olarak yükleyebilirsiniz.',
    ),
    const ProviderOnboardingStep(
      title: 'Ekibimiz başvurunuzu inceler',
      body: 'Onaylandığında size haber veririz.',
    ),
    const ProviderOnboardingStep(
      title: 'Size uygun işlere teklif verin',
      body:
          'Onaydan sonra bölgenizdeki işleri görür ve teklifinizi verirsiniz.',
    ),
  ];

  /// Staff's WhatsApp follow-up to a new lead (CRM "Ustalar" tab).
  static String whatsappMessage({String? name}) {
    final trimmed = name?.trim() ?? '';
    final greeting = trimmed.isEmpty ? 'Merhaba' : 'Merhaba $trimmed';
    final lines = <String>[
      '$greeting, Cleanza\'dan yazıyoruz. Usta başvurunuz için teşekkürler!',
      '',
      'Başlamak için sırayla:',
      for (var i = 0; i < steps.length; i++)
        '${i + 1}) ${steps[i].title}${i == 0 ? ': $providerLink' : ''}',
      '',
      'Adımları 90 saniyelik videoda izleyebilirsiniz: '
          '$trainingVideoUrl?utm_source=whatsapp&utm_medium=crm',
      '',
      'Takıldığınız yerde bu mesaja yazmanız yeterli.',
    ];
    return lines.join('\n');
  }
}
