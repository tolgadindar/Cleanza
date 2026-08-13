/// KVKK Aydınlatma Metni v1 — bilgilendirme amaçlı, zorunlu onay kutusu değildir.
library;

import '../../../../config/legal_company_config.dart';

String kvkkNoticeV1Content() {
  return '''
KVKK AYDINLATMA METNİ

Veri Sorumlusu: ${LegalCompanyConfig.legalEntityTitle}
Marka: ${LegalCompanyConfig.brandName}
İletişim: ${LegalCompanyConfig.legalEmail}
Telefon: ${LegalCompanyConfig.supportPhoneDisplay}
Web: ${LegalCompanyConfig.website} | Uygulama: ${LegalCompanyConfig.appUrl}

${LegalCompanyConfig.companyIdentityBlock}

Bu metin 6698 sayılı Kişisel Verilerin Korunması Kanunu (“KVKK”) kapsamında bilgilendirme amaçlıdır. KVKK aydınlatma metni için ayrı bir “kabul” onayı istenmez; hizmetin sunulması için gerekli işlemler ilgili hukuki sebeplere dayanır.

1. İşlenen Veri Kategorileri
- Kimlik ve iletişim: ad-soyad, telefon, e-posta, adres
- Hesap ve kimlik doğrulama: kullanıcı kimliği, oturum kayıtları, doğrulama kodları
- Konum ve adres: hizmet adresi, yaklaşık konum (izin verilmişse)
- İş talebi: hizmet türü, açıklama, fotoğraf/video, zaman tercihi
- Mesajlaşma ve destek: uygulama içi mesajlar, destek talepleri, çağrı kayıtları (varsa)
- Ödeme işlem verisi: tutar, işlem kimliği, ödeme durumu (kart verisi ödeme kuruluşunda tutulur)
- Usta belgeleri: yetkinlik, referans, vergi/finans profili (usta tarafından sağlanan)
- Güvenlik ve cihaz: IP, tarayıcı/uygulama sürümü, hata günlükleri

2. İşleme Amaçları
- Üyelik ve sözleşmenin kurulması/ifası
- Hizmet eşleştirme, teklif, ödeme ve iş tamamlama
- Güvenlik, dolandırıcılık önleme ve kanıt yönetimi
- Müşteri destek ve uyuşmazlık yönetimi
- Yasal yükümlülüklerin yerine getirilmesi
- Açık rıza verilmişse ticari ileti ve isteğe bağlı analitik

3. Hukuki Sebepler
- KVKK m.5/2 (c) sözleşmenin kurulması veya ifası
- KVKK m.5/2 (ç) hukuki yükümlülük
- KVKK m.5/2 (f) meşru menfaat (güvenlik, platform bütünlüğü)
- KVKK m.5/1 açık rıza (pazarlama, zorunlu olmayan çerez/analitik)

4. Aktarım ve Alıcılar
- Hizmet sağlayıcılar (ödeme kuruluşu, barındırma, bildirim)
- Hukuki zorunluluk halinde yetkili kamu kurumları
- Yurt dışı aktarım gerektiğinde KVKK m.9 şartları uygulanır

5. Saklama
- Veriler amaç için gerekli süre ve yasal zamanaşımı boyunca saklanır; süre sonunda silinir, anonimleştirilir veya arşivlenir.

6. İlgili Kişi Hakları
- KVKK m.11 kapsamındaki haklarınızı ${LegalCompanyConfig.legalEmail} adresine veya uygulama içi destek kanallarına başvurarak kullanabilirsiniz.
''';
}
