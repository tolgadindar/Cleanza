/// Presentation-only image resolver for subcategory ("hizmet türü") tiles —
/// mirrors [CategoryImageAssets]'s pattern, one level deeper. Source photos:
/// office-produced library, optimized (max 480px, JPEG q82) and placed under
/// `assets/images/subcategories/{category-slug}/{subtitle-slug}-v1.jpg`
/// (2026-11-23). Canonical subtitle labels come from
/// lib/features/job_create/job_intake_config.dart's serviceTypes lists —
/// this map's keys must match those labels exactly (not the image filename).
///
/// All 117 customer-intake service labels have a storefront image. The
/// 2026-11-23 production library supplies the six late category sets; the
/// three adjacent service domains reuse the closest accurate category photo.
class SubcategoryImageAssets {
  SubcategoryImageAssets._();

  static const Map<String, Map<String, String>> _byCategory = {
    'Temizlik': {
      'Ev Temizliği': 'temizlik/ev-temizligi-v1.jpg',
      'Ofis Temizliği': 'temizlik/ofis-temizligi-v1.jpg',
      'Boş Ev Temizliği': 'temizlik/bos-ev-temizligi-v1.jpg',
      'Taşınma Öncesi / Sonrası Temizlik':
          'temizlik/tasinma-oncesi-sonrasi-temizlik-v1.jpg',
      'İnşaat Sonrası Temizlik': 'temizlik/insaat-sonrasi-temizlik-v1.jpg',
      'Koltuk / Yatak Temizliği': 'temizlik/koltuk-yatak-temizligi-v1.jpg',
      'Cam Temizliği': 'temizlik/cam-temizligi-v1.jpg',
      'Merdiven / Apartman Temizliği':
          'temizlik/merdiven-apartman-temizligi-v1.jpg',
      'Halı / Kilim Temizliği': 'temizlik/hali-kilim-temizligi-v1.jpg',
    },
    'Su Tesisatı': {
      'Su Kaçağı': 'su-tesisati/su-kacagi-v1.jpg',
      'Tıkanıklık Açma': 'su-tesisati/tikaniklik-acma-v1.jpg',
      'Musluk / Batarya Değişimi': 'su-tesisati/musluk-batarya-degisimi-v1.jpg',
      'Klozet / Rezervuar Arızası':
          'su-tesisati/klozet-rezervuar-arizasi-v1.jpg',
      'Lavabo / Duşakabin Gideri': 'su-tesisati/lavabo-dusakabin-gideri-v1.jpg',
      'Kombi / Petek Tesisatı': 'su-tesisati/kombi-petek-tesisati-v1.jpg',
      'Boru Değişimi': 'su-tesisati/boru-degisimi-v1.jpg',
      'Komple Tesisat Yenileme': 'su-tesisati/komple-tesisat-yenileme-v1.jpg',
      'Su Arıtma / Filtre Montajı':
          'su-tesisati/su-aritma-filtre-montaji-v1.jpg',
    },
    'Elektrik': {
      'Arıza': 'elektrik/ariza-v1.jpg',
      'Onarım': 'elektrik/onarim-v1.jpg',
      'Montaj': 'elektrik/montaj-v1.jpg',
      'Pano Yenileme / Güç Artışı': 'elektrik/pano-yenileme-guc-artisi-v1.jpg',
      'Komple Tesisat Yenileme': 'elektrik/komple-tesisat-yenileme-v1.jpg',
      'Aydınlatma': 'elektrik/aydinlatma-v1.jpg',
      'Priz / Anahtar': 'elektrik/priz-anahtar-v1.jpg',
      'Sigorta / Kaçak Akım': 'elektrik/sigorta-kacak-akim-v1.jpg',
    },
    'Boya/Badana': {
      'İç Cephe Boya': 'boya-badana/ic-cephe-boya-v1.jpg',
      'Dış Cephe Boya': 'boya-badana/dis-cephe-boya-v1.jpg',
      'Tek Oda Boya': 'boya-badana/tek-oda-boya-v1.jpg',
      'Tavan Boya': 'boya-badana/tavan-boya-v1.jpg',
      'Kapı / Pencere Boya': 'boya-badana/kapi-pencere-boya-v1.jpg',
      'Alçı / Sıva Tamiri': 'boya-badana/alci-siva-tamiri-v1.jpg',
      'Rutubet / Küf Onarımı': 'boya-badana/rutubet-kuf-onarimi-v1.jpg',
      'Duvar Kağıdı': 'boya-badana/duvar-kagidi-v1.jpg',
      'Dekoratif Boya': 'boya-badana/dekoratif-boya-v1.jpg',
    },
    'Montaj': {
      'Avize / Aydınlatma Montajı': 'montaj/avize-aydinlatma-montaji-v1.jpg',
      'TV Ünitesi / Televizyon Montajı':
          'montaj/tv-unitesi-televizyon-montaji-v1.jpg',
      'Raf / Dolap Montajı': 'montaj/raf-dolap-montaji-v1.jpg',
      'Perde / Korniş Montajı': 'montaj/perde-kornis-montaji-v1.jpg',
      'Mobilya Montajı': 'montaj/mobilya-montaji-v1.jpg',
      'Banyo Aksesuarı Montajı': 'montaj/banyo-aksesuari-montaji-v1.jpg',
      'Beyaz Eşya Bağlantı Montajı':
          'montaj/beyaz-esya-baglanti-montaji-v1.jpg',
      'Spor Aleti / Ürün Montajı': 'montaj/spor-aleti-urun-montaji-v1.jpg',
    },
    'Tadilat': {
      'Küçük Tamirat': 'tadilat/kucuk-tamirat-v1.jpg',
      'Banyo Tadilatı': 'tadilat/banyo-tadilati-v1.jpg',
      'Mutfak Tadilatı': 'tadilat/mutfak-tadilati-v1.jpg',
      'Fayans / Seramik': 'tadilat/fayans-seramik-v1.jpg',
      'Alçıpan': 'tadilat/alcipan-v1.jpg',
      'Zemin / Parke': 'tadilat/zemin-parke-v1.jpg',
      'Duvar Kırma / Örme': 'tadilat/duvar-kirma-orme-v1.jpg',
      'Kapı / Pencere Revizyonu': 'tadilat/kapi-pencere-revizyonu-v1.jpg',
      'Komple Tadilat': 'tadilat/komple-tadilat-v1.jpg',
    },
    'Beyaz Eşya': {
      'Çamaşır Makinesi': 'beyaz-esya/camasir-makinesi-v1.jpg',
      'Bulaşık Makinesi': 'beyaz-esya/bulasik-makinesi-v1.jpg',
      'Buzdolabı': 'beyaz-esya/buzdolabi-v1.jpg',
      'Fırın / Ocak': 'beyaz-esya/firin-ocak-v1.jpg',
      'Davlumbaz': 'beyaz-esya/davlumbaz-v1.jpg',
      'Kurutma Makinesi': 'beyaz-esya/kurutma-makinesi-v1.jpg',
      'Ankastre Montaj': 'beyaz-esya/ankastre-montaj-v1.jpg',
      'Arıza Tespiti': 'beyaz-esya/ariza-tespiti-v1.jpg',
    },
    'Kombi ve Klima': {
      'Kombi Bakımı': 'kombi-klima/kombi-bakimi-v1.jpg',
      'Kombi Arızası': 'kombi-klima/kombi-arizasi-v1.jpg',
      'Petek Temizliği': 'kombi-klima/petek-temizligi-v1.jpg',
      'Klima Bakımı': 'kombi-klima/klima-bakimi-v1.jpg',
      'Klima Montaj': 'kombi-klima/klima-montaj-v1.jpg',
      'Klima Demontaj': 'kombi-klima/klima-demontaj-v1.jpg',
      'Klima Gaz / Performans Sorunu':
          'kombi-klima/klima-gaz-performans-v1.jpg',
      'Termostat / Kumanda Sorunu': 'kombi-klima/termostat-kumanda-v1.jpg',
    },
    'Peyzaj': {
      'Bahçe Bakımı': 'peyzaj/bahce-bakimi-v1.jpg',
      'Çim Biçme': 'peyzaj/cim-bicme-v1.jpg',
      'Ağaç Budama': 'peyzaj/agac-budama-v1.jpg',
      'Bitki Dikimi': 'peyzaj/bitki-dikimi-v1.jpg',
      'Sulama Sistemi': 'peyzaj/sulama-sistemi-v1.jpg',
      'Toprak / Düzenleme': 'peyzaj/toprak-duzenleme-v1.jpg',
      'Peyzaj Tasarım': 'peyzaj/peyzaj-tasarim-v1.jpg',
      'Bahçe Temizliği': 'peyzaj/bahce-temizligi-v1.jpg',
    },
    'Kapı / Pencere': {
      'Kapı Tamiri': 'kapi-pencere/kapi-tamiri-v1.jpg',
      'Kapı Kilidi / Göbek Değişimi': 'kapi-pencere/kapi-kilidi-gobek-v1.jpg',
      'Pencere Tamiri': 'kapi-pencere/pencere-tamiri-v1.jpg',
      'PVC Ayarı': 'kapi-pencere/pvc-ayari-v1.jpg',
      'Sineklik': 'kapi-pencere/sineklik-v1.jpg',
      'Cam Değişimi': 'kapi-pencere/cam-degisimi-v1.jpg',
      'Kapı/Pencere Montaj': 'kapi-pencere/kapi-pencere-montaj-v1.jpg',
      'Menteşe / Kol / Aksesuar': 'kapi-pencere/mentese-kol-aksesuar-v1.jpg',
    },
    'Kapı/Pencere': {
      'Kapı Tamiri': 'kapi-pencere/kapi-tamiri-v1.jpg',
      'Kapı Kilidi / Göbek Değişimi': 'kapi-pencere/kapi-kilidi-gobek-v1.jpg',
      'Pencere Tamiri': 'kapi-pencere/pencere-tamiri-v1.jpg',
      'PVC Ayarı': 'kapi-pencere/pvc-ayari-v1.jpg',
      'Sineklik': 'kapi-pencere/sineklik-v1.jpg',
      'Cam Değişimi': 'kapi-pencere/cam-degisimi-v1.jpg',
      'Kapı/Pencere Montaj': 'kapi-pencere/kapi-pencere-montaj-v1.jpg',
      'Menteşe / Kol / Aksesuar': 'kapi-pencere/mentese-kol-aksesuar-v1.jpg',
    },
    'İlaçlama / Haşere': {
      'Hamam böceği': 'ilaclama-hasere/hamam-bocegi-v1.jpg',
      'Karınca': 'ilaclama-hasere/karinca-v1.jpg',
      'Fare': 'ilaclama-hasere/fare-v1.jpg',
      'Tahtakurusu': 'ilaclama-hasere/tahtakurusu-v1.jpg',
      'Pire': 'ilaclama-hasere/pire-v1.jpg',
      'Sivrisinek': 'ilaclama-hasere/sivrisinek-v1.jpg',
      'Kene': 'ilaclama-hasere/kene-v1.jpg',
      'Güve': 'ilaclama-hasere/guve-v1.jpg',
      'Arı / Eşek arısı': 'ilaclama-hasere/ari-esek-arisi-v1.jpg',
    },
    'Periyodik Bakım': {
      'Klima Bakımı': 'periyodik-bakim/klima-bakimi-v1.jpg',
      'Kombi Bakımı': 'periyodik-bakim/kombi-bakimi-v1.jpg',
      'Elektrik Tesisatı Kontrolü':
          'periyodik-bakim/elektrik-tesisati-kontrolu-v1.jpg',
      'Su Tesisatı Kontrolü': 'periyodik-bakim/su-tesisati-kontrolu-v1.jpg',
      'Beyaz Eşya Bakımı': 'periyodik-bakim/beyaz-esya-bakimi-v1.jpg',
      'Havalandırma Bakımı': 'periyodik-bakim/havalandirma-bakimi-v1.jpg',
      'Site / Apartman Teknik Bakımı':
          'periyodik-bakim/site-apartman-teknik-bakimi-v1.jpg',
      'İş Yeri Periyodik Bakımı':
          'periyodik-bakim/is-yeri-periyodik-bakimi-v1.jpg',
    },
    'Çilingir': {
      'Kapıda Kaldım (Acil)': 'kapi-pencere/kapi-tamiri-v1.jpg',
      'Kilit Değişimi': 'kapi-pencere/kapi-kilidi-gobek-v1.jpg',
      'Kilit Tamiri': 'kapi-pencere/kapi-kilidi-gobek-v1.jpg',
      'Çelik Kapı Kilidi': 'kapi-pencere/kapi-kilidi-gobek-v1.jpg',
      'Kasa Açma': 'kapi-pencere/kapi-pencere-montaj-v1.jpg',
      'Anahtar Kopyalama': 'kapi-pencere/kapi-kilidi-gobek-v1.jpg',
    },
    'Su Arıtma': {
      'Yeni Cihaz Montajı': 'su-tesisati/su-aritma-filtre-montaji-v1.jpg',
      'Filtre Değişimi': 'su-tesisati/su-aritma-filtre-montaji-v1.jpg',
      'Arıza / Bakım': 'su-tesisati/su-aritma-filtre-montaji-v1.jpg',
      'Bakım Anlaşması': 'su-tesisati/su-aritma-filtre-montaji-v1.jpg',
    },
    'Demir Doğrama': {
      'Korkuluk': 'demir-dograma/demir-dograma-v1.jpg',
      'Demir Kapı': 'demir-dograma/demir-dograma-v1.jpg',
      'Güvenlik Kapısı / Kasa Kapısı': 'demir-dograma/demir-dograma-v1.jpg',
      'Pencere Demiri / Parmaklık': 'demir-dograma/demir-dograma-v1.jpg',
      'Ferforje İşi': 'demir-dograma/demir-dograma-v1.jpg',
      'Tamir': 'demir-dograma/demir-dograma-v1.jpg',
    },
  };

  /// Returns the asset path (e.g. 'assets/images/subcategories/...') for a
  /// given category name + subtitle/serviceType label, or null if no photo
  /// has been produced for it yet.
  static String? resolve(String categoryName, String subtitle) {
    final byName = _byCategory[categoryName.trim()];
    final rel = byName?[subtitle.trim()];
    if (rel == null) return null;
    return 'assets/images/subcategories/$rel';
  }
}
