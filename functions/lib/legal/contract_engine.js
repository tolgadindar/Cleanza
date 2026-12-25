"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__legalTestHelpers = exports.cleanupLegalTestData = exports.exportLegalDisputeBundle = exports.createLegalDisputeCase = exports.createContractChangeOrder = exports.verifyLegalDocumentHash = exports.acceptLegalDocument = exports.generateLegalDocumentInstance = exports.seedLegalTestTemplates = void 0;
/**
 * Cleanza Contract / Legal Document Engine (server).
 *
 * Sample template text is NOT attorney-approved for production.
 * Only legalReviewStatus === 'approved_for_production' may be used for real data.
 * Test data may use 'approved_for_test'.
 *
 * PDF generation: not implemented yet — HTML snapshot + SHA-256 only.
 * Email copy delivery: pending_email_integration; in-app access preserved.
 */
const crypto_1 = require("crypto");
const https_1 = require("firebase-functions/v2/https");
const callable_regions_1 = require("../config/callable_regions");
const firestore_1 = require("firebase-admin/firestore");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const legal_company_config_1 = require("../config/legal_company_config");
const db = () => (0, admin_sdk_1.adminFirestore)();
const ATTORNEY_BANNER = 'Bu metin hukukçu incelemesinden geçmemiştir. Gerçek kullanıcı işlemlerinde yayınlanamaz.';
function sha256(content) {
    return (0, crypto_1.createHash)('sha256').update(content, 'utf8').digest('hex');
}
function requireAuth(request) {
    const uid = request.auth?.uid;
    if (!uid) {
        throw new https_1.HttpsError('unauthenticated', 'Oturum gerekli.');
    }
    return uid;
}
async function isPrivilegedLegalAdmin(uid) {
    const userSnap = await db().collection('users').doc(uid).get();
    const staffSnap = await db().collection('staff').doc(uid).get();
    const user = userSnap.data() ?? {};
    const staff = staffSnap.data() ?? {};
    if (user['isAdmin'] === true)
        return true;
    const role = String(staff['role'] ?? '').toLowerCase();
    if (role === 'admin' || role === 'owner' || role === 'super_admin')
        return true;
    const perms = staff['permissions'] ?? {};
    return (perms['legal_template_approve_production'] === true ||
        perms['legalTemplateApproveProduction'] === true);
}
function substitute(template, data) {
    const missing = [];
    const content = template.replace(/\{\{([a-zA-Z0-9_.]+)\}\}/g, (_, key) => {
        const value = (data[key] ?? '').trim();
        if (!value) {
            missing.push(key);
            return `{{${key}}}`;
        }
        return value;
    });
    return { content, missing: [...new Set(missing)] };
}
/**
 * Real, lawyer-approved content for the documents that already carry real
 * text on the Flutter side (lib/core/legal/legal_template_catalog.dart,
 * approvedForProduction — operator-confirmed 2026-08-03). This backend
 * engine is the actual content source for legalDocumentInstances shown at
 * acceptance gates (see LegalDocumentPrepare._prepareOne), so it must stay
 * in sync with the Flutter catalog rather than fall back to the generic
 * `mk()` skeleton placeholder below.
 */
// Shared with `terms_of_use` below — both document types render the same
// operator-confirmed Platform Kullanıcı Sözleşmesi text (see
// public_account_create's matrix row, which requires both types as
// separate checklist entries; the Dart release-track catalog's `termsOfUse`
// entry stays test-only on purpose and points here as the real source —
// lib/core/legal/legal_template_catalog.dart).
const PLATFORM_MEMBERSHIP_AGREEMENT_CONTENT = `PLATFORM KULLANICI SÖZLEŞMESİ

1. Taraflar
1.1. İşbu sözleşme; ${legal_company_config_1.LegalCompanyConfig.legalEntityTitle} (“${legal_company_config_1.LegalCompanyConfig.brandName}”, “Platform”) ile ${legal_company_config_1.LegalCompanyConfig.appUrl} ve mobil uygulamalar üzerinden hesap oluşturan gerçek veya tüzel kişi kullanıcı (“Kullanıcı”) arasında akdedilir.
1.2. Kullanıcı; müşteri, usta/hizmet sağlayıcı, keşif operatörü, ekip lideri, ekip üyesi veya kurumsal yetkili temsilci sıfatıyla platformu kullanabilir.

2. Platformun Rolü
2.1. Standart hizmet taleplerinde ${legal_company_config_1.LegalCompanyConfig.brandName}; müşteriler ile kendi nam ve hesabına hizmet sunan bağımsız hizmet sağlayıcıların talep, keşif, teklif, sözleşme, ödeme, uygulama, kanıt, kalite kontrolü ve teslim süreçlerini yürüttüğü dijital hizmet platformudur. ${legal_company_config_1.LegalCompanyConfig.brandName}, işlem belgesinde aksi açıkça belirtilmedikçe hizmeti fiilen yerine getiren usta veya yüklenici değildir; hizmeti fiilen yerine getiren taraf, ilgili teklif ve iş emrinde belirtilen bağımsız hizmet sağlayıcı veya ekiptir.
2.2. Proje Masası veya ayrıca imzalanan yönetilen proje sözleşmesi kapsamındaki büyük projelerde ${legal_company_config_1.LegalCompanyConfig.brandName}, yalnızca sözleşmede açıkça belirtilen ölçüde koordinasyon veya danışmanlık rolü üstlenebilir. Bu durumda rol sınırları ilgili proje sözleşmesinde ayrıca tanımlanır.
2.3. ${legal_company_config_1.LegalCompanyConfig.brandName}, ustanın bağımsız işletme/işletmeci statüsünü ortadan kaldırmaz; usta kendi mesleki yeterliliği, sigortası, vergi yükümlülükleri ve saha güvenliğinden sorumludur.

3. Hesap Oluşturma ve Güvenlik
3.1. Kullanıcı; doğru ve güncel bilgiler vermek, kendi adına veya yetkili olduğu kurum adına işlem yapmak, hesabını üçüncü kişilere kullandırmamak, şifre ve doğrulama bilgilerini korumak ve yetkisiz erişimi derhal ${legal_company_config_1.LegalCompanyConfig.legalEmail} üzerinden bildirmekle yükümlüdür.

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
7.3. İptal ve cayma talepleri uygulama içi kanal, ${legal_company_config_1.LegalCompanyConfig.legalEmail} veya ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay} üzerinden iletilebilir.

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
12.1. ${legal_company_config_1.LegalCompanyConfig.brandName}, aracı olduğu standart işlerde hizmetin fiili icrasından doğrudan sorumlu değildir; ancak mevzuattan veya kasıtlı/hileli davranıştan doğan sorumlulukları saklıdır.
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

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay} | Web: ${legal_company_config_1.LegalCompanyConfig.website}
`;
const REAL_CONTENT = {
    terms_of_use: PLATFORM_MEMBERSHIP_AGREEMENT_CONTENT,
    cleanza_constitution: `# Cleanza İlkeleri (v1.0)

1. Kapsam belirlenmeden iş başlamaz.
2. Herkes yalnızca yetkili olduğu işi yapar.
3. İşler doğru sırada ve bağımlılıklara göre yapılır.
4. Moloz tahliyesi ve inşaat sonrası temizlik ayrı işlerdir.
5. Fiyat, kapsam ve sorumluluklar gizlenmez.
6. Platform dışı anlaşma ve delil sistemini devre dışı bırakma yasaktır.
7. Gerekli işlerde dijital kanıt zorunludur.
8. Kapsam, fiyat, süre ve malzeme değişiklikleri ayrı onay gerektirir.
9. OTP yalnızca tanımlı teslim/kabul olayını kanıtlar.
10. Keşif operatörü tarafsız olmalıdır.
11. Ekip üyeliği otomatik görev kabulü değildir.
12. Çakışan görev ve habersiz görevlendirme yasaktır.
13. Acil müdahalenin geçici veya kalıcı niteliği açıklanmalıdır.
14. Kişisel veriler amaçla sınırlı işlenir.
15. Güvenlik ticari kazançtan önce gelir.
16. Yaptırımlar gerekçeli, ölçülü ve itiraza açık olmalıdır.
17. Müşteri, sağlayıcı ve ekip yalnızca açıkça kabul ettikleri kapsamdan sorumludur.
18. Değiştirilen anlaşmalar geçmişe etkili olarak değiştirilemez.

Bu belge işlem sözleşmelerinin yerine geçmez; operasyonel ilkeleri açıklar.
`,
    platform_membership_agreement: PLATFORM_MEMBERSHIP_AGREEMENT_CONTENT,
    kvkk_information_notice: `KVKK AYDINLATMA METNİ

1. Veri Sorumlusu
6698 sayılı Kişisel Verilerin Korunması Kanunu ("KVKK") kapsamında veri sorumlusu:

${legal_company_config_1.LegalCompanyConfig.legalEntityTitle}
MERSİS: ${legal_company_config_1.LegalCompanyConfig.mersisNumber}
Adres: ${legal_company_config_1.LegalCompanyConfig.registeredAddress}
E-posta: ${legal_company_config_1.LegalCompanyConfig.legalEmail}
KEP: ${legal_company_config_1.LegalCompanyConfig.kepAddress}
Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}

2. İlgili Kişi Grupları
Bu metin; müşteriler, müşteri adayları, hizmet sağlayıcılar ve adayları, ekip üyeleri, kurumsal hesap temsilcileri, web ve mobil uygulama ziyaretçileri, destek ve şikâyet başvurusu yapan kişiler için uygulanır. Çalışanlar, keşif operatörleri ve diğer personel için ayrıca çalışan/çalışan adayı aydınlatma metni düzenlenir.

3. İşlenen Kişisel Veriler

3.1. Kimlik verileri: Ad, soyad, doğum tarihi, kullanıcı kimliği; hizmet sağlayıcılarda gerekli olması hâlinde kimlik, vergi ve ticaret sicili bilgileri.
3.2. İletişim verileri: Telefon, e-posta, hizmet adresi, fatura adresi, KEP ve destek iletişim bilgileri.
3.3. Hesap ve doğrulama verileri: Kullanıcı ID, rol, üyelik tarihi, parola özeti, OTP, oturum ve doğrulama kayıtları, Google veya diğer giriş sağlayıcılarından alınan yetkilendirme bilgileri.
3.4. Müşteri işlem verileri: Hizmet talebi, teklif, sipariş, sözleşme, randevu, iş durumu, iptal, iade, değerlendirme ve destek kayıtları.
3.5. Finansal işlem verileri: Ödeme tutarı, işlem numarası, ödeme durumu, iade, hak ediş, fatura ve muhasebe bilgileri. Tam kart numarası ve kart güvenlik kodu ${legal_company_config_1.LegalCompanyConfig.brandName} tarafından saklanmaz; yetkili ödeme kuruluşunca işlenir.
3.6. Mesleki ve ticari veriler: Hizmet kategorisi, deneyim, mesleki yeterlilik, ruhsat, sertifika, referans, işletme, vergi, banka hesabı ve sigorta bilgileri.
3.7. Konum verileri: Hizmet adresi, yaklaşık hizmet bölgesi ve açık izin verilmesi hâlinde aktif iş sürecindeki cihaz konumu.
3.8. Görsel ve işitsel veriler: Profil fotoğrafı, hizmet öncesi/sonrası fotoğraf ve video, destek kapsamında gönderilen görseller ve önceden bilgilendirme yapılması hâlinde çağrı kayıtları.
3.9. İşlem güvenliği verileri: IP adresi, cihaz ve tarayıcı bilgisi, oturum, hata, işlem, güvenlik ve dolandırıcılık önleme kayıtları.
3.10. Hukuki işlem verileri: Şikâyet, ihtar, dava, icra, resmi makam yazışması, uyuşmazlık ve delil kayıtları.
3.11. Pazarlama ve tercih verileri: Ticari ileti onayı, ret kaydı, kampanya tercihi ve isteğe bağlı analiz tercihleri.

4. İşleme Amaçları ve Hukuki Sebepler

4.1. Üyelik ve hesabın yönetimi — Amaç: Hesap oluşturma, kimlik doğrulama, rol ve yetki yönetimi. Hukuki sebep: KVKK m.5/2-c sözleşmenin kurulması veya ifası; m.5/2-f meşru menfaat; gerektiğinde m.5/2-ç hukuki yükümlülük.
4.2. Hizmet eşleştirme ve sözleşmenin ifası — Amaç: Talep oluşturma, teklif, randevu, adres paylaşımı, hizmet takibi ve tamamlanma. Hukuki sebep: KVKK m.5/2-c.
4.3. Ödeme, faturalandırma ve muhasebe — Amaç: Tahsilat, hak ediş, iade, fatura ve mali yükümlülükler. Hukuki sebep: KVKK m.5/2-c ve m.5/2-ç.
4.4. Güvenlik ve dolandırıcılığın önlenmesi — Amaç: Sahte hesap, yetkisiz erişim, belge sahteciliği, ödeme riski ve kötüye kullanımın tespiti. Hukuki sebep: KVKK m.5/2-f; somut olayda m.5/2-e bir hakkın tesisi, kullanılması veya korunması.
4.5. Hizmet kanıtı ve uyuşmazlık yönetimi — Amaç: OTP, fotoğraf, rapor, mesaj ve işlem kayıtlarıyla şikâyetlerin incelenmesi ve hakların korunması. Hukuki sebep: KVKK m.5/2-c, m.5/2-e ve m.5/2-f.
4.6. Hizmet sağlayıcı doğrulaması — Amaç: Mesleki yeterlilik, vergi, işletme, referans ve gerekli belgelerin kontrolü. Hukuki sebep: KVKK m.5/2-c, m.5/2-ç, m.5/2-e ve m.5/2-f. Özel nitelikli veri içeren belgeler yalnızca KVKK m.6 kapsamındaki uygun işleme şartının bulunması ve gerekli güvenlik tedbirlerinin alınması hâlinde işlenir.
4.7. Destek ve iletişim — Amaç: Talep, şikâyet ve bilgi isteklerinin karşılanması. Hukuki sebep: KVKK m.5/2-c, m.5/2-e ve m.5/2-f.
4.8. İşlemsel bildirimler — Amaç: Teklif, randevu, ödeme, iptal, iade, güvenlik ve hizmet durumu bildirimi. Hukuki sebep: KVKK m.5/2-c ve m.5/2-ç.
4.9. Pazarlama — Amaç: Kampanya, indirim ve tanıtım gönderimi. Hukuki sebep: Gerekli hâllerde açık rıza ve 6563 sayılı Kanun kapsamındaki ticari elektronik ileti onayı.
4.10. İsteğe bağlı analiz ve çerezler — Amaç: Kullanım analizi ve zorunlu olmayan performans ölçümü. Hukuki sebep: Açık rıza.

5. Toplama Yöntemleri
Kişisel veriler; web ve mobil uygulama formları, hesap ve doğrulama sistemleri, mesajlaşma ve destek kanalları, ödeme kuruluşları, hizmet sağlayıcı başvuruları, fotoğraf/video/OTP/konum kayıtları, çerez ve mobil SDK'lar, yetkili kamu kurumları ve hukuka uygun üçüncü taraf kaynaklar üzerinden otomatik veya veri kayıt sisteminin parçası olmak kaydıyla otomatik olmayan yollarla elde edilebilir.

6. Aktarım Yapılan Alıcı Grupları

6.1. İşlemin karşı tarafına: Müşteri ile seçilen hizmet sağlayıcı arasında sözleşmenin kurulması ve hizmetin ifası için gerekli kimlik, iletişim, adres ve iş bilgileri aktarılır.
6.2. Ödeme ve finans kuruluşlarına: Ödeme, iade, sahtecilik kontrolü ve muhasebe amacıyla yetkili ödeme kuruluşları ve bankalara aktarılır.
6.3. Teknoloji tedarikçilerine: Barındırma, veri tabanı, kimlik doğrulama, SMS, e-posta, push bildirim, harita, destek, hata kaydı ve güvenlik hizmeti sağlayıcılarına aktarılabilir.
6.4. Danışmanlara: Hukuk, mali müşavirlik, denetim, siber güvenlik ve sigorta hizmeti sağlayıcılarına aktarılabilir.
6.5. Yetkili kurumlara: Kanuni yükümlülük veya usulüne uygun talep hâlinde mahkemeler, kolluk, vergi idaresi, Ticaret Bakanlığı, KVKK ve diğer yetkili kurumlara aktarılabilir.

7. Yurt Dışına Aktarım
Yurt dışına kişisel veri aktarımı, yalnızca KVKK m.9 ve ilgili yönetmelikteki şartlardan birinin bulunması hâlinde gerçekleştirilir. Platform altyapısında kullanılan bulut barındırma, veri tabanı ve kimlik doğrulama hizmeti (Google/Firebase) yurt dışında (ABD merkezli) işlenmektedir; ödeme (iyzico) ve SMS (Netgsm) hizmet sağlayıcıları Türkiye'de yerleşiktir. Yeterlilik kararı bulunmayan aktarımda uygun güvence olarak standart sözleşme kullanılması hâlinde gerekli Kurum bildirimi yapılır.

8. Saklama Süreleri

Üyelik ve hesap verileri: Hesap süresince; kapanıştan sonra 3 yıl, yasal kayıtlar hariç.
Sözleşme, teklif, ödeme ve fatura kayıtları: İlgili mali ve ticari mevzuata göre 5 veya 10 yıl.
Standart iş fotoğrafı, video, OTP ve hizmet kanıtları: İş tamamlandıktan sonra 3 yıl; uyuşmazlık varsa kesin sonuç ve ilgili zamanaşımı sonuna kadar.
Aktif iş konum kayıtları: İş süreci ve en fazla 90 gün; olay/uyuşmazlık varsa sonuçlanana kadar ayrıştırılmış biçimde.
Güvenlik, IP ve oturum kayıtları: Kayıt tarihinden itibaren 2 yıl; olay varsa inceleme süresince.
Destek ve çağrı kayıtları: 6 ay; şikâyet veya uyuşmazlık varsa sonuçlanana kadar.
Reddedilen hizmet sağlayıcı başvurusu: Retten itibaren 1 yıl.
Onaylanan hizmet sağlayıcı belgeleri: Üyelik süresince ve kapanıştan sonra 3 yıl; yasal kayıtlar hariç.
Ticari ileti onay ve ret kayıtları: İlgili mevzuatta öngörülen süreler boyunca.

İşleme sebebi ortadan kalkan veriler silinir, yok edilir veya anonim hâle getirilir.

9. İlgili Kişinin Hakları
KVKK m.11 kapsamında ilgili kişi; kişisel verisinin işlenip işlenmediğini öğrenme, işlenmişse bilgi talep etme, işleme amacını öğrenme, yurt içinde/dışında aktarıldığı üçüncü kişileri bilme, eksik/yanlış işlenen verilerin düzeltilmesini isteme, kanuni şartlarla silme/yok etme isteme, düzeltme/silme/yok etme işlemlerinin aktarılan üçüncü kişilere bildirilmesini isteme, münhasıran otomatik sistem analiziyle aleyhine sonuç çıkmasına itiraz etme ve kanuna aykırı işleme nedeniyle zararının giderilmesini isteme haklarına sahiptir.

10. Başvuru Usulü
Başvurular; yazılı olarak şirket adresine, güvenli elektronik imza veya mobil imzayla, sistemde kayıtlı e-posta adresiyle ${legal_company_config_1.LegalCompanyConfig.legalEmail} adresine, ${legal_company_config_1.LegalCompanyConfig.kepAddress} KEP adresine veya uygulama içindeki KVKK Başvuru Formu üzerinden iletilebilir. Başvuruda ad-soyad, T.C. kimlik numarası (veya yabancılar için pasaport/kimlik numarası), tebligata esas adres, varsa e-posta/telefon, talep konusu ve destekleyici bilgi/belgeler bulunmalıdır. Başvurular niteliğine göre en kısa sürede ve en geç otuz gün içinde sonuçlandırılır.
`,
    commercial_communication_consent: `# Ticari Elektronik İleti Onayı

${legal_company_config_1.LegalCompanyConfig.legalEntityTitle} / ${legal_company_config_1.LegalCompanyConfig.brandName} tarafından kampanya, indirim, yeni hizmet, fırsat, tanıtım ve pazarlama içerikli ticari elektronik ileti gönderilmesine ilişkin kullanıcı tercihi bu belge ile kayıt altına alınır.

## Kanallar
SMS, e-posta, telefon araması ve pazarlama amaçlı push bildirim ayrı ayrı seçilebilir.

## Onay Zorunlu Değildir
Onay vermek zorunlu değildir. Onay verilmemesi üyeliği, teklif almayı, ödeme yapmayı veya hizmet kullanmayı engellemez.

## İşlemsel Bildirimler Ayrıdır
Randevu, teklif, ödeme, güvenlik, OTP, iptal, iade ve iş durumu gibi işlemsel bildirimler pazarlama onayından bağımsız olarak gönderilebilir.

## Tercihin Geri Alınması
Ticari ileti tercihi; İleti Yönetim Sistemi (İYS), uygulamadaki Hukuki Metinler > İletişim Tercihleri bölümü, her iletideki ücretsiz ret yöntemi veya ${legal_company_config_1.LegalCompanyConfig.legalEmail} üzerinden geri alınabilir. Ret bildirimi sonrasında ilgili kanaldaki pazarlama iletileri mevzuatta öngörülen süre içinde durdurulur.

## Kayıt
Onay, ret ve gönderim kayıtları yasal yükümlülüklerin yerine getirilmesi ve onayın ispatı amacıyla saklanır. Onay tarihi, kanal tercihleri ve onay kaynağı (uygulama/web/İYS) her kullanıcı için ayrı ayrı kaydedilir.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    trust_and_safety_policy: `# Güven ve Güvenlik İlkeleri

## 1. Amaç
Bu politika; müşteri, hizmet sağlayıcı (usta), keşif operatörü, ekip üyeleri ve kurumsal kullanıcılar için ${legal_company_config_1.LegalCompanyConfig.brandName} üzerinde güvenli bir ortam sağlamak amacıyla uygulanan kurallar, yasaklı davranışlar ve yaptırım ilkelerini düzenler.

## 2. Yasaklı Davranışlar
Aşağıdaki davranışlar platformda yasaktır:
- Platform üzerinden tanışılan tarafı kayıt dışı iş veya ödemeye yönlendirmek,
- Komisyon veya hizmet bedelini dolanmak,
- Sahte belge, teklif, kanıt veya değerlendirme oluşturmak,
- Yanlış konum, varış, başlangıç veya bitiş kaydı girmek,
- Başkasına ait hesaba erişmek,
- Tehdit, taciz veya ayrımcılık yapmak,
- Kişisel verileri yetkisiz kullanmak,
- Sistemi kötüye kullanmak veya platformun güvenlik önlemlerini aşmaya çalışmak.

## 3. Belge ve Kimlik Doğruluğu
Hizmet sağlayıcılar; kimlik, iletişim, vergi, mesleki yeterlilik, ruhsat, sertifika ve hizmet bölgesi bilgilerinin doğru ve güncel olduğunu taahhüt eder. Süresi dolan veya yanlış olduğu belirlenen belge nedeniyle ilgili kategori yetkisi askıya alınabilir.

## 4. Adres ve Veri Güvenliği
Tam adres ve müşteri iletişim bilgileri yalnızca atanmış işin yürütülmesi amacıyla kullanılabilir; kopyalanamaz, başka işlerde kullanılamaz, iş sona erdikten sonra erişilmeye çalışılamaz.

## 5. Askıya Alma ve Fesih
Güvenlik, dolandırıcılık, belge sahteciliği veya hukuka aykırılık şüphesinde hesap veya belirli işlem yetkileri geçici olarak sınırlandırılabilir. Kalıcı hesap kapatma veya ağır yaptırım kararları, somut kayıtların incelenmesi ve ilgili kullanıcıya açıklama hakkı verilmesinden sonra uygulanır.

## 6. Yaptırım İlkeleri
Yaptırımlar gerekçeli, ölçülü ve itiraza açıktır; nihai karar insan incelemesi ve ilgili sözleşmeler çerçevesinde verilir. İtiraz süreci için bkz. Şikâyet ve İtiraz Politikası.

## 7. Olay Bildirimi
Güvenlik veya kaliteyle ilgili bir olay yaşandığında kullanıcı, uygulama içindeki "Sorun Bildir" alanını kullanarak bildirimde bulunabilir. Gerekli görülmesi hâlinde hakediş bekletme, görev erişimini sınırlandırma veya adres erişimini kaldırma gibi geçici tedbirler uygulanabilir.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    complaint_and_appeal_policy: `# Şikâyet ve İtiraz Politikası

## 1. Amaç
Bu politika; müşteri, hizmet sağlayıcı, keşif operatörü ve ekip üyelerinin ${legal_company_config_1.LegalCompanyConfig.brandName} üzerinden şikâyet bildirebileceği, süreçlerin nasıl inceleneceği ve alınan kararlara nasıl itiraz edilebileceği kuralları düzenler.

## 2. Şikâyet Bildirim Kanalları
Şikâyet ve olay bildirimleri şu kanallardan yapılabilir:
- Uygulama içindeki "Sorun Bildir" alanı,
- E-posta: ${legal_company_config_1.LegalCompanyConfig.legalEmail},
- Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}.

## 3. İnceleme Süreci
Bildirilen şikâyet veya olay; ilgili kayıtlar (kanıtlar, mesajlar, zaman ve konum kayıtları) incelenerek değerlendirilir. İnceleme sırasında hakediş bekletme, görev erişimini sınırlandırma veya adres erişimini kaldırma gibi geçici tedbirler uygulanabilir. Nihai karar insan incelemesi ile verilir.

## 4. İtiraz Hakkı
Bir yaptırım veya karardan etkilenen kullanıcı, kararın gerekçesini öğrenme ve karara itiraz etme hakkına sahiptir. İtirazlar, şikâyetle aynı kanallardan iletilebilir ve ayrı bir inceleme ile sonuçlandırılır.

## 5. Tüketici Başvuru Hakları
Bu politika kapsamındaki inceleme, tüketicinin yürürlükteki mevzuattan doğan yasal başvuru ve şikâyet haklarını ortadan kaldırmaz.

## 6. Kayıt ve Şeffaflık
Şikâyet, itiraz ve bunlara ilişkin kararlar; ilgili işlem, kullanıcı ve tarih bilgisiyle birlikte kayıt altına alınır.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    prohibited_conduct_policy: `# Yasaklı Davranış Politikası

## 1. Amaç ve Kapsam
Bu politika; müşteri, hizmet sağlayıcı (usta), keşif operatörü, ekip lideri, ekip üyesi ve kurumsal kullanıcılar dahil ${legal_company_config_1.LegalCompanyConfig.brandName} üzerindeki tüm kullanıcılar için geçerli yasaklı davranışları düzenler ve Güven ve Güvenlik İlkeleri ile birlikte uygulanır.

## 2. Platform Dışına Yönlendirme ve Ücret Kaçırma
Platform üzerinden tanışılan tarafı kayıt dışı işe, ödemeye veya iletişime yönlendirmek; komisyon, hizmet bedeli veya keşif ücretini platform dışı yollarla dolanmak yasaktır.

## 3. Sahtecilik
Sahte belge, kimlik, mesleki yeterlilik kanıtı, teklif, keşif raporu, fotoğraf, video, değerlendirme veya OTP/teslim kaydı oluşturmak, değiştirmek veya kullanmak yasaktır.

## 4. Kayıt ve Konum Manipülasyonu
Yanlış konum, varış, başlangıç, ilerleme veya bitiş kaydı girmek; sistemi otomatik araçlarla veya sahte cihaz/konum bilgisiyle kullanmaya çalışmak yasaktır.

## 5. Hesap ve Erişim İhlalleri
Başkasına ait hesaba yetkisiz erişmek, hesap veya doğrulama bilgilerini üçüncü kişiyle paylaşmak ya da başkası adına işlem yapmak yasaktır.

## 6. Taciz, Tehdit ve Ayrımcılık
Müşterilere, hizmet sağlayıcılara, keşif operatörlerine, ekip üyelerine veya platform personeline yönelik tehdit, taciz, hakaret veya ayrımcı davranış yasaktır.

## 7. Veri Kötüye Kullanımı
Adres, iletişim veya diğer kişisel verilerin atanan görev amacı dışında kullanılması, kopyalanması veya üçüncü kişiyle paylaşılması yasaktır.

## 8. Tarafsızlık İhlalleri
Keşif operatörü veya ekip lideri sıfatıyla belirli bir tarafı haksız biçimde kayırmak, sistem dışı menfaat sağlamak veya keşif/teklif bulgularını değiştirmek yasaktır.

## 9. Bildirim
Bu politikanın ihlal edildiğine dair şüphe; uygulama içindeki "Sorun Bildir" alanı, ${legal_company_config_1.LegalCompanyConfig.legalEmail} veya ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay} üzerinden bildirilebilir.

## 10. Yaptırım
Bu politikanın ihlali hâlinde uygulanabilecek yaptırımlar Yaptırım Politikasında düzenlenir.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    sanctions_policy: `# Yaptırım Politikası

## 1. Amaç
Bu politika; Yasaklı Davranış Politikası, Güven ve Güvenlik İlkeleri veya ilgili sözleşmelerin ihlali hâlinde uygulanabilecek yaptırımları ve bu yaptırımların hangi ilkelerle belirleneceğini düzenler.

## 2. Yaptırım Türleri
İhlalin niteliğine ve ağırlığına göre aşağıdaki yaptırımlardan biri veya birkaçı uygulanabilir:
- Uyarı,
- Belirli bir işlem veya hizmet kategorisi yetkisinin geçici olarak sınırlandırılması,
- Hakediş veya ödemenin inceleme amacıyla geçici olarak bekletilmesi,
- Görev veya keşif atama önceliğinin düşürülmesi,
- Hesabın geçici olarak askıya alınması,
- Hesabın kalıcı olarak kapatılması.

## 3. Ölçülülük
Yaptırım; ihlalin ağırlığı, tekrarı, kastı ve olası zararı dikkate alınarak ölçülü şekilde belirlenir. Hafif ve kasıtsız ihlallerde öncelikle uyarı uygulanır.

## 4. İnceleme
Yaptırım kararından önce ilgili kayıtlar (mesajlar, kanıtlar, konum ve zaman kayıtları, şikâyetler) incelenir ve mümkün olduğu ölçüde kullanıcının açıklaması istenir. Güvenlik riski taşıyan durumlarda inceleme tamamlanmadan geçici tedbir uygulanabilir.

## 5. Bildirim ve Gerekçe
Kullanıcıya uygulanan yaptırım ve temel gerekçesi, hukuka aykırı bilgi ifşası oluşturmayacak ölçüde bildirilir.

## 6. İtiraz Hakkı
Yaptırımdan etkilenen kullanıcı, Şikâyet ve İtiraz Politikası kapsamında itiraz edebilir. Nihai karar insan incelemesiyle verilir.

## 7. Kalıcı Kapatma
Kalıcı hesap kapatma; ağır, kasıtlı veya tekrarlanan ihlallerde, somut kayıtların incelenmesi ve itiraz hakkının tanınmasından sonra uygulanır.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    privacy_policy: `# Gizlilik Politikası

## 1. Kapsam
Bu Politika, ${legal_company_config_1.LegalCompanyConfig.brandName} web sitesi ve mobil uygulamalarındaki kişisel veri güvenliği hakkında bilgi verir. KVKK kapsamındaki ayrıntılı işleme faaliyetleri KVKK Aydınlatma Metninde açıklanır. Çerezler ve benzeri teknolojiler ayrıca Çerez Politikasında açıklanır.

## 2. Güvenlik İlkeleri
${legal_company_config_1.LegalCompanyConfig.brandName}; yetki ve rol bazlı erişim, çok faktörlü doğrulama, şifreleme, loglama ve olay izleme, yedekleme, erişimlerin periyodik kontrolü, veri minimizasyonu, tedarikçi güvenlik değerlendirmesi ve ihlal müdahale süreci gibi uygun teknik ve idari tedbirleri uygular. Hiçbir elektronik sistemin mutlak güvenliği garanti edilemez; tespit edilen ihlaller ilgili mevzuat kapsamında değerlendirilir ve gerekli bildirimler yapılır.

## 3. Mobil Uygulama İzinleri
Konum, kamera, galeri, mikrofon ve bildirim izinleri ihtiyaç anında ve amaç özelinde talep edilir. İzin verilmemesi, izin gerektirmeyen temel işlevleri engellemez. İzinler cihaz ayarlarından geri alınabilir.

## 4. Üçüncü Taraf Giriş Hizmetleri
Google veya başka bir hesapla giriş kullanıldığında yalnızca giriş için gerekli ve kullanıcıya gösterilen veriler alınır. Üçüncü taraf giriş sağlayıcısının kendi hesap ve güvenlik işlemleri kendi gizlilik koşullarına tabi olabilir.

## 5. Politika Değişiklikleri
Politikanın güncel sürümü ve yürürlük tarihi Platformda yayımlanır. İsteğe bağlı veri işleme kapsamını etkileyen değişikliklerde gerekli hâllerde yeni tercih alınır.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    cookie_policy: `# Çerez Politikası

## 1. Zorunlu Teknolojiler
Zorunlu çerez ve SDK'lar; oturum açma, kullanıcı doğrulama, güvenlik, sepet/işlem devamlılığı, dil ve temel tercih, trafik yönlendirme ve dolandırıcılık önleme amaçlarıyla kullanılabilir. Bu teknolojiler, kullanıcının açıkça talep ettiği hizmetin sunulması için gerekliyse açık rıza aranmaksızın kullanılabilir.

## 2. İsteğe Bağlı Teknolojiler
Analitik, davranış ölçümü, reklam veya zorunlu olmayan kişiselleştirme teknolojileri ancak kullanıcının açık tercihi sonrasında etkinleştirilir. "Yalnızca Zorunlu" seçeneğinin kullanılması temel Platform erişimini engellemez.

## 3. Tercih Ekranı
Çerez bannerında eşit erişilebilirlikte "Yalnızca Zorunlu", "Tümünü Kabul Et" ve "Ayarları Yönet" seçenekleri sunulur. İsteğe bağlı kategoriler varsayılan olarak kapalıdır. Tercih, uygulamadaki Hukuki Metinler > Çerez Tercihleri bölümünden her zaman güncellenebilir.

## 4. Kategoriler
Zorunlu (oturum, kimlik doğrulama, güvenlik), Analitik (kullanım analizi) ve Pazarlama (reklam/kişiselleştirme) kategorileri ayrı ayrı yönetilir. Kullanılan çerez/SDK'ların sağlayıcı, amaç, süre ve hukuki sebep dökümü uygulama içindeki güncel çerez tablosunda yayımlanır.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    customer_framework_agreement: `# Bireysel Müşteri Sözleşmesi

**Taraflar:** ${legal_company_config_1.LegalCompanyConfig.legalEntityTitle} (“${legal_company_config_1.LegalCompanyConfig.brandName}”) ile {{customer.fullName}}
**Tarih:** {{contractDate}}

## 1. Konu
Bu sözleşme; müşterinin ${legal_company_config_1.LegalCompanyConfig.brandName} üzerinden hizmet talebi oluşturması, keşif istemesi, teklifleri incelemesi, usta veya ekip seçmesi, ödeme yapması, işin uygulanmasını takip etmesi, kanıtları değerlendirmesi, düzeltme istemesi, teslim ve uyuşmazlık işlemlerini yürütmesiyle ilgili hak ve yükümlülükleri düzenler.

## 2. Bilgi Verme Yükümlülüğü
Müşteri; işin kapsamını, hizmet adresini, bina veya site kurallarını, erişim şartlarını, güvenlik risklerini, çocuk veya evcil hayvan durumunu, iş yapılmasını etkileyebilecek mevcut hasarları ve gerekli izinleri doğru ve eksiksiz bildirmekle yükümlüdür. Eksik veya yanlış bilgi nedeniyle fiyat, süre veya hizmet yöntemi değişirse keşif veya Değişiklik Emri gerekebilir.

## 3. Tekliflerin Değerlendirilmesi
Teklifler bağımsız hizmet sağlayıcılar tarafından hazırlanır. Müşteri teklifleri kapsam, fiyat, süre, malzeme, garanti ve hizmet sağlayıcının yetki/performansı bakımından değerlendirmelidir.

## 4. Hizmet Alanının Hazırlanması
Müşteri; gerekli erişimi sağlamak, çalışma alanını uygun hâle getirmek, tehlikeli durumları önceden bildirmek, gerekli bina/site izinlerini almak ve çocuk/evcil hayvan güvenliğini sağlamakla yükümlüdür.

## 5. Ek İşler
Onaylanan kapsam dışında ücret veya süre doğuran işler, Değişiklik Emri üzerinden müşteri tarafından onaylanmadan başlatılamaz.

## 6. İnceleme ve Teslim
Hizmet sağlayıcının “Bitirdim” bildirimi, işin otomatik olarak kabul edildiği anlamına gelmez. Müşteri kanıtları inceleyebilir, kapsamla ilgili eksiklikler için düzeltme isteyebilir ve şartlar tamamlandığında OTP ile teslimi onaylayabilir.

## 7. Kötüye Kullanım Yasağı
Müşteri; gerçekte yapılmış işi haksız şekilde inkâr edemez, onaylanmış kapsam dışı ücretsiz iş isteyemez, teslimi kötü niyetle engelleyemez, hizmet sağlayıcıya tehdit veya tacizde bulunamaz.

## 8. Kişisel Veriler ve İletişim
Kişisel veriler KVKK Aydınlatma Metni ve Gizlilik/Çerez Politikası kapsamında işlenir. Bu sözleşme, Platform Kullanıcı Sözleşmesi'nin bir eki niteliğindedir; çelişki hâlinde işlem belgeleri (talep, teklif, iş emri) önceliklidir.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    provider_framework_agreement: `# Hizmet Sağlayıcı / Usta Platform Sözleşmesi

**Taraflar:** ${legal_company_config_1.LegalCompanyConfig.legalEntityTitle} (“${legal_company_config_1.LegalCompanyConfig.brandName}”) ile {{provider.fullName}}
**Tarih:** {{contractDate}}

## 1. Hukuki Statü
Hizmet sağlayıcı, kendi nam ve hesabına çalışan bağımsız gerçek veya tüzel kişidir. Ayrı bir yazılı ilişki bulunmadıkça ${legal_company_config_1.LegalCompanyConfig.brandName}'nın çalışanı, temsilcisi, acentesi veya ortağı değildir. Kendi vergi, sigorta, çalışan, ekipman, mesleki izin ve iş güvenliği yükümlülüklerinden sorumludur.

## 2. Kayıt ve Belge Doğruluğu
Hizmet sağlayıcı; kimlik, iletişim, vergi, mesleki yeterlilik, ruhsat, sertifika, referans ve hizmet bölgesi bilgilerinin doğru ve güncel olduğunu taahhüt eder. Süresi dolan veya yanlış olduğu belirlenen belge nedeniyle ilgili kategori yetkisi askıya alınabilir.

## 3. Teklif Kuralları
Hizmet sağlayıcı teklifte gerçek kapsamı, uygulanabilir fiyatı, tahmini süreyi, malzeme şartlarını, dahil/hariç işleri ve garanti/düzeltme koşullarını açıkça belirtir. Sahte, yanıltıcı, mükerrer veya yerine getirilemeyecek teklif verilemez.

## 4. Görev Devri Yasağı
Hizmet sağlayıcı, kendisine atanmış işi platformun bilgisi ve sistemdeki atama kaydı olmadan üçüncü kişiye devredemez. Ekip çalışması yalnızca sistemde atanmış ekip üyeleriyle yürütülür.

## 5. Adres ve Müşteri Verisi
Tam adres ve müşteri iletişim bilgileri yalnızca atanmış işin yürütülmesi amacıyla kullanılabilir. Hizmet sağlayıcı bu verileri kopyalayamaz, başka işlerde kullanamaz, üçüncü kişiye aktaramaz, iş sona erdikten sonra erişmeye çalışamaz.

## 6. İşin Yürütülmesi
Hizmet sağlayıcı yola çıkış, varış, işe başlangıç, iş öncesi/sonrası kanıt ve bitiş adımlarını gerçeğe uygun kaydeder. İş, mesleki standartlara, iş sağlığı ve güvenliği kurallarına, bina kurallarına ve onaylanan kapsama uygun yürütülür.

## 7. Ek İş
Kapsam dışı iş, malzeme veya ücret yalnızca Değişiklik Emri ile onaylanabilir. Sistem dışında alınan ek ücret platform işlem ve hakediş kapsamına dahil edilmez.

## 8. Kalite ve Düzeltme
Hizmet sağlayıcı, kendi kusurundan kaynaklanan kapsam içi eksik veya ayıplı işi makul süre içinde düzeltmekle yükümlü olabilir.

## 9. Platform Dışı İş Yasağı
Platform üzerinden tanışılan müşteriyle işi veya ödemeyi sistem dışına taşımak yasaktır.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    discovery_operator_framework_agreement: `# Keşif Operatörü Sözleşmesi

**Taraflar:** ${legal_company_config_1.LegalCompanyConfig.legalEntityTitle} (“${legal_company_config_1.LegalCompanyConfig.brandName}”) ile {{provider.fullName}}
**Tarih:** {{contractDate}}

## 1. Operatörün Rolü
Keşif operatörü, işi uygulayan usta veya müşterinin ticari temsilcisi değildir. Görevi; mevcut durumu tarafsız şekilde incelemek, ölçüm yapmak, fotoğraf ve video toplamak, riskleri belirlemek, iş kalemlerini çıkarmak, gerekirse iş paketleri oluşturmak ve keşif raporu hazırlamaktır.

## 2. Tarafsızlık
Keşif operatörü belirli bir ustayı kayıtsız biçimde öne çıkaramaz, müşteri adına usta seçemez, usta adına fiyat taahhüdünde bulunamaz, sistem dışında ücret alamaz ve keşif bulgularını değiştiremez.

## 3. Raporlama
Keşif raporunda ölçümler, mevcut durum, riskler, gerekli işler, malzeme ayrımı, iş sırası, paket bağımlılıkları, fotoğraf ve videolar yer alır.

## 4. Sorumluluk
Operatör gördüğü durumu doğru kaydetmekten sorumludur. Gizli, erişilemeyen veya uzman incelemesi gerektiren durumlar ayrıca belirtilir. Keşif raporu, erişilemeyen veya sonradan ortaya çıkan gizli kusurların bulunmadığına dair sınırsız garanti değildir.

## 5. Adres ve Müşteri Verisi Gizliliği
Tam adres yalnızca atanan keşif görevi için ve sözleşme kabulünden sonra kullanılır; üçüncü kişilere açıklanmaz. Kişisel veriler yalnızca keşif amacıyla işlenir.

## 6. Yasak Davranışlar ve İtiraz
Platform yasaklı davranış politikası ve yaptırım politikası geçerlidir. Şikâyet ve itiraz politikası uyarınca itiraz hakkı saklıdır.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    team_owner_framework_agreement: `# Ekip Lideri Sözleşmesi

**Taraflar:** ${legal_company_config_1.LegalCompanyConfig.legalEntityTitle} (“${legal_company_config_1.LegalCompanyConfig.brandName}”) ile {{team.legalPartyName}}
**Tarih:** {{contractDate}}

## 1. Tek Lider İlkesi
Her aktif ekip işi veya proje için yalnızca bir aktif ekip lideri bulunur. Lider değişikliği sistemde açık ve zaman damgalı olarak kaydedilir.

## 2. Liderin Sorumlulukları
Ekip lideri; ekip teklifini hazırlar, ekip üyelerinin uygunluğunu doğrular, iş paketlerini üyelere atar, iş sırasını takip eder, kalite kontrolü yapar, düzeltmeleri yönetir, müşteri iletişimini yürütür ve final teslim sürecini yönetir.

## 3. Üye Ataması
Ekip üyeliği tek başına görev veya adres erişimi sağlamaz. Yalnızca ilgili iş paketine atanmış üye görev detaylarını ve gerekli adres bilgilerini görebilir.

## 4. Kalite Kontrolü
Ekip üyesinin “Bitirdim” bildirimi final teslim değildir. Lider, işi incelemeden ve gerekli düzeltmeler tamamlanmadan paketi onaylayamaz.

## 5. Ekip İçi Sorumluluk
Ekip lideri, ekip üyelerinin yetki, görev, saha disiplini ve müşteriyle iletişim kurallarına uygun çalışmasını sağlar.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    team_member_framework_agreement: `# Ekip Üyesi Sözleşmesi

**Taraflar:** ${legal_company_config_1.LegalCompanyConfig.legalEntityTitle} (“${legal_company_config_1.LegalCompanyConfig.brandName}”) ile {{provider.fullName}} ({{team.legalPartyName}} ekibi)
**Tarih:** {{contractDate}}

## 1. Görev Sınırı
Ekip üyesi yalnızca kendisine atanmış iş paketini yürütür. Kendisine atanmayan iş paketine, müşteri verisine, tam adrese veya proje içi gizli bilgilere erişemez.

## 2. İşin Yürütülmesi
Üye görevini belirtilen kapsamda yapar, gerekli kanıtları yükler, kapsam dışı işi lidere bildirir, müşteriyle sistem dışı ücret görüşmesi yapmaz ve iş bitiminde lider kontrolü bekler.

## 3. Görev Devri
Ekip üyesi görevini yetkisiz kişiye devredemez.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    multi_team_membership_agreement: `# Çoklu Ekip Üyeliği Sözleşmesi

**Taraflar:** ${legal_company_config_1.LegalCompanyConfig.legalEntityTitle} (“${legal_company_config_1.LegalCompanyConfig.brandName}”) ile {{provider.fullName}} ({{team.legalPartyName}} ekibi)
**Tarih:** {{contractDate}}

## 1. Konu
Bu sözleşme; {{provider.fullName}}'nin aynı anda birden fazla ekibe üye olması veya birden fazla ekipte lider/üye sıfatıyla yer alması hâlinde uygulanacak ek kuralları düzenler. Tek ekip üyeliğinde geçerli olan Ekip Lideri Sözleşmesi veya Ekip Üyesi Sözleşmesi hükümleri, bu belgeye aykırı olmadığı ölçüde saklı kalır.

## 2. Görev Çakışması Yasağı
Kullanıcı, aynı zaman diliminde birbiriyle çakışan görev kabul edemez. Bir ekipteki aktif görev ataması diğer ekiplerdeki uygunluk durumunu etkiliyorsa, kullanıcı çakışan durumu derhal ilgili ekip liderine/liderlerine bildirmekle yükümlüdür.

## 3. Ekipler Arası Veri Ayrımı
Bir ekip kapsamında edinilen müşteri adresi, iletişim bilgisi, proje detayı veya iç iletişim içeriği, başka bir ekiple veya o ekibin dışındaki kişilerle paylaşılamaz.

## 4. Uygunluk Bildirimi ve Otomatik Görev Kabulü Bulunmaması
Kullanıcı, ekipler arasında uygunluk (müsaitlik) durumunu güncel tutmakla ve aynı anda kabul edilemeyecek görevler için önceden bilgi vermekle yükümlüdür. Bir ekipteki üyelik, aksi açıkça belirtilmedikçe başka bir ekipte otomatik görev kabulü doğurmaz.

## 5. Sorumluluk Ayrımı
Her ekip kapsamındaki işin yürütülmesi, kalite kontrolü ve müşteri ilişkisi sorumluluğu yalnızca ilgili ekibin lideri ve o işe atanan üyeleri arasındadır. Bir ekipteki performans veya ihlal, diğer ekiplerdeki üyeliği kendiliğinden sona erdirmez; ancak Yaptırım Politikası kapsamında ayrıca değerlendirilebilir.

## 6. Üyeliğin Sona Ermesi
Kullanıcı, bir ekipteki üyelikten istediği zaman ayrılabilir; bu durum diğer ekiplerdeki üyeliğini etkilemez. Ekip lideri, ilgili ekip sözleşmesinde belirtilen şartlarla üyeliği sonlandırabilir.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    corporate_customer_agreement: `# Kurumsal Müşteri Sözleşmesi

**Taraflar:** ${legal_company_config_1.LegalCompanyConfig.legalEntityTitle} (“${legal_company_config_1.LegalCompanyConfig.brandName}”) ile {{customer.fullName}}
**Tarih:** {{contractDate}}

## 1. Organizasyon Yapısı
Kurumsal müşteri platform üzerinde kurum, şube, site, tesis, bina, blok veya hizmet lokasyonu oluşturabilir.

## 2. Kurumsal Roller
Kurum içinde talep açan, talebi onaylayan, finans yetkilisi, operasyon yöneticisi, lokasyon sorumlusu ve görüntüleyen rolleri tanımlanabilir. Her kullanıcı yalnızca tanımlanan yetki ve limit dahilinde işlem yapabilir.

## 3. Bütçe ve Onay
Kurumsal müşteri; bütçe limitlerini, onay zincirini, ödeme yetkililerini ve acil müdahale limitlerini doğru tanımlamakla yükümlüdür.

## 4. Kurumsal Veriler
Kurum; çalışan, kiracı, site sakini, ziyaretçi veya üçüncü kişilere ait verileri ${legal_company_config_1.LegalCompanyConfig.brandName}'ya aktarırken gerekli hukuki zemini sağlamakla sorumludur.

## 5. Periyodik Hizmetler
Kurumsal müşteri periyodik bakım ve hizmet planları oluşturabilir. Her hizmet gerçekleştiğinde ayrı bir görev ve uygulama kaydı oluşturulur.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    corporate_authorized_user_agreement: `# Kurumsal Yetkili Kullanıcı Taahhüdü

**Taraflar:** ${legal_company_config_1.LegalCompanyConfig.legalEntityTitle} (“${legal_company_config_1.LegalCompanyConfig.brandName}”) ile {{customer.fullName}}
**Tarih:** {{contractDate}}

## Taahhüt
Bu belgeyi kabul eden kullanıcı, kurumun kendisine tanımladığı yetki ve limit (talep açma, onaylama, finans, operasyon yönetimi, lokasyon sorumluluğu veya yalnızca görüntüleme) dahilinde işlem yapacağını; tanımlanan limitlerin dışına çıkmayacağını ve yetkisinin kurum tarafından geri alınabileceğini kabul eder.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    // NOTE: discovery_service_agreement intentionally NOT ported to real
    // content here. Its real Dart text (legal_template_catalog.dart's
    // _discoveryServiceAgreement()) requires {{project.projectId}} and
    // {{estimatedDuration}} placeholders, but no confirmed live caller of
    // LegalDocumentPrepare.prepareMissing() for this document type supplies
    // those two fields (unlike direct_service_agreement, confirmed supplied
    // by payment_pending_screen.dart). Swapping in the real content without
    // that would make generateLegalDocumentInstance throw
    // REQUIRED_PLACEHOLDER_MISSING and break the discovery payment gate.
    // Stays approved_for_test / generic skeleton until the caller is wired
    // with those placeholders — flagged separately, not silently fixed here.
    direct_service_agreement: `# Mesafeli Hizmet Sözleşmesi

**Müşteri:** {{customer.fullName}} | **Hizmet sağlayıcı:** {{provider.fullName}}
**Platform (aracı hizmet sağlayıcı):** ${legal_company_config_1.LegalCompanyConfig.legalEntityTitle} ("${legal_company_config_1.LegalCompanyConfig.brandName}")
**Kapsam:** {{workPackage.title}} | **Toplam bedel:** {{offer.customerTotal}}
**Malzeme sorumluluğu:** {{materialResponsibility}} | **Tahmini süre:** {{estimatedDuration}}
**Tarih:** {{contractDate}}

## 1. Taraflar
Bu sözleşme, ilgili İşleme Özel Ön Bilgilendirme Formunda kimlik ve iletişim bilgileri bulunan Müşteri ile Hizmet Sağlayıcı arasında kurulmuştur. ${legal_company_config_1.LegalCompanyConfig.brandName}, standart işlemde sözleşmenin kurulmasına aracılık eden aracı hizmet sağlayıcıdır.

## 2. Sözleşmenin Konusu
Sözleşmenin konusu, İşleme Özel Ön Bilgilendirme Formunda belirtilen hizmetin, belirtilen kapsam, fiyat, adres ve zaman şartlarında Hizmet Sağlayıcı tarafından Müşteriye sunulmasıdır. Ön Bilgilendirme Formu, kabul edilen teklif ve iş özeti bu sözleşmenin ayrılmaz parçasıdır.

## 3. Sözleşmenin Kurulması
Sözleşme; Müşterinin Ön Bilgilendirme Formunu ve bu sözleşmeyi onaylaması, ödeme ekranındaki onay adımını tamamlaması ve ödemenin başarılı olmasıyla kurulur. Sözleşmenin bir örneği Müşteriye kalıcı veri saklayıcısıyla (uygulama içi kayıt/e-posta) iletilir.

## 4. Hizmetin İfası
Hizmet Sağlayıcı, hizmeti mesleki özen, ilgili mevzuat, iş sağlığı ve güvenliği kuralları ile kabul edilen kapsam doğrultusunda yerine getirir. Kapsam dışı veya ek işler, Müşterinin Platform üzerinden ayrıca onayı (Değişiklik Emri) olmadan başlatılamaz.

## 5. Fiyat ve Ödeme
Toplam bedel ve tüm kalemler ilgili işlem özetinde/Ön Bilgilendirme Formunda gösterilmiştir. Müşteri, ayrıca onaylamadığı ek ödeme veya hizmetten sorumlu tutulamaz.

## 6. Cayma Hakkı
Tüketici, hizmet sözleşmesinin kurulduğu tarihten itibaren on dört gün içinde, kanuni istisnalar saklı olmak üzere cayma hakkını kullanabilir. Cayma bildiriminin süre içinde uygulama veya e-posta üzerinden yöneltilmesi yeterlidir. Tüketicinin açık talebi ve onayıyla cayma süresi sona ermeden hizmete başlanması hâlinde kanuni cayma istisnası uygulanabilir. Cayma hakkının bulunmaması veya sona ermesi; ayıplı hizmet, eksik ifa, tazminat veya diğer emredici tüketici haklarını kaldırmaz.

## 7. İptal ve İade
İptal ve iade şartları, işlem tarihinde yürürlükte olan İptal, Cayma ve İade Politikasına tabidir. Sağlayıcının hizmeti gerçekleştirmemesi hâlinde ifa edilmeyen hizmete ilişkin bedel müşteriye iade edilir.

## 8. Ayıplı Hizmet
Hizmet Sağlayıcı, hizmeti sözleşmeye uygun şekilde ifa etmekle yükümlüdür. Tüketicinin ayıplı hizmetten doğan yeniden ifa, ücretsiz onarım, bedel indirimi, sözleşmeden dönme, tazminat ve diğer kanuni hakları saklıdır. OTP veya tamamlama onayı bu haklardan feragat anlamına gelmez.

## 9. Kanıt ve Tamamlama
Varış, başlangıç, ilerleme ve tamamlanma; zaman kaydı, fotoğraf, rapor, konum ve OTP ile kayıt altına alınabilir. Bu kayıtlar kesin veya münhasır delil olmayıp diğer yasal delillerle birlikte değerlendirilebilir.

## 10. Mücbir Sebep
Tarafların makul kontrolü dışındaki olaylar nedeniyle hizmet geçici olarak ertelenebilir. İfanın kalıcı olarak imkânsızlaşması hâlinde sözleşme sona erer ve ifa edilmeyen kısma ilişkin bedeller iade edilir.

## 11. Uyuşmazlık
Taraflar öncelikle ${legal_company_config_1.LegalCompanyConfig.brandName} destek sistemi üzerinden çözüm arayabilir. Tüketici hakem heyeti, tüketici mahkemesi ve diğer kanuni başvuru yolları saklıdır.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    cancellation_refund_policy: `# İptal, Cayma ve İade Politikası

## 1. Genel Esas
Bu Politika, kanundan doğan tüketici haklarını sınırlandırmaz. İşleme özel şartlar ödeme öncesinde ayrıca gösterilir.

## 2. Hizmet Başlamadan Müşteri İptali
Hizmet başlamadan önce müşteri uygulama veya e-posta üzerinden iptal talebi oluşturabilir. Kanuni cayma hakkının bulunduğu hâllerde tüketici herhangi bir cezai şart ödemez. Cayma hakkı dışında kalan ticari veya sözleşmesel iptallerde, önceden açıkça gösterilmiş ve fiilen doğmuş makul masraflar değerlendirilebilir.

## 3. Sağlayıcının İptali veya Gelmemesi
Hizmet sağlayıcının işi iptal etmesi, randevuya gelmemesi veya işi ifa edememesi hâlinde müşteri; yeni sağlayıcı seçme, randevuyu değiştirme veya ifa edilmeyen tutarın iadesini isteme haklarına sahiptir. Müşteriye kusuru bulunmadığı hâlde ek platform cezası veya iptal bedeli uygulanmaz.

## 4. Keşif İşlemleri
Keşif bedeli, ana iş bedelinden ayrı gösterilir. Keşif gerçekleştirilmişse yalnızca keşif hizmeti tamamlanmış sayılır; müşteri, keşif sonrasında ana işi kabul etmek zorunda değildir. Keşfin yapılmaması veya sağlayıcının gelmemesi hâlinde keşif bedeli iade edilir.

## 5. Hizmet Başladıktan Sonra İptal
Hizmet, tüketicinin gerekli açık talebiyle cayma süresi içinde başlatılmışsa kanuni cayma istisnası uygulanabilir. Bununla birlikte taraflar sözleşmesel olarak işi sonlandırabilir; bu durumda tamamlanan kısım, kullanılabilir malzeme, geri alınabilir malzeme ve kusur durumu somut olaya göre hesaplanır. Tüketici, yalnızca gerçekten ifa edilmiş ve kendisine ekonomik yarar sağlayan kısım için bedel ödemekle yükümlü tutulabilir; emredici mevzuat saklıdır.

## 6. Ayıplı veya Eksik Hizmet
Müşteri, hizmetin ayıplı veya eksik olduğunu uygulama üzerinden bildirebilir. Müşteri; kanuni şartlara göre yeniden ifa, ücretsiz düzeltme, bedel indirimi, sözleşmeden dönme, zararının giderilmesi veya diğer haklarını kullanabilir. Fotoğraf, rapor veya inceleme istenmesi, müşterinin kanuni hakkını ortadan kaldıracak veya aşırı güçleştirecek biçimde uygulanamaz.

## 7. Malzeme ve Ek Bedeller
Müşterinin ayrıca onaylamadığı malzeme veya ek hizmet bedeli tahsil edilemez. Müşteri için özel olarak alınan ve iadesi mümkün olmayan malzemeler bakımından sonuç, önceden yapılan bilgilendirme, malzemenin niteliği ve kanuni haklar dikkate alınarak belirlenir.

## 8. İade Yöntemi
İade, aksi kanunen gerekmedikçe, ödeme yapılan araca uygun biçimde gerçekleştirilir. Müşteriden iade nedeniyle ek ücret alınmaz. ${legal_company_config_1.LegalCompanyConfig.brandName} tarafından tahsil edilmiş tutarlarda, kanunen ${legal_company_config_1.LegalCompanyConfig.brandName}'a ait iade yükümlülükleri saklıdır. Banka veya ödeme kuruluşunun teknik yansıtma süresi, ${legal_company_config_1.LegalCompanyConfig.brandName}'ın kanuni süresi içinde iade işlemini başlatma yükümlülüğünü ortadan kaldırmaz.

## 9. Talep Oluşturma
- Uygulama: İş Detayı > İptal / Cayma Talebi
- E-posta: ${legal_company_config_1.LegalCompanyConfig.legalEmail}
- Destek telefonu: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}

Her talep için tarih, saat ve takip numarası oluşturulur.
`,
    offer_record: `# Teklif Belgesi

**Hizmet sağlayıcı:** {{provider.fullName}}
**Toplam teklif:** {{offer.customerTotal}}
**Tarih:** {{contractDate}}

## Hizmet Sağlayıcı Beyanı
Bu teklifte yer alan kapsam, fiyat, süre, malzeme ve hariç tutulan işler hakkında doğru ve uygulanabilir bilgi verdiğimi; müşteri onayı olmadan kapsam dışı ücretli iş yapmayacağımı kabul ederim. Teklifin geçerlilik süresi ve garanti/düzeltme koşulu, teklif ekranında ayrıca gösterilir.
`,
    work_order: `# İş Emri

**Müşteri:** {{customer.fullName}} | **Hizmet sağlayıcı:** {{provider.fullName}}
**İş paketi:** {{workPackage.title}}
**Tarih:** {{contractDate}}

## Kapsam
Onaylanan kapsam, zorunlu kanıtlar, kalite kontrol şartları ve teslim şartları ilgili teklif ve iş paketi kaydından türetilir.

## Yetki
Bu iş emri yalnızca kendisine atanmış hizmet sağlayıcı veya ekip tarafından yürütülebilir.
`,
    change_order: `# Değişiklik Emri

**Proje/iş no:** {{project.projectId}} | **İş paketi:** {{workPackage.title}}
**Mevcut tutar:** {{oldPrice}} → **Yeni tutar:** {{newPrice}}
**Gerekçe:** {{changeReason}}
**Tarih:** {{contractDate}}

## Onay
Bu değişiklik, müşteri ve gerekli hizmet sağlayıcı veya ekip yetkilisi tarafından elektronik olarak onaylanmadan ve gerekli ek ödeme tamamlanmadan başlatılamaz. Onay öncesinde yapılan iş veya talep edilen bedel platform işlem ve hakediş kapsamına otomatik olarak dahil olmaz.
`,
    otp_acceptance_record: `# OTP Kabul Kaydı

**Müşteri:** {{customer.fullName}} | **İş no:** {{project.projectId}} | **İş paketi:** {{workPackage.title}}
**OTP işlem no:** {{otpTransactionId}}
**Tarih:** {{contractDate}}

## Müşteri Beyanı
Onaylanan kapsam dahilinde yapılan işi ve uygulama kayıtlarını inceleme imkânı bulduğumu, açık düzeltme talebim bulunmadığını ve teslimi OTP ile onayladığımı beyan ederim. Bu kayıt, kanundan doğan ayıplı hizmet ve tüketici haklarını ortadan kaldırmaz.
`,
    final_delivery_record: `# Teslim ve OTP Tutanağı

**Müşteri:** {{customer.fullName}} | **İş no:** {{project.projectId}} | **Toplam bedel:** {{offer.customerTotal}}
**Tarih:** {{contractDate}}

## Teslimden Önce Doğrulananlar
Zorunlu iş paketleri tamamlandı; iş öncesi ve sonrası kanıtlar yüklendi; açık düzeltme talebi bulunmuyor; onaylanan değişiklikler tamamlandı; gerekli ödemeler sonuçlandı; müşteri iş sonucunu inceleyebildi; doğru kullanıcı OTP onayı verdi.

## Garanti
Bu teslim tutanağı, kanundan doğan ayıplı hizmet ve tüketici haklarını ortadan kaldırmaz. Garanti/düzeltme kapsamı ve süresi ilgili kategori için ayrıca belirtilir; müşterinin veya üçüncü kişinin müdahalesi, normal kullanım aşınması, onaylanan kapsam dışındaki işler ve mücbir sebep garanti kapsamı dışındadır.
`,
    service_request_summary: `# Hizmet Talebi Özeti

**Müşteri:** {{customer.fullName}}
**Hizmet:** {{workPackage.title}}
**Tarih:** {{contractDate}}

## İçerik
Bu belge; müşterinin ${legal_company_config_1.LegalCompanyConfig.brandName} üzerinden oluşturduğu hizmet talebinin özetini (hizmet türü, açıklama, adres ve zaman tercihi) kayıt altına alır. Talep özeti, teklif ve iş emri aşamalarında referans olarak kullanılır; kapsam değişiklikleri ayrı bir Değişiklik Emri gerektirir.

## Doğruluk Beyanı
Müşteri, talep formunda verdiği bilgilerin (hizmet türü, adres, erişim şartları, güvenlik riskleri) doğru ve eksiksiz olduğunu beyan eder. Eksik veya yanlış bilgi nedeniyle fiyat, süre veya yöntem değişirse keşif veya Değişiklik Emri gerekebilir.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    accepted_offer_record: `# Kabul Edilen Teklif Kaydı

**Müşteri:** {{customer.fullName}} | **Hizmet sağlayıcı:** {{provider.fullName}}
**Kabul edilen toplam bedel:** {{offer.customerTotal}}
**Tarih:** {{contractDate}}

## Müşteri Beyanı
Bu teklifte belirtilen kapsam, fiyat, süre, malzeme ve hariç tutulan işleri incelediğimi ve kabul ettiğimi beyan ederim. Kabul edilen kapsam dışında ücret veya süre doğuran işler, ancak Değişiklik Emri ile onaylanabilir.

## Bağlayıcılık
Teklifin kabulüyle birlikte, ilgili işlem belgesinde (Mesafeli Hizmet Sözleşmesi / Keşif İşlem Belgesi) belirtilen şartlar taraflar arasında bağlayıcı hâle gelir.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    payment_terms: `# Ödeme Koşulları

**Müşteri:** {{customer.fullName}}
**Toplam ödeme:** {{offer.customerTotal}}
**Tarih:** {{contractDate}}

## 1. Ödeme Zamanlaması
Ödeme, kabul edilen teklif ve iş emrinde belirtilen tutar üzerinden, uygulama içindeki ödeme ekranında gösterilen yöntemle tahsil edilir. Aşamalı ödeme önerildiğinde her aşamanın tutarı ve koşulu ayrıca gösterilir.

## 2. Ek Ücret Yasağı
Müşterinin açık onayı olmadan, kabul edilen kapsam dışında ek ücret talep edilemez. Kapsam dışı iş yalnızca Değişiklik Emri ile ve ek ödeme onayından sonra yapılabilir.

## 3. Hakedişin Serbest Bırakılması
Hizmet sağlayıcıya yapılacak hakediş ödemesi; işin teslim edilmesi, açık düzeltme talebi bulunmaması ve platformun ödeme/hakediş kurallarına uygun sürenin geçmesinden sonra serbest bırakılır.

## 4. İptal ve İade
İptal ve iade tutarı, gerçekleşmiş işlemler (keşif, malzeme, başlatılmış işçilik) dikkate alınarak İptal ve İade Politikası çerçevesinde hesaplanır.

## 5. Ödeme Güvenliği
Kart bilgileri platform tarafından saklanmaz; ödeme işlemi yetkili ödeme kuruluşu altyapısı üzerinden gerçekleştirilir.

## 6. Cayma Hakkı
Tüketici, hizmet sözleşmesinin kurulduğu tarihten itibaren on dört gün içinde, kanuni istisnalar saklı olmak üzere, gerekçe göstermeksizin cayma hakkına sahiptir. Cayma talebi; uygulamadaki "İptal / Cayma Talebi" alanından veya ${legal_company_config_1.LegalCompanyConfig.legalEmail} adresinden kalıcı veri saklayıcısıyla iletilebilir. Destek telefonu (${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}) yalnızca destek amacıyla kullanılabilir; ispatlanabilir cayma kaydı uygulama veya e-posta üzerinden oluşturulmalıdır.

## 7. Hizmetin Cayma Süresi Dolmadan Başlaması
Hizmetin on dört günlük cayma süresi dolmadan başlaması için ödeme ekranında ayrı bir onay istenir: "On dört günlük cayma süresi sona ermeden hizmetin başlamasını açıkça talep ediyorum. Hizmetin bu talebim üzerine başlamasıyla birlikte, ilgili mevzuat kapsamında cayma hakkımı kaybedebileceğim konusunda bilgilendirildim." Bu onay verilmediği takdirde hizmet, kanuni cayma süresi sona ermeden başlatılmaz veya müşteriyle ayrıca uygun tarih kararlaştırılır.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    team_offer_record: `# Ekip Teklif Kaydı

**Ekip:** {{team.legalPartyName}}
**Toplam teklif:** {{offer.customerTotal}}
**Tarih:** {{contractDate}}

## Ekip Lideri Beyanı
Bu teklifte yer alan kapsam, fiyat, süre, malzeme ve hariç tutulan işler hakkında doğru ve uygulanabilir bilgi verdiğimi; müşteri onayı olmadan kapsam dışı ücretli iş yapılmayacağını kabul ederim. Teklifin geçerlilik süresi ve garanti/düzeltme koşulu, teklif ekranında ayrıca gösterilir.
`,
    work_package_service_agreement: `# İş Paketi Hizmet Sözleşmesi

**Müşteri:** {{customer.fullName}} | **Hizmet sağlayıcı:** {{provider.fullName}}
**Proje no:** {{project.projectId}} | **İş paketi:** {{workPackage.title}}
**Toplam bedel:** {{offer.customerTotal}}
**Malzeme sorumluluğu:** {{materialResponsibility}} | **Tahmini süre:** {{estimatedDuration}}
**Tarih:** {{contractDate}}

## 1. Konu
Bu sözleşme, müşterinin projesi kapsamında tanımlanan bir iş paketinin, kabul edilen teklif ve iş emrindeki şartlarla yerine getirilmesini düzenler. Proje birden fazla iş paketinden oluşabilir; her paket ayrı bir iş emri ve kanıt kaydı ile yürütülür.

## 2. Paket Bağımlılıkları
İş paketleri arasında sıra veya bağımlılık varsa bu bağımlılıklara uyulur; önceki pakette tamamlanmamış zorunlu adım, sonraki paketin başlamasını engelleyebilir.

## 3. Ücret ve Ek İş
Müşterinin onayı olmadan kapsam dışı ek ödeme talep edilemez. Kapsam dışı iş yalnızca Değişiklik Emri ile onaylanabilir.

## 4. İfa
Hizmet sağlayıcı işi mesleki standartlara, güvenlik kurallarına, onaylanan kapsama ve kanıt kurallarına uygun biçimde yürütür.

## 5. Teslim
İş paketinin teslimi; kanıtların tamamlanması, açık düzeltme bulunmaması ve OTP onayı ile gerçekleşir. Projenin tamamı, tüm zorunlu paketlerin teslim edilmesiyle tamamlanmış sayılır.

## 6. Cayma ve Uyuşmazlık
Müşterinin cayma ve iptal hakları, hizmetin niteliği ve yürürlükteki mevzuat çerçevesinde değerlendirilir.
`,
    team_project_agreement: `# Ekip Proje Sözleşmesi

**Müşteri:** {{customer.fullName}} | **Ekip:** {{provider.fullName}}
**Proje no:** {{project.projectId}} | **İş paketi:** {{workPackage.title}}
**Toplam bedel:** {{offer.customerTotal}}
**Tarih:** {{contractDate}}

## 1. Konu
Bu sözleşme, müşterinin ekip tarafından yürütülecek proje kapsamındaki hizmetleri düzenler. Proje, ekip lideri sorumluluğunda, gerektiğinde birden fazla ekip üyesine dağıtılan iş paketleri hâlinde yürütülür.

## 2. Ekip Liderinin Rolü
Ekip lideri; iş paketlerini üyelere atar, kalite kontrolü yapar ve müşteri iletişimini yürütür. Ekip üyeliği tek başına görev veya adres erişimi sağlamaz.

## 3. Ücret ve Ek İş
Müşterinin onayı olmadan kapsam dışı ek ödeme talep edilemez; ek iş yalnızca Değişiklik Emri ile onaylanabilir.

## 4. Teslim
Proje, tüm zorunlu iş paketlerinin tamamlanması, ekip lideri kalite kontrolü ve müşteri OTP onayı ile teslim edilmiş sayılır.

## 5. Cayma ve Uyuşmazlık
Müşterinin cayma ve iptal hakları, hizmetin niteliği ve yürürlükteki mevzuat çerçevesinde değerlendirilir.
`,
    confirmed_roster_acceptance: `# Kesin Kadro Kabulü

**Ekip üyesi:** {{provider.fullName}} | **Ekip:** {{team.legalPartyName}}
**Proje no:** {{project.projectId}} | **İş paketi:** {{workPackage.title}}
**Tarih:** {{contractDate}}

## Üye Beyanı
Ekip liderinin bana atadığı iş paketini incelediğimi, göreve uygunluğumu ve müsaitliğimi teyit ettiğimi ve görevi kabul ettiğimi beyan ederim. Görevimi yetkisiz kişiye devredemeyeceğimi ve kendisine atanmamış iş paketine, müşteri verisine veya tam adrese erişmeyeceğimi kabul ederim.
`,
    corporate_approval_record: `# Kurumsal Onay Kaydı

**Onaylayan:** {{customer.fullName}}
**Proje/iş no:** {{project.projectId}}
**Tarih:** {{contractDate}}

## Onay Beyanı
Bu kaydı onaylayan kullanıcı, kurumun kendisine tanımladığı yetki ve limit dahilinde işlem yaptığını; onayladığı talep, teklif veya ödemenin kurum adına bağlayıcı olduğunu kabul eder. Onay zinciri ve yetki limitleri Kurumsal Müşteri Sözleşmesi'nde tanımlıdır.
`,
    corporate_recurring_plan: `# Kurumsal Periyodik Plan

**Onaylayan:** {{customer.fullName}}
**Tarih:** {{contractDate}}

## Plan Kapsamı
Bu belge, kurumun tanımladığı periyodik bakım/hizmet planının onayını kayıt altına alır. Planın sıklığı, kapsamı ve lokasyonları plan ekranında ayrıca gösterilir. Her periyodik hizmet gerçekleştiğinde ayrı bir görev ve uygulama kaydı oluşturulur; plan onayı, tek tek gerçekleşen hizmetlerin ayrı ödeme ve kabul süreçlerinin yerine geçmez.
`,
    pest_provider_agreement: `# Haşere Kontrolü Sağlayıcı Sözleşmesi

**Taraflar:** ${legal_company_config_1.LegalCompanyConfig.legalEntityTitle} (“${legal_company_config_1.LegalCompanyConfig.brandName}”) ile {{provider.fullName}}
**Tarih:** {{contractDate}}

## 1. Yetkinlik ve Ruhsat
Haşere kontrolü hizmet sağlayıcısı; ilgili mevzuat uyarınca gerekli ruhsat, sertifika ve biyosidal ürün kullanım yetkisine sahip olduğunu ve bu belgelerin güncelliğini korumakla yükümlüdür.

## 2. Uygulama Güvenliği
Hizmet sağlayıcı; kullanılan ürünlerin dozaj, uygulama yöntemi ve güvenlik talimatlarına uyar; müşteriyi ve varsa çocuk/evcil hayvanları etkileyebilecek riskleri önceden bildirir.

## 3. Uygulama Raporu
Her uygulama sonrası, kullanılan ürün, miktar, uygulama alanı ve güvenlik önerilerini içeren bir Haşere Uygulama Raporu düzenlenir.

## 4. Genel Hükümler
Bu sözleşme, Usta Platform Sözleşmesi'nin bir eki niteliğindedir; çelişki hâlinde bu sözleşmenin haşere kontrolüne özgü hükümleri önceliklidir.

İletişim: ${legal_company_config_1.LegalCompanyConfig.legalEmail} | Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}
`,
    pest_customer_safety_notice: `# Haşere Uygulaması Müşteri Güvenlik Bilgilendirmesi

**Müşteri:** {{customer.fullName}}
**Tarih:** {{contractDate}}

## Güvenlik Bilgilendirmesi
Haşere kontrolü uygulaması sırasında kullanılan ürünler talimatlara uygun dozajda uygulanır. Müşteri; uygulama öncesinde çocuk, hamile, evcil hayvan veya sağlık durumu bulunan kişilerin varlığını bildirmekle, uygulama sonrası önerilen bekleme ve havalandırma sürelerine uymakla yükümlüdür. Uygulama alanına belirtilen süre boyunca girilmemesi önerilir.

## Kabul Beyanı
Müşteri, uygulanacak yöntem ve güvenlik önerileri hakkında bilgilendirildiğini beyan eder.
`,
    pest_application_report: `# Haşere Uygulama Raporu

**Uygulayan:** {{provider.fullName}} | **İş no:** {{project.projectId}}
**Tarih:** {{contractDate}}

## İçerik
Bu rapor; uygulanan ürün, miktar, uygulama alanı, tespit edilen zararlı türü (varsa), uygulama yöntemi ve müşteriye verilen güvenlik önerilerini kayıt altına alır. Takip uygulaması gerekiyorsa raporda ayrıca belirtilir.
`,
    periodic_maintenance_plan: `# Periyodik Bakım Planı

**Müşteri:** {{customer.fullName}}
**Tarih:** {{contractDate}}

## Plan Kapsamı
Bu belge; müşterinin talep ettiği periyodik bakım hizmetinin sıklığını, kapsamını ve hizmet adresini onaylamasını kayıt altına alır. Her periyodik ziyaret, ayrı bir görev ve uygulama kaydı ile yürütülür; ziyaret bazlı ücret, iş emri veya ödeme ekranında ayrıca gösterilir.

## İptal
Müşteri, planı uygulama içindeki ilgili ekrandan iptal edebilir; iptal, yalnızca gelecekteki planlanmamış ziyaretleri etkiler.
`,
    periodic_visit_report: `# Periyodik Ziyaret Raporu

**Hizmet sağlayıcı:** {{provider.fullName}} | **İş no:** {{project.projectId}}
**Tarih:** {{contractDate}}

## İçerik
Bu rapor; periyodik bakım planı kapsamında gerçekleştirilen ziyarette yapılan işleri, tespit edilen durumları ve varsa önerilen ek işlemleri kayıt altına alır.
`,
    // NOTE: kept intentionally minimal — the only confirmed live caller
    // (job_detail_screen.dart, customerDiscoveryPayment action) supplies
    // only customer.fullName + workPackage.title (contractDate/provider
    // auto-injected by legal_action_gate.dart). project.projectId /
    // offer.customerTotal / estimatedDuration are NOT supplied there, so
    // this content deliberately avoids referencing them — unlike the
    // richer discoveryServiceAgreement text in the Dart catalog, which is
    // not the render source for this gate flow (see DO_NOT_DUPLICATE.md).
    discovery_service_agreement: `# Keşif İşlem Belgesi

**Müşteri:** {{customer.fullName}}
**Hizmet:** {{workPackage.title}}
**Tarih:** {{contractDate}}

## Kapsam
Bu belge; talep edilen keşif hizmetinin (alan incelemesi, ölçüm, görsel kayıt, risk tespiti ve iş kalemlerinin çıkarılması) yürütülmesini düzenler. Keşif operatörü ve keşif ücreti, ilgili keşif talebi ve ödeme ekranında ayrıca gösterilir.

## Garanti Kapsamı Dışı Hususlar
Keşif aşağıdakileri garanti etmez: erişilemeyen alanlarda gizli kusur bulunmadığını, işin kesin toplam maliyetini, belirli bir ustanın işi kabul edeceğini, müşterinin mutlaka hizmet satın alacağını. Keşif operatörü ticari seçim yapmaz; rapor hazırlar.

## İptal
Keşif ücreti ve iade şartları, keşif talebi ekranında ödeme öncesinde ayrıca gösterilir. İş devam ederse keşif ücretinin mahsup edilip edilmeyeceği ilgili teklifte belirtilir.
`,
};
function seedTemplates() {
    const mk = (templateId, documentType, title, parties, fields, mustDisplayBeforePayment = false) => {
        const approvedContent = REAL_CONTENT[documentType];
        const approved = approvedContent !== undefined;
        return {
            templateId,
            documentType,
            title,
            shortTitle: title,
            description: approved
                ? `${title} — hukukçu onaylı (operatör onayı 2026-08-03)`
                : `${title} — test yer tutucu şablon`,
            audienceRoles: parties,
            language: 'tr',
            country: 'TR',
            legalJurisdiction: 'TR',
            version: approved ? '2.0.0' : '1.0.0',
            versionMajor: approved ? 2 : 1,
            versionMinor: 0,
            contentFormat: 'markdown',
            contentTemplate: approvedContent ??
                `# ${title}\n\n${ATTORNEY_BANNER}\n\nTarih: {{contractDate}}\n\nOTP yalnızca tanımlı teslim/kabul olayını kanıtlar.\n`,
            summaryTemplate: approved
                ? `${title} — {{contractDate}}.`
                : `${title} özeti — {{contractDate}}`,
            requiredDataFields: fields,
            requiredAcceptanceParties: parties,
            acceptanceMethod: 'authenticated_click',
            otpRequired: false,
            mustDisplayBeforePayment,
            mustDeliverCopy: true,
            reacceptanceRequiredOnVersionChange: true,
            materialChangeRequiresReacceptance: true,
            legalReviewStatus: (approved ? 'approved_for_production' : 'approved_for_test'),
            isActive: true,
            isTestTemplate: !approved,
        };
    };
    return [
        {
            templateId: 'tpl_cleanza_constitution_v1',
            documentType: 'cleanza_constitution',
            title: 'Cleanza İlkeleri',
            shortTitle: 'İlkeler',
            description: 'Kamuya açık operasyonel ilkeler — hukukçu onaylı (operatör onayı 2026-08-03)',
            audienceRoles: ['public'],
            language: 'tr',
            country: 'TR',
            legalJurisdiction: 'TR',
            version: '1.0.0',
            versionMajor: 1,
            versionMinor: 0,
            contentFormat: 'markdown',
            contentTemplate: REAL_CONTENT.cleanza_constitution,
            summaryTemplate: 'Cleanza İlkeleri — 18 operasyonel madde.',
            requiredDataFields: ['contractDate'],
            requiredAcceptanceParties: [],
            acceptanceMethod: 'authenticated_click',
            otpRequired: false,
            mustDisplayBeforePayment: false,
            mustDeliverCopy: true,
            reacceptanceRequiredOnVersionChange: true,
            materialChangeRequiresReacceptance: false,
            legalReviewStatus: 'approved_for_production',
            isActive: true,
            isTestTemplate: false,
            effectiveAt: firestore_1.FieldValue.serverTimestamp(),
        },
        mk('tpl_platform_membership_v1', 'platform_membership_agreement', 'Platform Üyelik Sözleşmesi', ['user'], ['user.fullName', 'contractDate']),
        mk('tpl_customer_framework_v1', 'customer_framework_agreement', 'Bireysel Müşteri Sözleşmesi', ['customer'], ['customer.fullName', 'contractDate']),
        mk('tpl_provider_framework_v1', 'provider_framework_agreement', 'Hizmet Sağlayıcı / Usta Platform Sözleşmesi', ['provider'], ['provider.fullName', 'contractDate']),
        mk('tpl_discovery_operator_framework_v1', 'discovery_operator_framework_agreement', 'Keşif Operatörü Sözleşmesi', ['discovery_operator'], ['provider.fullName', 'contractDate']),
        mk('tpl_team_owner_framework_v1', 'team_owner_framework_agreement', 'Ekip Lideri Sözleşmesi', ['team_owner'], ['team.legalPartyName', 'contractDate']),
        mk('tpl_team_member_framework_v1', 'team_member_framework_agreement', 'Ekip Üyesi Sözleşmesi', ['team_member'], ['provider.fullName', 'team.legalPartyName', 'contractDate']),
        mk('tpl_multi_team_membership_v1', 'multi_team_membership_agreement', 'Çoklu Ekip Üyeliği Sözleşmesi', ['team_member'], ['provider.fullName', 'team.legalPartyName', 'contractDate']),
        mk('tpl_kvkk_notice_v1', 'kvkk_information_notice', 'KVKK Aydınlatma Metni', ['user'], ['user.fullName', 'contractDate']),
        mk('tpl_commercial_comm_v1', 'commercial_communication_consent', 'Ticari İleti İzni', ['user'], ['user.fullName', 'contractDate']),
        mk('tpl_discovery_agreement_v1', 'discovery_service_agreement', 'Keşif İşlem Belgesi', ['customer', 'discovery_operator'], ['customer.fullName', 'workPackage.title', 'contractDate'], true),
        mk('tpl_direct_service_v1', 'direct_service_agreement', 'Mesafeli Hizmet Sözleşmesi', ['customer', 'provider'], ['customer.fullName', 'provider.fullName', 'workPackage.title', 'offer.customerTotal', 'materialResponsibility', 'estimatedDuration', 'contractDate'], true),
        mk('tpl_work_package_v1', 'work_package_service_agreement', 'İş Paketi Hizmet Sözleşmesi', ['customer', 'provider'], ['customer.fullName', 'provider.fullName', 'project.projectId', 'workPackage.title', 'offer.customerTotal', 'materialResponsibility', 'estimatedDuration', 'contractDate'], true),
        mk('tpl_team_project_v1', 'team_project_agreement', 'Ekip Proje Sözleşmesi', ['customer', 'team_owner'], ['customer.fullName', 'provider.fullName', 'project.projectId', 'workPackage.title', 'offer.customerTotal', 'contractDate'], true),
        mk('tpl_team_offer_record_v1', 'team_offer_record', 'Ekip Teklif Kaydı', ['customer', 'team_owner'], ['team.legalPartyName', 'offer.customerTotal', 'contractDate']),
        mk('tpl_early_performance_v1', 'early_performance_request', 'Erken İfa Talebi', ['customer'], ['customer.fullName', 'project.projectId', 'requestedStartDate', 'contractDate']),
        mk('tpl_change_order_v1', 'change_order', 'Değişiklik Emri', ['customer', 'provider'], ['project.projectId', 'workPackage.title', 'oldPrice', 'newPrice', 'changeReason', 'contractDate']),
        mk('tpl_roster_acceptance_v1', 'confirmed_roster_acceptance', 'Kesin Kadro Kabulü', ['team_member'], ['provider.fullName', 'team.legalPartyName', 'project.projectId', 'workPackage.title', 'contractDate']),
        mk('tpl_otp_acceptance_v1', 'otp_acceptance_record', 'OTP Kabul Kaydı', ['customer'], ['customer.fullName', 'project.projectId', 'workPackage.title', 'otpTransactionId', 'contractDate']),
        mk('tpl_final_delivery_v1', 'final_delivery_record', 'Teslim ve OTP Tutanağı', ['customer'], ['customer.fullName', 'project.projectId', 'offer.customerTotal', 'contractDate']),
        mk('tpl_terms_of_use_v1', 'terms_of_use', 'Kullanım Koşulları', ['public'], ['contractDate']),
        mk('tpl_prohibited_conduct_v1', 'prohibited_conduct_policy', 'Yasaklı Davranış Politikası', ['public'], ['contractDate']),
        mk('tpl_sanctions_policy_v1', 'sanctions_policy', 'Yaptırım Politikası', ['public'], ['contractDate']),
        mk('tpl_privacy_policy_v1', 'privacy_policy', 'Gizlilik Politikası', ['public'], ['contractDate']),
        mk('tpl_cookie_policy_v1', 'cookie_policy', 'Çerez Politikası', ['public'], ['contractDate']),
        mk('tpl_trust_and_safety_v1', 'trust_and_safety_policy', 'Güven ve Güvenlik İlkeleri', ['public'], ['contractDate']),
        mk('tpl_complaint_appeal_v1', 'complaint_and_appeal_policy', 'Şikâyet ve İtiraz Politikası', ['public'], ['contractDate']),
        mk('tpl_cancellation_refund_v1', 'cancellation_refund_policy', 'İptal, Cayma ve İade Politikası', ['public'], ['contractDate']),
        mk('tpl_service_request_summary_v1', 'service_request_summary', 'Hizmet Talebi Özeti', ['customer'], ['customer.fullName', 'workPackage.title', 'contractDate']),
        mk('tpl_offer_record_v1', 'offer_record', 'Teklif Belgesi', ['provider'], ['provider.fullName', 'offer.customerTotal', 'contractDate']),
        mk('tpl_accepted_offer_record_v1', 'accepted_offer_record', 'Kabul Edilen Teklif Kaydı', ['customer'], ['customer.fullName', 'provider.fullName', 'offer.customerTotal', 'contractDate']),
        mk('tpl_payment_terms_v1', 'payment_terms', 'Ödeme Koşulları', ['customer'], ['customer.fullName', 'offer.customerTotal', 'contractDate'], true),
        mk('tpl_work_order_v1', 'work_order', 'İş Emri', ['customer', 'provider'], ['customer.fullName', 'provider.fullName', 'workPackage.title', 'contractDate']),
        mk('tpl_corporate_customer_v1', 'corporate_customer_agreement', 'Kurumsal Müşteri Sözleşmesi', ['corporate_requester'], ['customer.fullName', 'contractDate']),
        mk('tpl_corporate_authorized_user_v1', 'corporate_authorized_user_agreement', 'Kurumsal Yetkili Kullanıcı Taahhüdü', ['corporate_requester'], ['customer.fullName', 'contractDate']),
        mk('tpl_corporate_approval_record_v1', 'corporate_approval_record', 'Kurumsal Onay Kaydı', ['corporate_requester'], ['customer.fullName', 'project.projectId', 'contractDate']),
        mk('tpl_corporate_recurring_plan_v1', 'corporate_recurring_plan', 'Kurumsal Periyodik Plan', ['corporate_requester'], ['customer.fullName', 'contractDate']),
        mk('tpl_pest_provider_v1', 'pest_provider_agreement', 'Haşere Kontrolü Sağlayıcı Sözleşmesi', ['provider'], ['provider.fullName', 'contractDate']),
        mk('tpl_pest_customer_safety_v1', 'pest_customer_safety_notice', 'Haşere Uygulaması Müşteri Güvenlik Bilgilendirmesi', ['customer'], ['customer.fullName', 'contractDate']),
        mk('tpl_pest_application_report_v1', 'pest_application_report', 'Haşere Uygulama Raporu', ['provider'], ['provider.fullName', 'project.projectId', 'contractDate']),
        mk('tpl_periodic_maintenance_plan_v1', 'periodic_maintenance_plan', 'Periyodik Bakım Planı', ['customer'], ['customer.fullName', 'contractDate']),
        mk('tpl_periodic_visit_report_v1', 'periodic_visit_report', 'Periyodik Ziyaret Raporu', ['provider'], ['provider.fullName', 'project.projectId', 'contractDate']),
        mk('tpl_periodic_official_inspection_v1', 'periodic_official_inspection_report', 'Periyodik Resmi Muayene Raporu', ['provider'], ['provider.fullName', 'project.projectId', 'contractDate']),
    ];
}
async function writeAudit(event) {
    const eventId = `lae_${(0, crypto_1.randomBytes)(8).toString('hex')}`;
    await db()
        .collection('legalAuditEvents')
        .doc(eventId)
        .set({
        eventId,
        ...event,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
}
exports.seedLegalTestTemplates = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const uid = requireAuth(request);
    const privileged = await isPrivilegedLegalAdmin(uid);
    const isSuperTest = request.data?.isSuperTest === true;
    if (!privileged && !isSuperTest) {
        throw new https_1.HttpsError('permission-denied', 'Yetkisiz.');
    }
    const templates = seedTemplates();
    const batch = db().batch();
    for (const t of templates) {
        const id = String(t.templateId);
        const ref = db().collection('legalDocumentTemplates').doc(id);
        batch.set(ref, {
            ...t,
            createdBy: uid,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
            publishedAt: firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true });
    }
    await batch.commit();
    await writeAudit({
        eventType: 'template_published',
        actorUserId: uid,
        reason: 'seed_approved_for_test_templates',
        metadata: { count: templates.length },
        isTestData: true,
    });
    return {
        ok: true,
        count: templates.length,
        warning: ATTORNEY_BANNER,
        legalReviewStatus: 'approved_for_test',
    };
});
exports.generateLegalDocumentInstance = (0, https_1.onCall)({ region: callable_regions_1.PRODUCT_PAGE_CALLABLE_REGIONS }, async (request) => {
    const uid = requireAuth(request);
    const data = (request.data ?? {});
    const templateId = String(data.templateId ?? '').trim();
    const documentType = String(data.documentType ?? '').trim();
    const isTestData = data.isTestData === true;
    const testRunId = String(data.testRunId ?? '').trim();
    const placeholderData = data.placeholderData ?? {};
    const requiredPartyUserIds = Array.isArray(data.requiredPartyUserIds)
        ? data.requiredPartyUserIds.map(String)
        : [uid];
    if (!templateId && !documentType) {
        throw new https_1.HttpsError('invalid-argument', 'templateId veya documentType gerekli.');
    }
    if (isTestData && !testRunId) {
        throw new https_1.HttpsError('invalid-argument', 'testRunId zorunlu (test verisi).');
    }
    let templateSnap;
    if (templateId) {
        templateSnap = await db().collection('legalDocumentTemplates').doc(templateId).get();
    }
    else {
        const q = await db()
            .collection('legalDocumentTemplates')
            .where('documentType', '==', documentType)
            .where('isActive', '==', true)
            .limit(5)
            .get();
        templateSnap = q.docs[0];
    }
    if (!templateSnap || !templateSnap.exists) {
        throw new https_1.HttpsError('not-found', 'Şablon bulunamadı. Önce test şablonlarını oluşturun.');
    }
    const template = templateSnap.data();
    const review = String(template.legalReviewStatus ?? 'draft');
    if (isTestData) {
        if (review !== 'approved_for_test' && review !== 'approved_for_production') {
            throw new https_1.HttpsError('failed-precondition', 'LEGAL_TEMPLATE_NOT_PRODUCTION_APPROVED: Test için onaylı şablon gerekli.');
        }
    }
    else if (review !== 'approved_for_production') {
        throw new https_1.HttpsError('failed-precondition', 'LEGAL_TEMPLATE_NOT_PRODUCTION_APPROVED: Üretim için hukukçu onayı gerekli. ' +
            ATTORNEY_BANNER);
    }
    const contentTemplate = String(template.contentTemplate ?? '');
    const summaryTemplate = String(template.summaryTemplate ?? '');
    const requiredFields = template.requiredDataFields ?? [];
    const missingFields = requiredFields.filter((f) => !(placeholderData[f] ?? '').trim());
    if (missingFields.length > 0) {
        throw new https_1.HttpsError('failed-precondition', `REQUIRED_PLACEHOLDER_MISSING: ${missingFields.join(', ')}`);
    }
    const rendered = substitute(contentTemplate, placeholderData);
    const summary = substitute(summaryTemplate, placeholderData);
    if (rendered.missing.length > 0) {
        throw new https_1.HttpsError('failed-precondition', `REQUIRED_PLACEHOLDER_MISSING: ${rendered.missing.join(', ')}`);
    }
    const hash = sha256(rendered.content);
    const documentInstanceId = `ldi_${(0, crypto_1.randomBytes)(10).toString('hex')}`;
    const htmlPath = `legal_archives/${isTestData ? 'test' : 'prod'}/${documentInstanceId}.html`;
    const instance = {
        documentInstanceId,
        templateId: String(template.templateId ?? templateSnap.id),
        templateVersion: String(template.version ?? '1.0.0'),
        documentType: String(template.documentType),
        title: String(template.title ?? ''),
        legalReviewStatusSnapshot: review,
        language: 'tr',
        country: 'TR',
        documentStatus: 'awaiting_parties',
        transactionType: String(data.transactionType ?? ''),
        projectId: data.projectId ? String(data.projectId) : null,
        parentJobId: data.parentJobId ? String(data.parentJobId) : null,
        workPackageId: data.workPackageId ? String(data.workPackageId) : null,
        discoveryRequestId: data.discoveryRequestId
            ? String(data.discoveryRequestId)
            : null,
        offerId: data.offerId ? String(data.offerId) : null,
        teamOfferId: data.teamOfferId ? String(data.teamOfferId) : null,
        teamProjectId: data.teamProjectId ? String(data.teamProjectId) : null,
        milestoneId: data.milestoneId ? String(data.milestoneId) : null,
        assignmentId: data.assignmentId ? String(data.assignmentId) : null,
        paymentId: data.paymentId ? String(data.paymentId) : null,
        changeOrderId: data.changeOrderId ? String(data.changeOrderId) : null,
        categoryId: data.categoryId ? String(data.categoryId) : null,
        serviceId: data.serviceId ? String(data.serviceId) : null,
        customerId: data.customerId ? String(data.customerId) : null,
        providerId: data.providerId ? String(data.providerId) : null,
        discoveryOperatorId: data.discoveryOperatorId
            ? String(data.discoveryOperatorId)
            : null,
        teamId: data.teamId ? String(data.teamId) : null,
        teamLegalPartyId: data.teamLegalPartyId ? String(data.teamLegalPartyId) : null,
        requiredPartyUserIds,
        renderedContentSnapshot: rendered.content,
        renderedSummarySnapshot: summary.content,
        renderedHtmlPath: htmlPath,
        renderedPdfPath: null,
        pdfGenerationStatus: 'not_implemented',
        documentHashAlgorithm: 'SHA-256',
        documentHash: hash,
        dataSnapshot: placeholderData,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        finalizedAt: null,
        copyDeliveryStatus: 'in_app_only',
        copyDeliveryMethod: 'in_app',
        emailDeliveryStatus: 'pending_email_integration',
        isTestData,
        testRunId: isTestData ? testRunId : null,
        createdByUserId: uid,
    };
    await db().collection('legalDocumentInstances').doc(documentInstanceId).set(instance);
    const partyRoleByUserId = data.partyRoleByUserId ?? {};
    // Pending acceptance stubs for required parties (server-created).
    for (const partyUid of requiredPartyUserIds) {
        const acceptanceId = `lac_${(0, crypto_1.randomBytes)(8).toString('hex')}`;
        await db()
            .collection('legalAcceptances')
            .doc(acceptanceId)
            .set({
            acceptanceId,
            documentInstanceId,
            templateId: instance.templateId,
            templateVersion: instance.templateVersion,
            documentHash: hash,
            documentType: instance.documentType,
            userId: partyUid,
            partyRole: String(partyRoleByUserId[partyUid] ?? 'party'),
            acceptanceStatus: 'pending',
            acceptanceMethod: String(template.acceptanceMethod ?? 'authenticated_click'),
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            isTestData,
            testRunId: isTestData ? testRunId : null,
            projectId: instance.projectId,
            workPackageId: instance.workPackageId,
            offerId: instance.offerId,
            teamOfferId: instance.teamOfferId ?? instance.offerId,
            teamId: instance.teamId,
            categoryId: instance.categoryId,
            serviceId: instance.serviceId,
        });
    }
    await writeAudit({
        eventType: 'instance_generated',
        actorUserId: uid,
        templateId: instance.templateId,
        documentInstanceId,
        projectId: instance.projectId,
        afterHash: hash,
        isTestData,
        testRunId: isTestData ? testRunId : null,
    });
    await writeAudit({
        eventType: 'hash_created',
        actorUserId: uid,
        documentInstanceId,
        afterHash: hash,
        isTestData,
        testRunId: isTestData ? testRunId : null,
    });
    return {
        ok: true,
        documentInstanceId,
        documentHash: hash,
        documentHashAlgorithm: 'SHA-256',
        documentStatus: 'awaiting_parties',
        pdfGenerationStatus: 'not_implemented',
        copyDeliveryStatus: 'in_app_only',
        emailDeliveryStatus: 'pending_email_integration',
        warning: review === 'approved_for_test' ? ATTORNEY_BANNER : null,
    };
});
exports.acceptLegalDocument = (0, https_1.onCall)({ region: callable_regions_1.PRODUCT_PAGE_CALLABLE_REGIONS }, async (request) => {
    const uid = requireAuth(request);
    const data = (request.data ?? {});
    const documentInstanceId = String(data.documentInstanceId ?? '').trim();
    const expectedHash = String(data.documentHash ?? '').trim().toLowerCase();
    const action = String(data.action ?? 'accept').trim(); // accept | reject
    if (!documentInstanceId) {
        throw new https_1.HttpsError('invalid-argument', 'documentInstanceId gerekli.');
    }
    const instanceRef = db().collection('legalDocumentInstances').doc(documentInstanceId);
    const instanceSnap = await instanceRef.get();
    if (!instanceSnap.exists) {
        throw new https_1.HttpsError('not-found', 'Belge örneği bulunamadı.');
    }
    const instance = instanceSnap.data();
    const parties = instance.requiredPartyUserIds ?? [];
    if (!parties.includes(uid)) {
        throw new https_1.HttpsError('permission-denied', 'Bu belge için gerekli taraf değilsiniz. Başkası adına kabul edilemez.');
    }
    const storedHash = String(instance.documentHash ?? '').toLowerCase();
    if (expectedHash && expectedHash !== storedHash) {
        throw new https_1.HttpsError('failed-precondition', 'DOCUMENT_HASH_MISMATCH');
    }
    const content = String(instance.renderedContentSnapshot ?? '');
    if (sha256(content) !== storedHash) {
        throw new https_1.HttpsError('failed-precondition', 'DOCUMENT_HASH_MISMATCH');
    }
    // Find pending acceptance for this user
    const accQ = await db()
        .collection('legalAcceptances')
        .where('documentInstanceId', '==', documentInstanceId)
        .where('userId', '==', uid)
        .limit(3)
        .get();
    if (accQ.empty) {
        throw new https_1.HttpsError('not-found', 'Kabul kaydı bulunamadı.');
    }
    const accDoc = accQ.docs[0];
    const acc = accDoc.data();
    if (acc.acceptanceStatus === 'accepted') {
        return { ok: true, alreadyAccepted: true, acceptanceId: accDoc.id };
    }
    const status = action === 'reject' ? 'rejected' : 'accepted';
    // Server time only — never trust client acceptedAt.
    await accDoc.ref.update({
        acceptanceStatus: status,
        acceptedAtServer: firestore_1.FieldValue.serverTimestamp(),
        ...(status === 'accepted'
            ? {
                acceptedAt: firestore_1.FieldValue.serverTimestamp(),
                checkboxConfirmedAt: firestore_1.FieldValue.serverTimestamp(),
                copyDeliveredAt: firestore_1.FieldValue.serverTimestamp(),
                copyDeliveryMethod: 'in_app',
                copyDeliveryStatus: 'in_app_available',
            }
            : {
                rejectedAt: firestore_1.FieldValue.serverTimestamp(),
            }),
        ipAddress: request.rawRequest?.ip ?? null,
        userAgent: request.rawRequest?.headers?.['user-agent'] ?? null,
        locale: 'tr',
        documentHash: storedHash,
    });
    // Recompute instance status
    const allAcc = await db()
        .collection('legalAcceptances')
        .where('documentInstanceId', '==', documentInstanceId)
        .get();
    const statuses = allAcc.docs.map((d) => String(d.data().acceptanceStatus));
    let documentStatus = 'awaiting_parties';
    if (statuses.some((s) => s === 'rejected')) {
        documentStatus = 'cancelled';
    }
    else if (statuses.every((s) => s === 'accepted')) {
        documentStatus = 'accepted';
    }
    else if (statuses.some((s) => s === 'accepted')) {
        documentStatus = 'partially_accepted';
    }
    const updates = {
        documentStatus,
    };
    if (documentStatus === 'accepted') {
        updates['finalizedAt'] = firestore_1.FieldValue.serverTimestamp();
        updates['documentStatus'] = 'effective';
    }
    await instanceRef.update(updates);
    await writeAudit({
        eventType: status === 'accepted' ? 'document_accepted' : 'document_rejected',
        actorUserId: uid,
        documentInstanceId,
        acceptanceId: accDoc.id,
        afterHash: storedHash,
        isTestData: instance.isTestData === true,
        testRunId: instance.testRunId ?? null,
    });
    return {
        ok: true,
        acceptanceId: accDoc.id,
        acceptanceStatus: status,
        documentStatus: documentStatus === 'accepted' ? 'effective' : documentStatus,
        acceptedAtServer: true,
        copyDeliveryStatus: 'in_app_available',
        emailDeliveryStatus: 'pending_email_integration',
    };
});
exports.verifyLegalDocumentHash = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    requireAuth(request);
    const documentInstanceId = String(request.data?.documentInstanceId ?? '').trim();
    if (!documentInstanceId) {
        throw new https_1.HttpsError('invalid-argument', 'documentInstanceId gerekli.');
    }
    const snap = await db()
        .collection('legalDocumentInstances')
        .doc(documentInstanceId)
        .get();
    if (!snap.exists) {
        throw new https_1.HttpsError('not-found', 'Belge bulunamadı.');
    }
    const d = snap.data();
    const content = String(d.renderedContentSnapshot ?? '');
    const stored = String(d.documentHash ?? '').toLowerCase();
    const computed = sha256(content);
    return {
        ok: computed === stored,
        documentInstanceId,
        algorithm: 'SHA-256',
        storedHash: stored,
        computedHash: computed,
        pdfGenerationStatus: d.pdfGenerationStatus ?? 'not_implemented',
    };
});
exports.createContractChangeOrder = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const uid = requireAuth(request);
    const data = (request.data ?? {});
    const isTestData = data.isTestData === true;
    const testRunId = String(data.testRunId ?? '').trim();
    if (isTestData && !testRunId) {
        throw new https_1.HttpsError('invalid-argument', 'testRunId zorunlu.');
    }
    const changeOrderId = `cco_${(0, crypto_1.randomBytes)(8).toString('hex')}`;
    const jobId = data.jobId ? String(data.jobId).trim() : '';
    const doc = {
        changeOrderId,
        jobId: jobId || null,
        parentJobId: jobId || null,
        projectId: data.projectId ? String(data.projectId) : null,
        workPackageId: data.workPackageId ? String(data.workPackageId) : null,
        teamProjectId: data.teamProjectId ? String(data.teamProjectId) : null,
        milestoneId: data.milestoneId ? String(data.milestoneId) : null,
        requestedByUserId: uid,
        changeType: String(data.changeType ?? 'scope'),
        changeReason: String(data.changeReason ?? ''),
        oldScopeSnapshot: data.oldScopeSnapshot ?? null,
        newScopeSnapshot: data.newScopeSnapshot ?? null,
        oldPriceSnapshot: data.oldPriceSnapshot ?? null,
        newPriceSnapshot: data.newPriceSnapshot ?? null,
        oldScheduleSnapshot: data.oldScheduleSnapshot ?? null,
        newScheduleSnapshot: data.newScheduleSnapshot ?? null,
        oldMaterialResponsibility: data.oldMaterialResponsibility ?? null,
        newMaterialResponsibility: data.newMaterialResponsibility ?? null,
        affectedDocumentInstanceIds: data.affectedDocumentInstanceIds ?? [],
        requiredPartyUserIds: data.requiredPartyUserIds ?? [uid],
        status: 'awaiting_acceptance',
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        submittedAt: firestore_1.FieldValue.serverTimestamp(),
        isTestData,
        testRunId: isTestData ? testRunId : null,
    };
    await db().collection('contractChangeOrders').doc(changeOrderId).set(doc);
    await writeAudit({
        eventType: 'change_order_created',
        actorUserId: uid,
        projectId: doc.projectId,
        metadata: { changeOrderId },
        isTestData,
        testRunId: isTestData ? testRunId : null,
    });
    return { ok: true, changeOrderId, status: 'awaiting_acceptance' };
});
exports.createLegalDisputeCase = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const uid = requireAuth(request);
    const data = (request.data ?? {});
    const isTestData = data.isTestData === true;
    const testRunId = String(data.testRunId ?? '').trim();
    const caseId = `ldc_${(0, crypto_1.randomBytes)(8).toString('hex')}`;
    await db()
        .collection('legalDisputeCases')
        .doc(caseId)
        .set({
        caseId,
        projectId: data.projectId ? String(data.projectId) : null,
        workPackageId: data.workPackageId ? String(data.workPackageId) : null,
        teamProjectId: data.teamProjectId ? String(data.teamProjectId) : null,
        customerId: data.customerId ? String(data.customerId) : uid,
        providerIds: data.providerIds ?? [],
        teamId: data.teamId ? String(data.teamId) : null,
        relatedDocumentInstanceIds: data.relatedDocumentInstanceIds ?? [],
        relatedAcceptanceIds: data.relatedAcceptanceIds ?? [],
        caseType: String(data.caseType ?? 'service_dispute'),
        customerClaim: String(data.customerClaim ?? ''),
        status: 'open',
        priority: 'normal',
        openedAt: firestore_1.FieldValue.serverTimestamp(),
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        isTestData,
        testRunId: isTestData ? testRunId : null,
    });
    await writeAudit({
        eventType: 'dispute_opened',
        actorUserId: uid,
        projectId: data.projectId ? String(data.projectId) : null,
        metadata: { caseId },
        isTestData,
        testRunId: isTestData ? testRunId : null,
    });
    return { ok: true, caseId };
});
exports.exportLegalDisputeBundle = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const uid = requireAuth(request);
    const caseId = String(request.data?.caseId ?? '').trim();
    if (!caseId)
        throw new https_1.HttpsError('invalid-argument', 'caseId gerekli.');
    const caseSnap = await db().collection('legalDisputeCases').doc(caseId).get();
    if (!caseSnap.exists)
        throw new https_1.HttpsError('not-found', 'Dosya bulunamadı.');
    const c = caseSnap.data();
    const docIds = c.relatedDocumentInstanceIds ?? [];
    const docs = [];
    for (const id of docIds) {
        const s = await db().collection('legalDocumentInstances').doc(id).get();
        if (s.exists) {
            const d = s.data();
            docs.push({
                documentInstanceId: id,
                title: d.title,
                documentHash: d.documentHash,
                documentType: d.documentType,
                templateVersion: d.templateVersion,
            });
        }
    }
    await writeAudit({
        eventType: 'export_created',
        actorUserId: uid,
        metadata: { caseId, documentCount: docs.length },
        isTestData: c.isTestData === true,
        testRunId: c.testRunId ?? null,
    });
    return {
        ok: true,
        caseId,
        bundle: {
            case: {
                caseId,
                status: c.status,
                projectId: c.projectId,
                caseType: c.caseType,
            },
            documents: docs,
            note: 'Kişisel veri alanları sadeleştirilmiştir.',
        },
    };
});
exports.cleanupLegalTestData = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const uid = requireAuth(request);
    const testRunId = String(request.data?.testRunId ?? '').trim();
    if (!testRunId) {
        throw new https_1.HttpsError('invalid-argument', 'testRunId gerekli.');
    }
    const collections = [
        'legalDocumentInstances',
        'legalAcceptances',
        'contractChangeOrders',
        'legalDisputeCases',
        'legalAuditEvents',
        'incidentDamageRecords',
    ];
    let deleted = 0;
    for (const col of collections) {
        const snap = await db()
            .collection(col)
            .where('isTestData', '==', true)
            .where('testRunId', '==', testRunId)
            .limit(400)
            .get();
        const batch = db().batch();
        for (const doc of snap.docs) {
            batch.delete(doc.ref);
            deleted += 1;
        }
        if (!snap.empty)
            await batch.commit();
    }
    return { ok: true, deleted, testRunId, actorUserId: uid };
});
/** Pure helpers exported for unit-style tests via TS compile. */
exports.__legalTestHelpers = {
    sha256,
    substitute,
    ATTORNEY_BANNER,
    seedTemplates,
    REAL_CONTENT,
};
