/// Gizlilik ve Çerez Politikası v1.
library;

import '../../../../config/legal_company_config.dart';

String privacyCookieV1Content() {
  return '''
GİZLİLİK VE ÇEREZ POLİTİKASI

${LegalCompanyConfig.legalEntityTitle} (“${LegalCompanyConfig.brandName}”) olarak kişisel verilerinizi KVKK Aydınlatma Metni ile uyumlu şekilde işleriz.

${LegalCompanyConfig.companyIdentityBlock}

1. Gizlilik İlkeleri
- Veriler yalnızca belirtilen amaçlarla işlenir.
- Erişim yetkilendirme ile sınırlandırılır.
- Güvenlik önlemleri uygulanır.

2. Zorunlu Çerezler ve Teknolojiler
- Oturum ve kimlik doğrulama
- Güvenlik ve CSRF koruması
- Dil ve temel tercihler
Bu çerezler olmadan uygulama düzgün çalışmayabilir.

3. İsteğe Bağlı Çerezler
- Analitik ve performans ölçümü
- Tercih hatırlama (pazarlama dışı)
Bu çerezler yalnızca açık tercih verildiğinde etkinleştirilir.

4. Tercih Yönetimi
- “Yalnızca zorunlu” seçeneği ile isteğe bağlı çerezler reddedilebilir.
- Reddetmek temel hizmete erişimi engellemez.
- Tercihler daha sonra Hukuki Metinler > Çerez Ayarları üzerinden değiştirilebilir.

5. Üçüncü Taraf Hizmetler
- Ödeme, harita ve bildirim sağlayıcıları kendi gizlilik politikalarına tabidir.

6. İletişim
${LegalCompanyConfig.legalEmail}
''';
}
