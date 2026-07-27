import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

/// Firestore başlangıç verilerini otomatik olarak oluşturur
/// Bu fonksiyon sadece bir kez çalıştırılmalıdır
class FirestoreInitializer {
  final FirebaseFirestore _firestore = FirebaseFirestore.instance;

  /// Kategorileri Firestore'a ekler
  /// Eğer kategoriler zaten varsa tekrar eklemez (idempotent)
  Future<bool> initializeCategories() async {
    try {
      // Önce kategorilerin var olup olmadığını kontrol et
      // Timeout ekleyerek Firebase bağlantısını bekle
      final categoriesSnapshot = await _firestore
          .collection('categories')
          .limit(1)
          .get()
          .timeout(
            const Duration(seconds: 10),
            onTimeout: () {
              debugPrint(
                '⚠️ Kategori kontrolü timeout oldu, yine de eklemeyi deneyeceğiz',
              );
              return _firestore.collection('categories').limit(1).get();
            },
          );

      if (categoriesSnapshot.docs.isNotEmpty) {
        debugPrint(
          '✅ Kategoriler zaten mevcut (${categoriesSnapshot.docs.length} kategori bulundu), tekrar eklenmedi.',
        );
        return false; // Zaten var
      }

      // Kategoriler yoksa ekle
      final categories = [
        {
          "name": "Su Tesisatı",
          "icon": "water_drop_outlined",
          "color": 4292992510, // 0xFFE0F2FE
          "order": 1,
        },
        {
          "name": "Elektrik",
          "icon": "bolt_outlined",
          "color": 4294965443, // 0xFFFEF9C3
          "order": 2,
        },
        {
          "name": "Kombi/Isıtma",
          "icon": "fire_extinguisher_outlined",
          "color": 4291826914, // 0xFFFEE2E2
          "order": 3,
        },
        {
          "name": "Gider/Kanal",
          "icon": "plumbing_outlined",
          "color": 4290311115, // 0xFFECFCCB
          "order": 4,
        },
        {
          "name": "Boya",
          "icon": "format_paint_outlined",
          "color": 4290118399, // 0xFFF3E8FF
          "order": 5,
        },
        {
          "name": "Fayans",
          "icon": "grid_view_outlined",
          "color": 4288268286, // 0xFFDBEAFE
          "order": 6,
        },
        {
          "name": "Temizlik",
          "icon": "cleaning_services_outlined",
          "color": 4286610689, // 0xFFCCFBF1
          "order": 7,
        },
        {
          "name": "Montaj",
          "icon": "handyman_outlined",
          "color": 4294930901, // 0xFFFFEDD5
          "order": 8,
        },
        {
          "name": "Pencere",
          "icon": "window_outlined",
          "color": 4291299307, // 0xFFE5E7EB
          "order": 9,
        },
        {
          "name": "Tadilat",
          "icon": "construction_outlined",
          "color": 4292549887, // 0xFFFAE8FF
          "order": 10,
        },
        {
          "name": "Nakliye",
          "icon": "local_shipping_outlined",
          "color": 4294967282, // 0xFFFFF1F2
          "order": 11,
        },
        {
          "name": "Diğer",
          "icon": "more_horiz_outlined",
          "color": 4291714502, // 0xFFF3F4F6
          "order": 12,
        },
      ];

      // Batch write kullanarak hepsini birden ekle (daha hızlı)
      final batch = _firestore.batch();

      for (var category in categories) {
        final docRef = _firestore.collection('categories').doc();
        batch.set(docRef, category);
      }

      await batch.commit();

      debugPrint('✅ ${categories.length} kategori başarıyla eklendi!');
      return true; // Başarılı
    } catch (e) {
      debugPrint('❌ Kategori eklenirken hata oluştu: $e');
      return false; // Hata
    }
  }

  /// Tüm başlangıç verilerini oluşturur
  Future<void> initializeAll() async {
    debugPrint('🔄 Firestore başlangıç verileri oluşturuluyor...');
    // await initializeCategories(); // Eski kategori yapısı devre dışı
    await initializeServiceTypes(); // Yeni unified yapı
    await initializeLegalDocs();
    debugPrint('✅ Firestore başlangıç verileri oluşturuldu!');
  }

  /// Service Types (Unified Category System) Seed
  /// Admin paneliyle ortak kullanılan 'serviceTypes' koleksiyonunu doldurur.
  Future<void> initializeServiceTypes() async {
    try {
      final snapshot = await _firestore
          .collection('serviceTypes')
          .limit(1)
          .get()
          .timeout(
            const Duration(seconds: 10),
            onTimeout: () {
              return _firestore.collection('serviceTypes').limit(1).get();
            },
          );

      if (snapshot.docs.isNotEmpty) {
        debugPrint('✅ Service Types zaten mevcut, seed atlanıyor.');
        return;
      }

      final categories = [
        "Temizlik",
        "Su Tesisatı",
        "Elektrik",
        "Boya/Badana",
        "Montaj",
        "Tadilat",
        "Beyaz Eşya",
        "Kombi ve Klima",
        "Peyzaj",
        "Kapı / Pencere",
        "İlaçlama",
        "Periyodik Bakım",
      ];

      final subSkills = {
        "Temizlik": [
          "Ev temizliği",
          "Ofis temizliği",
          "İnşaat sonrası",
          "Halı/Koltuk yıkama",
        ],
        "Su Tesisatı": [
          "Su kaçağı",
          "Tıkanıklık",
          "Kombi/Petek",
          "Doğalgaz tesisat",
        ],
        "Elektrik": ["Kısa devre", "Sigorta/kaçak", "Aydınlatma", "Topraklama"],
        "Boya/Badana": ["Düz boya", "Alçı/Sıva", "Duvar kağıdı", "Saten"],
        "Montaj": ["Dolap/Kapı", "TV ünitesi", "Avize/Lamba", "Beyaz eşya"],
        "Tadilat": ["Banyo/WC", "Mutfak", "Zemin/Döşeme", "Çatı"],
        "Beyaz Eşya": ["Çamaşır", "Bulaşık", "Buzdolabı", "Fırın/Setüstü"],
        "Kombi ve Klima": [
          "Montaj",
          "Sökme/Takma",
          "Gaz dolumu",
          "Bakım/Temizlik",
        ],
        "Peyzaj": ["Çim biçme", "Budama", "Sulama sistemi", "Bahçe düzenleme"],
        "Kapı / Pencere": ["Onarım", "Değişim", "Montaj", "Aksesuar"],
        "İlaçlama": [
          "Hamam böceği / karınca",
          "Kemirgen",
          "Genel haşere",
          "Periyodik program",
        ],
        "Periyodik Bakım": [
          "Ev bakım kontrolü",
          "Mevsimsel bakım",
          "Apartman / site bakımı",
          "Teknik sistem bakımı",
        ],
      };

      final batch = _firestore.batch();

      for (var cat in categories) {
        final docRef = _firestore.collection('serviceTypes').doc();
        // Fallback subskills or empty
        final skills = subSkills[cat] ?? [];

        final data = {
          'name': cat,
          'active': true,
          'unitPrice': 0,
          'extraPerRoom': 0,
          'layers': [
            {'name': 'Genel', 'details': skills},
          ],
          'updatedAt': FieldValue.serverTimestamp(),
        };
        batch.set(docRef, data);
      }

      await batch.commit();
      debugPrint('✅ Service Types (Unified) başarıyla oluşturuldu.');
    } catch (e) {
      debugPrint('❌ Service Types seed hatası: $e');
    }
  }

  /// Apple uyumlu Gizlilik Politikası ve aracılık vurgulu Kullanım Şartları seed'i
  /// Idempotent: legal_docs koleksiyonunda aktif doküman varsa eklemez.
  Future<void> initializeLegalDocs() async {
    try {
      final snapshot = await _firestore
          .collection('legal_docs')
          .where('active', isEqualTo: true)
          .limit(1)
          .get()
          .timeout(
            const Duration(seconds: 10),
            onTimeout: () {
              debugPrint(
                '⚠️ legal_docs kontrolü timeout, yine de devam ediyoruz.',
              );
              return _firestore
                  .collection('legal_docs')
                  .where('active', isEqualTo: true)
                  .limit(1)
                  .get();
            },
          );

      if (snapshot.docs.isNotEmpty) {
        debugPrint('✅ legal_docs aktif belge bulundu, seed atlanıyor.');
        return;
      }

      final docs = [
        {
          'title': 'Privacy Policy',
          'category': 'kvkk',
          'active': true,
          'updatedAt': DateTime.now(),
          'content': '''
Privacy Policy (Cleanza)

1) Data Controller & Scope
Cleanza, bağımsız hizmet sağlayıcılar ile kullanıcıları buluşturan bir platformdur. Bu uygulamada toplanan kişisel veriler, hizmet sunumu için gereken en az veri ilkesiyle işlenir.

2) Collected Data
- Hesap: İsim, e-posta, telefon (SMS doğrulamalı), şifre (hash), cihaz ve bildirim izinleri
- Hizmet: Adres/konum, fotoğraf/video (isteğe bağlı), iş detayları
- Güvenlik: IP, cihaz bilgisi, hata logları

3) Purpose & Legal Basis
- Hizmet sağlama ve sözleşmenin ifası (iş talebi, eşleştirme, mesajlaşma, bildirim)
- Meşru menfaat (güvenlik, dolandırıcılık önleme, performans ölçümü)
- Açık rıza (bildirim izinleri, opsiyonel medya yükleme)

4) Sharing
- Bağımsız sağlayıcılarla sadece hizmet için gerekli bilgiler (adres/konum, iş detayı)
- Altyapı sağlayıcıları: barındırma, bildirim, analiz
- Yasal yükümlülük halinde resmi merciler

5) Retention
Hesap kapatma talebi veya mevzuat süresi dolduğunda veriler silinir/anomize edilir. Loglar makul süre saklanır.

6) Rights
KVKK/GDPR kapsamındaki erişim, düzeltme, silme, itiraz ve veri taşınabilirliği hakları için: destek@cleanza.com.tr

7) Security
Veriler transit ve at-rest şifrelenir; erişimler yetki kontrollüdür. SMS/eposta doğrulaması ve davranışsal kontroller dolandırıcılık riskine karşı uygulanır.

8) Children
Platform 18+ içindir; çocuk verisi bilinçli olarak işlenmez.

9) Updates
Politika değişiklikleri uygulama içi bildirimle duyurulur.
''',
        },
        {
          'title': 'Terms of Use',
          'category': 'contract',
          'active': true,
          'updatedAt': DateTime.now(),
          'content': '''
Kullanım Şartları (Cleanza)

1) Rol ve Model
Cleanza, bağımsız hizmet sağlayıcılar ile kullanıcıları buluşturan bir aracılık platformudur. Cleanza hizmeti bizzat vermez; sadece eşleştirme, organizasyon, ödeme güvenliği ve itiraz/keşif koordinasyonunu sağlar.

2) Hesap ve Doğrulama
- Kullanıcı ve sağlayıcı hesapları için doğru, güncel bilgi zorunludur.
- Telefon SMS doğrulaması ve e-posta doğrulaması olmadan hesap kullanımı kısıtlanabilir.

3) İş Akışı
- Kullanıcı iş talebi oluşturur; bağımsız sağlayıcı teklif verebilir veya atanabilir.
- Ödeme, iş başında Cleanza güvenli kasasına (emanet) alınır; iş tamamlanınca kullanıcının onayıyla serbest bırakılır.
- İtiraz durumunda fiziki keşif/inceleme koordine edilir; karar doğrultusunda ödeme serbest bırakılır veya iade/indirim uygulanır.

4) Ücretler
- Hizmet bedeli, ilan edilen fiyat algoritması ve sağlayıcı tekliflerine göre belirlenir.
- Platform ücretleri ve vergiler, ödeme adımında şeffaf biçimde gösterilir.

5) Güvenlik ve Yasaklar
- Yanıltıcı ilan, sahte belge, spam, taciz, dolandırıcılık girişimi yasaktır.
- Cleanza, güvenlik veya uyum gerekçesiyle hesapları askıya alma/sonlandırma hakkını saklı tutar.

6) Sorumluluk Sınırı
- Hizmet, bağımsız sağlayıcılarca sunulur; işin icrası, zamanında tamamlanması ve kalite sorumluluğu sağlayıcıya aittir.
- Cleanza’nın sorumluluğu, yürürlükteki mevzuat uyarınca platform aracılık hizmeti ve kasa/ödeme akışı ile sınırlıdır.

7) Fikri Haklar
Uygulama, marka ve içerik hakları Cleanza’ya aittir. Kullanıcılar sadece kişisel kullanım hakkına sahiptir.

8) Veri Koruma
Gizlilik Politikası bu şartların ayrılmaz parçasıdır. Kullanıcılar, politikayı kabul ederek uygulamayı kullanır.

9) Uygulanacak Hukuk
Türkiye Cumhuriyeti kanunları geçerlidir. Yetkili mahkeme, Cleanza’nın bulunduğu yer mahkemeleridir.
''',
        },
      ];

      final batch = _firestore.batch();
      for (final doc in docs) {
        final ref = _firestore.collection('legal_docs').doc();
        batch.set(ref, doc);
      }
      await batch.commit();
      debugPrint('✅ legal_docs için Privacy Policy ve Terms of Use eklendi.');
    } catch (e) {
      debugPrint('❌ legal_docs seed hatası: $e');
    }
  }
}
