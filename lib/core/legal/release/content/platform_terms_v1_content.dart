/// Platform Kullanıcı Sözleşmesi v1 — operasyonel taslak, avukat onayı bekleniyor.
library;

import '../../../../config/legal_company_config.dart';

String platformTermsV1Content() {
  return '''
PLATFORM KULLANICI SÖZLEŞMESİ

Yürürlük: Bu metin ${LegalCompanyConfig.brandName} platformunun ilk yayın sürümü için hazırlanmış operasyonel taslaktır. Şirket avukatı incelemesi tamamlanana kadar nihai hukuki metin sayılmaz.

1. Taraflar
1.1. İşbu sözleşme; ${LegalCompanyConfig.legalEntityTitle} (“${LegalCompanyConfig.brandName}”, “Platform”) ile ${LegalCompanyConfig.appUrl} ve mobil uygulamalar üzerinden hesap oluşturan gerçek veya tüzel kişi kullanıcı (“Kullanıcı”) arasında akdedilir.
1.2. Kullanıcı; müşteri, usta/hizmet sağlayıcı, keşif operatörü, ekip üyesi veya kurumsal yetkili temsilci sıfatıyla platformu kullanabilir.

2. Platformun Rolü
2.1. Standart hizmet taleplerinde ${LegalCompanyConfig.brandName}, hizmet arayan ile bağımsız hizmet sağlayıcıyı buluşturan çevrimiçi pazar yeri aracısıdır. Hizmetin fiilen ifası, seçilen usta veya ekip tarafından yerine getirilir.
2.2. Proje Masası veya ayrıca imzalanan yönetilen proje sözleşmesi kapsamındaki büyük projelerde ${LegalCompanyConfig.brandName}, yalnızca sözleşmede açıkça belirtilen ölçüde koordinasyon veya danışmanlık rolü üstlenebilir. Bu durumda rol sınırları ilgili proje sözleşmesinde ayrıca tanımlanır.
2.3. ${LegalCompanyConfig.brandName}, ustanın bağımsız işletme/işletmeci statüsünü ortadan kaldırmaz; usta kendi mesleki yeterliliği, sigortası, vergi yükümlülükleri ve saha güvenliğinden sorumludur.

3. Hesap ve Güvenlik
3.1. Kullanıcı doğru ve güncel bilgi vermekle yükümlüdür.
3.2. Hesap erişim bilgileri gizli tutulmalıdır. Yetkisiz kullanımdan doğan sonuçlardan kullanıcı sorumludur; şüphe halinde derhal ${LegalCompanyConfig.legalEmail} üzerinden bildirim yapılmalıdır.

4. Hizmet Talebi, Teklif ve İş Akışı
4.1. Müşteri, talep formunda hizmet türü, adres, zaman tercihi ve kapsamı doğru şekilde bildirmelidir.
4.2. Ustalar bağımsız teklif verir; müşteri teklifi kabul etmeden bağlayıcı sözleşme doğmaz.
4.3. Adres ve iletişim bilgileri, iş tamamlanana veya platform kurallarındaki süre dolana kadar gizlilik kurallarına tabidir. Taraflar platform dışına yönlendirme veya ödeme talep edemez.

5. Ücretler, Platform Payı ve Keşif
5.1. Müşteriye gösterilen toplam ücret; hizmet bedeli, vergiler, platform hizmet/discovery ücretleri ve varsa keşif bedelini ayrı ayrı gösteren ön bilgilendirme ekranında sunulur.
5.2. Keşif gerektiren işlerde keşif ücreti ve sonrasındaki ana iş bedeli ayrı kalemler halinde açıklanır.
5.3. Aşamalı ödeme önerildiğinde her aşamanın tutarı ve koşulları ödeme öncesi gösterilir.

6. İptal, Cayma ve İade
6.1. Tüketici mevzuatından doğan zorunlu haklar saklıdır.
6.2. Hizmetin ifasına başlanmış veya anında ifa edilen dijital/kişiye özel hizmetlerde cayma istisnaları ilgili mevzuat çerçevesinde uygulanır.
6.3. İptal ve cayma talepleri uygulama içi kanal, ${LegalCompanyConfig.legalEmail} veya ${LegalCompanyConfig.supportPhoneDisplay} üzerinden iletilebilir.

7. Hizmet Kanıtı ve OTP ile Tamamlama
7.1. İş tamamlama sürecinde fotoğraf, rapor ve OTP doğrulama gibi kanıt adımları uygulanabilir.
7.2. OTP onayı, müşterinin teslim aldığını beyan ettiği anı kayıt altına alır; uyuşmazlık halinde delil niteliği taşıyabilir.

8. Uyuşmazlık ve Destek
8.1. Taraflar öncelikle platform içi şikâyet/destek kanallarını kullanır.
8.2. Tüketici uyuşmazlıklarında yasal başvuru yolları saklıdır.

9. Platform Dışı İletişim ve Ödeme Yasağı
9.1. Taraflar, platform üzerinden eşleşilen işlerde platform dışı ödeme veya iletişimle Cleanza kurallarını ihlal edemez.

10. Sorumluluk Sınırları
10.1. ${LegalCompanyConfig.brandName}, aracı olduğu standart işlerde hizmetin fiili icrasından doğrudan sorumlu değildir; ancak mevzuattan veya kasıtlı/hileli davranıştan doğan sorumlulukları saklıdır.
10.2. Platformun kesintisiz çalışacağı garanti edilmez; makul teknik bakım ve güvenlik önlemleri alınır.

11. Kişisel Veriler
11.1. Kişisel veriler KVKK Aydınlatma Metni ve Gizlilik/Çerez Politikası kapsamında işlenir.

12. Bildirimler
12.1. Yasal ve işlemsel bildirimler kayıtlı e-posta, uygulama içi bildirim veya SMS kanallarıyla yapılabilir. Ticari elektronik ileti yalnızca ayrı onay verilmişse gönderilir.

13. Askıya Alma ve Fesih
13.1. Kurallara aykırı kullanımda hesap askıya alınabilir veya sonlandırılabilir.

14. Metin Güncellemeleri
14.1. Metin güncellendiğinde yeni sürüm yayınlanır; kabul gerektiren değişikliklerde yeniden onay istenebilir.

15. Uygulanacak Hukuk
15.1. Türkiye Cumhuriyeti hukuku uygulanır. Tüketici sıfatıyla kullanıcılar için zorunlu tüketici hakları saklıdır.

İletişim: ${LegalCompanyConfig.legalEmail} | Telefon: ${LegalCompanyConfig.supportPhoneDisplay} | Web: ${LegalCompanyConfig.website}
''';
}
