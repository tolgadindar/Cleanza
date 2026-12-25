import 'provider_document_status.dart';

/// One step of the usta journey after a quick-lead application.
class ProviderOnboardingStep {
  const ProviderOnboardingStep({required this.title, required this.body});

  final String title;
  final String body;
}

/// One reason an usta can rely on the platform (shown where trust is decided:
/// the application screen and the usta home page).
class ProviderTrustPoint {
  const ProviderTrustPoint({required this.id, required this.title, required this.body});

  /// Stable key; screens pick the icon by it.
  final String id;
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

  /// "Neden Cleanza ile çalışmalısınız?" — the same four points on the
  /// application screen and on the usta home page.
  static const String trustTitle = 'Neden Cleanza ile çalışmalısınız?';

  static const List<ProviderTrustPoint> trustPoints = [
    ProviderTrustPoint(
      id: 'free',
      title: 'Ustalar için ücretsiz',
      body: 'Başvuru ve platform kullanımı için ücret ödemezsiniz.',
    ),
    ProviderTrustPoint(
      id: 'payment',
      title: 'Ödeme işi başlamadan güvenceye alınır',
      body: 'İş bedeli tamamlanana kadar kontrollü ödeme akışında tutulur.',
    ),
    ProviderTrustPoint(
      id: 'records',
      title: 'Emeğiniz kayıt ve kanıtlarla görünür',
      body: 'İş adımları, önce-sonra görselleri ve teslim süreci kayıt altındadır.',
    ),
    ProviderTrustPoint(
      id: 'rewards',
      title: 'Rozet, ödül ve ekip fırsatı',
      body: 'Başarılı ustalar rozet ve ödüller kazanabilir; Cleanza ekibine davet edilebilir.',
    ),
  ];

  /// Shown under the trust points on the usta home page.
  static const String accountSafetyNote =
      'Şifrenizi ve telefonunuza gelen giriş kodunu kimseyle paylaşmayın. '
      'Cleanza ekibi bunları sizden istemez.';

  /// How one job runs for an approved usta, from the listing to the payout —
  /// the usta home page ("İş nasıl ilerler?").
  static const List<ProviderOnboardingStep> workSteps = [
    ProviderOnboardingStep(
      title: 'İlanı açın',
      body:
          'İlanlar\'da şehrinizdeki işleri görürsünüz. Turuncu işaretliler '
          'sizin alanınızdadır; onlara teklif verebilirsiniz.',
    ),
    ProviderOnboardingStep(
      title: 'Teklifinizi verin',
      body:
          'Fiyatınızı ve uygun olduğunuz zamanı yazın. Teklif vermek için '
          'ücret ödemezsiniz.',
    ),
    ProviderOnboardingStep(
      title: 'Müşteri seçer ve öder',
      body:
          'Müşteri teklifinizi seçip ödemeyi Cleanza üzerinden yapar. Müşteri '
          'ödemeyi yapmadan işe yönlendirilmezsiniz.',
    ),
    ProviderOnboardingStep(
      title: 'İşi yapın ve teslim edin',
      body:
          'Açık adres ve müşteri telefonu ödemeden sonra açılır. İş bitince '
          'uygulamadan tamamlandığını bildirin.',
    ),
    ProviderOnboardingStep(
      title: 'Ödemeniz hesabınıza aktarılır',
      body:
          'İş tamamlanıp onaylandığında ödemeniz hesabınıza aktarılır. '
          'Aktarım takvimini Kazanç sekmesinde görürsünüz.',
    ),
  ];

  static String get requiredDocumentsText => ProviderDocumentType.alwaysRequired
      .map(ProviderDocumentType.label)
      .join(', ');

  static List<ProviderOnboardingStep> get steps => [
    const ProviderOnboardingStep(
      title: 'Hesabınıza girin',
      body:
          'SMS ile gelen bağlantıdan şifrenizi oluşturun. Google ile ya da '
          'telefonunuza gelen SMS koduyla da girebilirsiniz.',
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

  /// The public application form; sending it again with an e-mail opens the
  /// account for an older application.
  static const String applicationFormLink =
      '$providerHost/go/usta-basvuru?utm_source=whatsapp&utm_medium=crm&utm_campaign=usta_eposta';

  /// Staff's WhatsApp follow-up to a new lead (CRM "Ustalar" tab). [askEmail]
  /// is for applications that came without an e-mail, so have no account.
  static String whatsappMessage({String? name, bool askEmail = false}) {
    final trimmed = name?.trim() ?? '';
    final greeting = trimmed.isEmpty ? 'Merhaba' : 'Merhaba $trimmed';
    final lines = <String>[
      '$greeting, Cleanza\'dan yazıyoruz. Usta başvurunuz için teşekkürler!',
      '',
      if (askEmail) ...[
        'Hesabınızı açabilmemiz için formu e-posta adresinizle bir kez daha '
            'doldurun: $applicationFormLink',
        '',
      ],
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
