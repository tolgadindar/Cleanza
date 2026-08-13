/// Platform Kullanıcı Sözleşmesi v2.
library;

import '../../../../config/legal_company_config.dart';

String platformTermsV2Content() {
  return '''
PLATFORM KULLANICI SÖZLEŞMESİ

1. Taraflar
1.1. İşbu sözleşme; ${LegalCompanyConfig.legalEntityTitle} (“${LegalCompanyConfig.brandName}”, “Platform”) ile ${LegalCompanyConfig.appUrl} ve mobil uygulamalar üzerinden hesap oluşturan gerçek veya tüzel kişi kullanıcı (“Kullanıcı”) arasında akdedilir.
1.2. Kullanıcı; müşteri, usta/hizmet sağlayıcı, keşif operatörü, ekip lideri, ekip üyesi veya kurumsal yetkili temsilci sıfatıyla platformu kullanabilir.

2. Platformun Rolü
2.1. Standart hizmet taleplerinde ${LegalCompanyConfig.brandName}; müşteriler ile kendi nam ve hesabına hizmet sunan bağımsız hizmet sağlayıcıların talep, keşif, teklif, sözleşme, ödeme, uygulama, kanıt, kalite kontrolü ve teslim süreçlerini yürüttüğü dijital hizmet platformudur. ${LegalCompanyConfig.brandName}, işlem belgesinde aksi açıkça belirtilmedikçe hizmeti fiilen yerine getiren usta veya yüklenici değildir; hizmeti fiilen yerine getiren taraf, ilgili teklif ve iş emrinde belirtilen bağımsız hizmet sağlayıcı veya ekiptir.
2.2. Proje Masası veya ayrıca imzalanan yönetilen proje sözleşmesi kapsamındaki büyük projelerde ${LegalCompanyConfig.brandName}, yalnızca sözleşmede açıkça belirtilen ölçüde koordinasyon veya danışmanlık rolü üstlenebilir. Bu durumda rol sınırları ilgili proje sözleşmesinde ayrıca tanımlanır.
2.3. ${LegalCompanyConfig.brandName}, ustanın bağımsız işletme/işletmeci statüsünü ortadan kaldırmaz; usta kendi mesleki yeterliliği, sigortası, vergi yükümlülükleri ve saha güvenliğinden sorumludur.

3. Hesap Oluşturma ve Güvenlik
3.1. Kullanıcı; doğru ve güncel bilgiler vermek, kendi adına veya yetkili olduğu kurum adına işlem yapmak, hesabını üçüncü kişilere kullandırmamak, şifre ve doğrulama bilgilerini korumak ve yetkisiz erişimi derhal ${LegalCompanyConfig.legalEmail} üzerinden bildirmekle yükümlüdür.

4. Çalışma Alanları
4.1. Aynı kullanıcı hesabı, kullanıcının yetkili olması hâlinde müşteri, hizmet sağlayıcı, ekip veya kurumsal çalışma alanlarına erişebilir.
4.2. Her çalışma alanının yetkileri ve sorumlulukları ayrıdır; bir rolde sahip olunan yetki, başka bir rolde otomatik olarak kullanılamaz.

5. Hizmet Talebi, Teklif ve İş Akışı
5.1. Müşteri, talep formunda hizmet türü, adres, zaman tercihi ve kapsamı doğru şekilde bildirmelidir.
5.2. Ustalar bağımsız teklif verir; müşteri teklifi kabul etmeden bağlayıcı sözleşme doğmaz.
5.3. Adres ve iletişim bilgileri, iş tamamlanana veya platform kurallarındaki süre dolana kadar gizlilik kurallarına tabidir. Taraflar platform dışına yönlendirme veya ödeme talep edemez.

6. Ücretler, Platform Payı ve Keşif
6.1. Müşteriye gösterilen toplam ücret; hizmet bedeli, vergiler, platform hizmet/discovery ücretleri ve varsa keşif bedelini ayrı ayrı gösteren ön bilgilendirme ekranında sunulur.
6.2. Keşif gerektiren işlerde keşif ücreti ve sonrasındaki ana iş bedeli ayrı kalemler hâlinde açıklanır.
6.3. Aşamalı ödeme önerildiğinde her aşamanın tutarı ve koşulları ödeme öncesi gösterilir.

7. İptal, Cayma ve İade
7.1. Tüketici mevzuatından doğan zorunlu haklar saklıdır.
7.2. Hizmetin ifasına başlanmış veya anında ifa edilen dijital/kişiye özel hizmetlerde cayma istisnaları ilgili mevzuat çerçevesinde uygulanır.
7.3. İptal ve cayma talepleri uygulama içi kanal, ${LegalCompanyConfig.legalEmail} veya ${LegalCompanyConfig.supportPhoneDisplay} üzerinden iletilebilir.

8. Hizmet Kanıtı ve OTP ile Tamamlama
8.1. İş tamamlama sürecinde fotoğraf, rapor ve OTP doğrulama gibi kanıt adımları uygulanabilir.
8.2. OTP onayı, müşterinin teslim aldığını beyan ettiği anı kayıt altına alır; uyuşmazlık hâlinde delil niteliği taşıyabilir. Bu onay, kanundan doğan ayıplı hizmet ve tüketici haklarını ortadan kaldırmaz.

9. Elektronik Kayıtlar
9.1. Kullanıcı; sözleşme kabullerinin, tekliflerin, ödemelerin, mesajların, zaman kayıtlarının, konum ve görev hareketlerinin, fotoğraf ve videoların, kanıtların, OTP ve teslim kayıtlarının hizmetin yürütülmesi, güvenlik, uyuşmazlık incelemesi ve hukuki yükümlülükler amacıyla kaydedilebileceğini kabul eder.

10. Yasaklı Kullanım
10.1. Aşağıdaki davranışlar yasaktır: platform üzerinden tanışılan tarafı kayıt dışı iş veya ödemeye yönlendirmek; komisyon veya hizmet bedelini dolanmak; sahte belge, teklif, kanıt veya değerlendirme oluşturmak; yanlış konum, varış, başlangıç veya bitiş kaydı girmek; başkasına ait hesaba erişmek; tehdit, taciz veya ayrımcılık yapmak; kişisel verileri yetkisiz kullanmak; sistemi kötüye kullanmak; platformun güvenlik önlemlerini aşmaya çalışmak.

11. Uyuşmazlık ve Destek
11.1. Taraflar öncelikle platform içi şikâyet/destek kanallarını kullanır.
11.2. Tüketici uyuşmazlıklarında yasal başvuru yolları saklıdır.

12. Sorumluluk Sınırları
12.1. ${LegalCompanyConfig.brandName}, aracı olduğu standart işlerde hizmetin fiili icrasından doğrudan sorumlu değildir; ancak mevzuattan veya kasıtlı/hileli davranıştan doğan sorumlulukları saklıdır.
12.2. Platformun kesintisiz çalışacağı garanti edilmez; makul teknik bakım ve güvenlik önlemleri alınır.

13. Kişisel Veriler
13.1. Kişisel veriler KVKK Aydınlatma Metni ve Gizlilik/Çerez Politikası kapsamında işlenir.

14. Bildirimler
14.1. Yasal ve işlemsel bildirimler kayıtlı e-posta, uygulama içi bildirim veya SMS kanallarıyla yapılabilir. Ticari elektronik ileti yalnızca ayrı onay verilmişse gönderilir.

15. Askı ve Fesih
15.1. Güvenlik, dolandırıcılık, belge sahteciliği veya hukuka aykırılık şüphesinde hesap veya belirli işlem yetkileri geçici olarak sınırlandırılabilir.
15.2. Kalıcı hesap kapatma veya ağır yaptırım kararları, somut kayıtların incelenmesi ve ilgili kullanıcıya açıklama hakkı verilmesinden sonra uygulanır.

16. Metin Güncellemeleri
16.1. Metin güncellendiğinde yeni sürüm yayınlanır; kabul gerektiren değişikliklerde yeniden onay istenebilir.

17. Uygulanacak Hukuk
17.1. Türkiye Cumhuriyeti hukuku uygulanır. Tüketici sıfatıyla kullanıcılar için zorunlu tüketici hakları saklıdır.

İletişim: ${LegalCompanyConfig.legalEmail} | Telefon: ${LegalCompanyConfig.supportPhoneDisplay} | Web: ${LegalCompanyConfig.website}
''';
}
