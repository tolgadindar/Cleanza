/// Ticari Elektronik İleti Onayı v1 — isteğe bağlı.
library;

import '../../../../config/legal_company_config.dart';

String marketingConsentV1Content() {
  return '''
TİCARİ ELEKTRONİK İLETİ ONAYI

${LegalCompanyConfig.legalEntityTitle} (“${LegalCompanyConfig.brandName}”), kampanya, indirim, yenilik ve fırsatlara ilişkin ticari elektronik iletileri yalnızca aşağıdaki onayı vermeniz halinde gönderebilir.

1. Kapsam
- E-posta, SMS, push bildirim ve benzeri kanallar
- Pazarlama ve promosyon içerikleri

2. Gönüllülük
- Bu onay zorunlu değildir; onay vermemeniz platform üyeliğini veya hizmet kullanımını engellemez.
- Onay kutusu önceden işaretli sunulmaz.

3. Geri Çekme
- İstediğiniz zaman Hukuki Metinler bölümünden veya iletilerdeki çıkış bağlantısından geri çekebilirsiniz.
- Geri çekme yeni bir kayıt oluşturur; önceki onay kanıtı silinmez.

4. İletişim
${LegalCompanyConfig.legalEmail}
''';
}
