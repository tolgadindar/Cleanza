/**
 * Full category -> subcategory breakdown, transcribed from
 * lib/core/services/master_category_catalog.dart (tek gerçek kaynak —
 * display labels only, no routing/eligibility logic duplicated here).
 * Shown on /hizmetler so every real subcategory is represented on the
 * public site, not just the 15 photographed top-level groupings.
 */
export type MasterCategory = {
  id: string;
  name: string;
  description: string;
  subcategories: string[];
};

export const MASTER_CATEGORIES: MasterCategory[] = [
  {
    id: "proje_kesif_tasarim",
    name: "Proje, Keşif ve Tasarım",
    description: "Ön keşif, ölçü, metraj, iş programı ve tasarım.",
    subcategories: ["Uzaktan ön keşif", "Yerinde keşif", "Ölçü alma", "Metraj", "Keşif özeti", "Malzeme listesi", "Yaklaşık bütçe", "İş programı", "Teknik çizim", "3D tasarım", "Uygulama kontrolü"],
  },
  {
    id: "alan_koruma",
    name: "Alan Koruma ve Şantiye Hazırlığı",
    description: "Zemin, mobilya, asansör koruma ve toz bariyeri.",
    subcategories: ["Zemin koruma", "Mobilya örtme", "Kapı koruma", "Asansör koruma", "Toz bariyeri", "Çalışma alanını boşaltma", "Geçici elektrik hazırlığı", "Geçici su hazırlığı"],
  },
  {
    id: "kirim_sokum",
    name: "Kırım ve Söküm",
    description: "Fayans, şap, duvar, dolap ve tesisat öncesi kırım.",
    subcategories: ["Fayans/seramik sökümü", "Şap kırımı", "Duvar kırımı", "Sıva sökümü", "Mutfak dolabı sökümü", "Tezgâh sökümü", "Vitrifiye sökümü", "Parke sökümü", "Kapı/pencere sökümü", "Alçıpan sökümü", "Tesisat öncesi kanal açımı"],
  },
  {
    id: "moloz_hafriyat",
    name: "Moloz, Hafriyat ve Atık Tahliyesi",
    description: "Moloz toplama, taşıma ve bertaraf — temizlik değildir, ayrı iş paketidir.",
    subcategories: ["Çuvallama", "Toplama", "Bina içi taşıma", "Kat taşıması", "Merdiven taşıması", "Asansörle taşıma", "Yükleme", "Araçla taşıma", "Konteyner", "İnşaat atığı tahliyesi", "Hafriyat tahliyesi", "Ambalaj atığı tahliyesi", "Ara aşama moloz tahliyesi", "Final atık tahliyesi"],
  },
  {
    id: "kaba_yapi",
    name: "Kaba Yapı ve Duvar İşleri",
    description: "Tuğla, gazbeton, şap, kaba sıva ve boşluk işleri.",
    subcategories: ["Tuğla duvar", "Gazbeton duvar", "Duvar kapatma", "Kapı boşluğu açma", "Kapı boşluğu kapama", "Beton tamiri", "Şap", "Zemin eğimi", "Kaba sıva", "Çatlak tamiri", "Baca", "Niş"],
  },
  {
    id: "su_tesisati",
    name: "Su Tesisatı ve Gider",
    description: "Musluk, vitrifiye, kaçak, hat yenileme ve taşıma.",
    subcategories: ["Musluk", "Batarya", "Lavabo", "Klozet", "Rezervuar", "Duş", "Kaçak tespiti", "Boru tamiri", "Temiz su hattı", "Pis su hattı", "Gider açma", "Süzgeç", "Mutfak tesisat taşıma", "Banyo tesisat taşıma", "Komple tesisat yenileme"],
  },
  {
    id: "elektrik",
    name: "Elektrik Tesisatı",
    description: "Priz, hat, pano ve komple ev tesisatı.",
    subcategories: ["Priz", "Anahtar", "Avize", "Sigorta", "Elektrik arızası", "Yeni hat", "Kablo yenileme", "Pano", "Kaçak akım rölesi", "Topraklama", "Mutfak cihaz hattı", "Banyo elektrik hattı", "Komple ev tesisatı", "Aydınlatma altyapısı"],
  },
  {
    id: "dogalgaz_isitma",
    name: "Doğalgaz ve Isıtma",
    description: "Doğalgaz, kombi, radyatör ve yerden ısıtma.",
    subcategories: ["Doğalgaz hattı", "Kombi bağlantısı", "Radyatör", "Kalorifer hattı", "Yerden ısıtma", "Termostat", "Hat taşıma", "Sistem yenileme"],
  },
  {
    id: "klima_havalandirma",
    name: "Klima ve Havalandırma",
    description: "Klima montajı, kanal ve aspiratör sistemleri.",
    subcategories: ["Klima montajı", "Klima sökümü", "Çoklu klima sistemi", "Kanal tipi klima", "Havalandırma hattı", "Aspiratör kanalı", "Davlumbaz kanalı", "Fan sistemi"],
  },
  {
    id: "su_yalitimi",
    name: "Su Yalıtımı",
    description: "Banyo, teras, çatı ve bodrum yalıtımı.",
    subcategories: ["Banyo yalıtımı", "Duş alanı yalıtımı", "Teras yalıtımı", "Çatı yalıtımı", "Bodrum izolasyonu", "Temel izolasyonu", "Su sızıntısı çözümü"],
  },
  {
    id: "isi_ses_yalitimi",
    name: "Isı ve Ses Yalıtımı",
    description: "İç duvar, tavan, çatı ve mantolama.",
    subcategories: ["İç duvar ses yalıtımı", "Tavan yalıtımı", "Çatı ısı yalıtımı", "Dış cephe mantolama", "Boru izolasyonu"],
  },
  {
    id: "alci_siva_tavan",
    name: "Alçı, Sıva, Alçıpan ve Tavan",
    description: "Alçı sıva, alçıpan bölme ve asma tavan.",
    subcategories: ["Alçı sıva", "Saten alçı", "Kara sıva", "Duvar düzeltme", "Alçıpan bölme", "Asma tavan", "Kartonpiyer", "Işık bandı", "Niş"],
  },
  {
    id: "fayans_seramik",
    name: "Fayans, Seramik ve Taş",
    description: "Zemin/duvar seramik, granit, mermer ve derz.",
    subcategories: ["Zemin seramiği", "Duvar seramiği", "Banyo seramiği", "Mutfak arası seramik", "Granit", "Mermer", "Doğal taş", "Derz yenileme", "Kırık seramik değişimi"],
  },
  {
    id: "zemin_kaplama",
    name: "Zemin Kaplama",
    description: "Parke, vinil, PVC, epoksi ve süpürgelik.",
    subcategories: ["Laminat parke", "Masif parke", "Vinil", "PVC", "Epoksi", "Halı", "Süpürgelik", "Zemin tesviye", "Parke tamiri"],
  },
  {
    id: "boya_badana",
    name: "Boya, Badana ve Duvar Kaplama",
    description: "İç/dış cephe boya, dekoratif boya ve duvar kâğıdı.",
    subcategories: ["İç cephe boya", "Dış cephe boya", "Tavan boya", "Dekoratif boya", "Ahşap boya", "Metal boya", "Duvar kâğıdı", "Rutubet sonrası yüzey onarımı"],
  },
  {
    id: "mutfak_sistemleri",
    name: "Mutfak Sistemleri",
    description: "Mutfak yenileme, dolap, tezgâh ve cihaz yuvaları.",
    subcategories: ["Komple mutfak yenileme", "Alt dolap", "Üst dolap", "Kapak değişimi", "Tezgâh", "Evye", "Batarya", "Mutfak arası kaplama", "Cihaz yuvaları", "Ada mutfak"],
  },
  {
    id: "banyo_wc",
    name: "Banyo ve WC Sistemleri",
    description: "Banyo yenileme, duş, vitrifiye ve armatür.",
    subcategories: ["Komple banyo yenileme", "Duş alanı", "Duşakabin", "Lavabo dolabı", "Klozet", "Gömme rezervuar", "Küvet", "Armatür", "Aksesuar"],
  },
  {
    id: "mobilya_marangoz",
    name: "Mobilya ve Marangozluk",
    description: "Gardırop, özel mobilya ve tamirat.",
    subcategories: ["Gardırop", "Gömme dolap", "TV ünitesi", "Raf", "Masa", "Özel mobilya", "Mobilya tamiri", "Kapak değişimi", "Menteşe değişimi"],
  },
  {
    id: "kapi_pencere",
    name: "Kapı, Pencere, Cam ve Metal",
    description: "İç kapı, PVC, cam balkon ve kilit.",
    subcategories: ["İç kapı", "Çelik kapı", "PVC pencere", "Alüminyum doğrama", "Cam balkon", "Korkuluk", "Duşakabin camı", "Sineklik", "Kilit", "Menteşe"],
  },
  {
    id: "cati_teras_cephe",
    name: "Çatı, Teras ve Dış Cephe",
    description: "Çatı, teras kaplama ve dış cephe işleri.",
    subcategories: ["Çatı onarımı", "Çatı yenileme", "Kiremit", "Membran", "Dere/oluk", "Baca", "Teras kaplama", "Dış cephe boya", "Cephe kaplama"],
  },
  {
    id: "guvenlik_akilli",
    name: "Güvenlik, Zayıf Akım ve Akıllı Ev",
    description: "Kamera, alarm, data ve akıllı aydınlatma.",
    subcategories: ["Kamera", "Alarm", "Diafon", "İnternet/data hattı", "TV hattı", "Sensör", "Akıllı priz", "Akıllı aydınlatma", "Erişim kontrolü"],
  },
  {
    id: "montaj_kurulum",
    name: "Montaj ve Kurulum",
    description: "Mobilya, TV, raf, aydınlatma ve vitrifiye montajı.",
    subcategories: ["Mobilya montajı", "TV montajı", "Raf", "Perde kornişi", "Ayna", "Aksesuar", "Aydınlatma", "Beyaz eşya bağlantısı", "Vitrifiye montajı"],
  },
  {
    id: "temizlik_master",
    name: "Temizlik",
    description: "Ev/ofis temizliği ve inşaat sonrası detaylı temizlik — moloz değildir.",
    subcategories: ["Standart ev temizliği", "Detaylı temizlik", "Boş ev temizliği", "Taşınma temizliği", "Ofis temizliği", "İnşaat sonrası temizlik", "Cam temizliği"],
  },
  {
    id: "nakliye_lojistik",
    name: "Nakliye ve Lojistik",
    description: "Evden eve ve parça eşya taşıma — moloz nakliyesinden ayrıdır.",
    subcategories: ["Evden eve nakliye", "Parça eşya", "Ofis taşıma", "Malzeme taşıma", "Mobilya taşıma", "Kat taşıması", "Vinçli taşıma"],
  },
  {
    id: "bahce_dis_master",
    name: "Bahçe ve Dış Alan",
    description: "Peyzaj, çim, sulama ve dış alan işleri.",
    subcategories: ["Peyzaj", "Çim", "Sulama", "Bahçe duvarı", "Taş döşeme", "Çit", "Pergola", "Dış alan aydınlatması", "Bahçe temizliği"],
  },
  {
    id: "kucuk_tadilat_master",
    name: "Küçük Tadilat ve Tamirat",
    description: "Silikon, derz, kapı ayarı ve küçük yüzey onarımı.",
    subcategories: ["Silikon", "Derz", "Küçük sıva", "Çatlak", "Kapı ayarı", "Dolap ayarı", "Delme", "Raf", "Askılık", "Küçük yüzey onarımı"],
  },
  {
    id: "pest_control_master",
    name: "İlaçlama / Haşere",
    description: "Yetkili ilaçlama işletmeleri ile haşere mücadelesi ve periyodik planlar.",
    subcategories: ["Hamamböceği ve karınca", "Tahta kurusu", "Pire ve kene", "Sivrisinek ve sinek", "Kemirgen mücadelesi", "Güve ve depo zararlıları", "Genel haşere keşfi", "Bina ortak alan ilaçlama", "Periyodik ilaçlama planı"],
  },
  {
    id: "periodic_maintenance_master",
    name: "Periyodik Bakım",
    description: "Mevcut Cleanza kategorilerinden iş paketleri üreten bakım planları.",
    subcategories: ["Ev bakımı", "Mevsimsel bakım", "Apartman / site bakımı", "Ofis / şube bakımı", "Otel / işletme bakımı", "Depo / tesis bakımı", "Teknik sistem bakımı", "Önleyici bakım", "Yetkili periyodik kontrol"],
  },
];
