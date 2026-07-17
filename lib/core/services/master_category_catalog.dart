import '../marketplace/category_marketplace_rules.dart';
import '../marketplace/request_type.dart';

/// Ana kategori (28) + alt kategori — master katalog katmanı.
class MasterSubcategory {
  const MasterSubcategory({
    required this.id,
    required this.displayNameTr,
    this.supportedRequestTypes = const [
      RequestType.directService,
      RequestType.remotePreDiscovery,
    ],
  });

  final String id;
  final String displayNameTr;
  final List<RequestType> supportedRequestTypes;
}

class MasterCategory {
  const MasterCategory({
    required this.id,
    required this.displayNameTr,
    required this.descriptionTr,
    required this.subcategories,
    required this.supportedRequestTypes,
    required this.defaultRequestType,
    this.directServiceEligible = true,
    this.remotePreDiscoveryEligible = true,
    this.onsiteDiscoveryEligible = false,
    this.projectWorkPackageEligible = true,
    this.alwaysRequiresDiscovery = false,
    this.canRequireDiscovery = true,
    this.alwaysProject = false,
    this.measurementRequired = false,
    this.quantityUnits = const [],
    this.teamEligible = false,
    this.riskIndicators = const [],
    this.sequenceIndicators = const [],
    this.active = true,
    this.version = 1,
    this.linkedServiceIds = const [],
  });

  final String id;
  final String displayNameTr;
  final String descriptionTr;
  final List<MasterSubcategory> subcategories;
  final List<RequestType> supportedRequestTypes;
  final RequestType defaultRequestType;
  final bool directServiceEligible;
  final bool remotePreDiscoveryEligible;
  final bool onsiteDiscoveryEligible;
  final bool projectWorkPackageEligible;
  final bool alwaysRequiresDiscovery;
  final bool canRequireDiscovery;
  final bool alwaysProject;
  final bool measurementRequired;
  final List<String> quantityUnits;
  final bool teamEligible;
  final List<String> riskIndicators;
  final List<String> sequenceIndicators;
  final bool active;
  final int version;
  final List<String> linkedServiceIds;

  Map<String, dynamic> toMatrixRow() => {
    'id': id,
    'name': displayNameTr,
    'defaultRequestType': defaultRequestType.key,
    'supported': supportedRequestTypes.map((e) => e.key).toList(),
    'alwaysRequiresDiscovery': alwaysRequiresDiscovery,
    'alwaysProject': alwaysProject,
    'subcategoryCount': subcategories.length,
    'quantityUnits': quantityUnits,
  };
}

/// 26 ana kategori — CLEANZA_SERVICE_AND_PROJECT_ARCHITECTURE.md
class MasterCategoryCatalog {
  MasterCategoryCatalog._();

  static const version = 'master_catalog_v1';

  static List<MasterCategory> get all => _categories;

  static MasterCategory? byId(String? id) {
    final key = CategoryMarketplaceRules.normalizeTr(id);
    if (key.isEmpty) return null;
    for (final c in _categories) {
      if (c.id == key || CategoryMarketplaceRules.normalizeTr(c.id) == key) {
        return c;
      }
    }
    return null;
  }

  static MasterCategory? resolve({
    String? categoryId,
    String? categoryName,
    String? serviceId,
  }) {
    final byCat = byId(categoryId);
    if (byCat != null) return byCat;
    final name = CategoryMarketplaceRules.normalizeTr(categoryName);
    final sid = CategoryMarketplaceRules.normalizeTr(serviceId);
    for (final c in _categories) {
      if (CategoryMarketplaceRules.normalizeTr(c.displayNameTr) == name) {
        return c;
      }
      if (c.linkedServiceIds.any(
        (s) => CategoryMarketplaceRules.normalizeTr(s) == sid,
      )) {
        return c;
      }
    }
    return null;
  }

  static const _proj = [
    RequestType.remotePreDiscovery,
    RequestType.onsiteDiscovery,
    RequestType.project,
  ];
  static const _directRemote = [
    RequestType.directService,
    RequestType.remotePreDiscovery,
  ];
  static const _allFlows = [
    RequestType.directService,
    RequestType.remotePreDiscovery,
    RequestType.onsiteDiscovery,
    RequestType.project,
  ];
  static const _onsiteProject = [
    RequestType.onsiteDiscovery,
    RequestType.project,
  ];

  static MasterSubcategory _s(
    String id,
    String name, [
    List<RequestType>? types,
  ]) => MasterSubcategory(
    id: id,
    displayNameTr: name,
    supportedRequestTypes: types ?? _directRemote,
  );

  static final List<MasterCategory> _categories = [
    MasterCategory(
      id: 'proje_kesif_tasarim',
      displayNameTr: 'Proje, Keşif ve Tasarım',
      descriptionTr: 'Ön keşif, ölçü, metraj, iş programı ve tasarım.',
      defaultRequestType: RequestType.onsiteDiscovery,
      supportedRequestTypes: _proj,
      directServiceEligible: false,
      onsiteDiscoveryEligible: true,
      alwaysRequiresDiscovery: false,
      measurementRequired: true,
      teamEligible: true,
      linkedServiceIds: const ['tadilat', 'sikayet_kontrol'],
      subcategories: [
        _s('uzaktan_on_kesif', 'Uzaktan ön keşif', [
          RequestType.remotePreDiscovery,
        ]),
        _s('yerinde_kesif', 'Yerinde keşif', [RequestType.onsiteDiscovery]),
        _s('olcu_alma', 'Ölçü alma'),
        _s('metraj', 'Metraj'),
        _s('kesif_ozeti', 'Keşif özeti'),
        _s('malzeme_listesi', 'Malzeme listesi'),
        _s('yaklasik_butce', 'Yaklaşık bütçe'),
        _s('is_programi', 'İş programı'),
        _s('teknik_cizim', 'Teknik çizim'),
        _s('ucd_tasarim', '3D tasarım'),
        _s('uygulama_kontrolu', 'Uygulama kontrolü'),
      ],
    ),
    MasterCategory(
      id: 'alan_koruma',
      displayNameTr: 'Alan Koruma ve Şantiye Hazırlığı',
      descriptionTr: 'Zemin, mobilya, asansör koruma ve toz bariyeri.',
      defaultRequestType: RequestType.remotePreDiscovery,
      supportedRequestTypes: [
        RequestType.remotePreDiscovery,
        RequestType.project,
      ],
      directServiceEligible: false,
      onsiteDiscoveryEligible: false,
      linkedServiceIds: const ['tadilat'],
      subcategories: [
        _s('zemin_koruma', 'Zemin koruma'),
        _s('mobilya_ortme', 'Mobilya örtme'),
        _s('kapi_koruma', 'Kapı koruma'),
        _s('asansor_koruma', 'Asansör koruma'),
        _s('toz_bariyeri', 'Toz bariyeri'),
        _s('alan_bosaltma', 'Çalışma alanını boşaltma'),
        _s('gecici_elektrik', 'Geçici elektrik hazırlığı'),
        _s('gecici_su', 'Geçici su hazırlığı'),
      ],
    ),
    MasterCategory(
      id: 'kirim_sokum',
      displayNameTr: 'Kırım ve Söküm',
      descriptionTr: 'Fayans, şap, duvar, dolap ve tesisat öncesi kırım.',
      defaultRequestType: RequestType.onsiteDiscovery,
      supportedRequestTypes: _onsiteProject,
      directServiceEligible: false,
      onsiteDiscoveryEligible: true,
      alwaysRequiresDiscovery: true,
      sequenceIndicators: const ['demolition_first'],
      linkedServiceIds: const ['kirim_sokum'],
      subcategories: [
        _s('fayans_sokumu', 'Fayans/seramik sökümü', _onsiteProject),
        _s('sap_kirimi', 'Şap kırımı', _onsiteProject),
        _s('duvar_kirimi', 'Duvar kırımı', _onsiteProject),
        _s('siva_sokumu', 'Sıva sökümü', _onsiteProject),
        _s('mutfak_dolabi_sokumu', 'Mutfak dolabı sökümü', _onsiteProject),
        _s('tezgah_sokumu', 'Tezgâh sökümü', _onsiteProject),
        _s('vitrifiye_sokumu', 'Vitrifiye sökümü', _onsiteProject),
        _s('parke_sokumu', 'Parke sökümü', _onsiteProject),
        _s('kapi_pencere_sokumu', 'Kapı/pencere sökümü', _onsiteProject),
        _s('alcipan_sokumu', 'Alçıpan sökümü', _onsiteProject),
        _s('kanal_acimi', 'Tesisat öncesi kanal açımı', _onsiteProject),
      ],
    ),
    MasterCategory(
      id: 'moloz_hafriyat',
      displayNameTr: 'Moloz, Hafriyat ve Atık Tahliyesi',
      descriptionTr:
          'Moloz toplama, taşıma ve bertaraf. Temizlik değildir; ayrı iş paketi.',
      defaultRequestType: RequestType.directService,
      supportedRequestTypes: _allFlows,
      onsiteDiscoveryEligible: true,
      quantityUnits: const ['çuval', 'm³', 'kg'],
      linkedServiceIds: const ['moloz_nakliye'],
      riskIndicators: const [
        'elevator_blocked',
        'uncertain_access',
        'hazardous',
      ],
      subcategories: [
        _s('cuvallama', 'Çuvallama'),
        _s('toplama', 'Toplama'),
        _s('bina_ici_tasima', 'Bina içi taşıma'),
        _s('kat_tasimasi', 'Kat taşıması'),
        _s('merdiven_tasimasi', 'Merdiven taşıması'),
        _s('asansorle_tasima', 'Asansörle taşıma'),
        _s('yukleme', 'Yükleme'),
        _s('aracla_tasima', 'Araçla taşıma'),
        _s('konteyner', 'Konteyner'),
        _s('insaat_atigi', 'İnşaat atığı tahliyesi'),
        _s('hafriyat', 'Hafriyat tahliyesi'),
        _s('ambalaj_atigi', 'Ambalaj atığı tahliyesi'),
        _s('ara_asama_moloz', 'Ara aşama moloz tahliyesi', _onsiteProject),
        _s('final_atik', 'Final atık tahliyesi', _onsiteProject),
      ],
    ),
    MasterCategory(
      id: 'kaba_yapi',
      displayNameTr: 'Kaba Yapı ve Duvar İşleri',
      descriptionTr: 'Tuğla, gazbeton, şap, kaba sıva ve boşluk işleri.',
      defaultRequestType: RequestType.onsiteDiscovery,
      supportedRequestTypes: [
        RequestType.remotePreDiscovery,
        RequestType.onsiteDiscovery,
        RequestType.project,
      ],
      directServiceEligible: false,
      onsiteDiscoveryEligible: true,
      linkedServiceIds: const ['sap_zemin', 'alci_siva'],
      subcategories: [
        _s('tugla_duvar', 'Tuğla duvar', _onsiteProject),
        _s('gazbeton', 'Gazbeton duvar', _onsiteProject),
        _s('duvar_kapatma', 'Duvar kapatma', _onsiteProject),
        _s('kapi_boslugu_acma', 'Kapı boşluğu açma', _onsiteProject),
        _s('kapi_boslugu_kapama', 'Kapı boşluğu kapama', _onsiteProject),
        _s('beton_tamiri', 'Beton tamiri', _onsiteProject),
        _s('sap', 'Şap', _onsiteProject),
        _s('zemin_egimi', 'Zemin eğimi', _onsiteProject),
        _s('kaba_siva', 'Kaba sıva', _onsiteProject),
        _s('catlak_tamiri', 'Çatlak tamiri'),
        _s('baca', 'Baca', _onsiteProject),
        _s('nis', 'Niş', _onsiteProject),
      ],
    ),
    MasterCategory(
      id: 'su_tesisati',
      displayNameTr: 'Su Tesisatı ve Gider',
      descriptionTr: 'Musluk, vitrifiye, kaçak, hat yenileme ve taşıma.',
      defaultRequestType: RequestType.directService,
      supportedRequestTypes: _allFlows,
      onsiteDiscoveryEligible: true,
      linkedServiceIds: const ['su_tesisati'],
      subcategories: [
        _s('musluk', 'Musluk'),
        _s('batarya', 'Batarya'),
        _s('lavabo', 'Lavabo'),
        _s('klozet', 'Klozet'),
        _s('rezervuar', 'Rezervuar'),
        _s('dus', 'Duş'),
        _s('kacak_tespiti', 'Kaçak tespiti', [RequestType.onsiteDiscovery]),
        _s('boru_tamiri', 'Boru tamiri'),
        _s('temiz_su_hatti', 'Temiz su hattı', _onsiteProject),
        _s('pis_su_hatti', 'Pis su hattı', _onsiteProject),
        _s('gider_acma', 'Gider açma'),
        _s('suzgec', 'Süzgeç'),
        _s('mutfak_tesisat_tasima', 'Mutfak tesisat taşıma', _onsiteProject),
        _s('banyo_tesisat_tasima', 'Banyo tesisat taşıma', _onsiteProject),
        _s('komple_tesisat', 'Komple tesisat yenileme', _onsiteProject),
      ],
    ),
    MasterCategory(
      id: 'elektrik',
      displayNameTr: 'Elektrik Tesisatı',
      descriptionTr: 'Priz, hat, pano ve komple ev tesisatı.',
      defaultRequestType: RequestType.directService,
      supportedRequestTypes: _allFlows,
      onsiteDiscoveryEligible: true,
      linkedServiceIds: const ['elektrik'],
      subcategories: [
        _s('priz', 'Priz'),
        _s('anahtar', 'Anahtar'),
        _s('avize', 'Avize'),
        _s('sigorta', 'Sigorta'),
        _s('elektrik_arizasi', 'Elektrik arızası'),
        _s('yeni_hat', 'Yeni hat', _onsiteProject),
        _s('kablo_yenileme', 'Kablo yenileme', _onsiteProject),
        _s('pano', 'Pano', _onsiteProject),
        _s('kacak_akim', 'Kaçak akım rölesi'),
        _s('topraklama', 'Topraklama', _onsiteProject),
        _s('mutfak_cihaz_hatti', 'Mutfak cihaz hattı', _onsiteProject),
        _s('banyo_elektrik', 'Banyo elektrik hattı', _onsiteProject),
        _s('komple_ev_tesisati', 'Komple ev tesisatı', _onsiteProject),
        _s('aydinlatma_altyapisi', 'Aydınlatma altyapısı', _onsiteProject),
      ],
    ),
    MasterCategory(
      id: 'dogalgaz_isitma',
      displayNameTr: 'Doğalgaz ve Isıtma',
      descriptionTr: 'Doğalgaz, kombi, radyatör ve yerden ısıtma.',
      defaultRequestType: RequestType.onsiteDiscovery,
      supportedRequestTypes: _onsiteProject,
      directServiceEligible: false,
      onsiteDiscoveryEligible: true,
      alwaysRequiresDiscovery: true,
      linkedServiceIds: const ['klima'],
      subcategories: [
        _s('dogalgaz_hatti', 'Doğalgaz hattı', _onsiteProject),
        _s('kombi', 'Kombi bağlantısı', _onsiteProject),
        _s('radyator', 'Radyatör', _onsiteProject),
        _s('kalorifer', 'Kalorifer hattı', _onsiteProject),
        _s('yerden_isitma', 'Yerden ısıtma', _onsiteProject),
        _s('termostat', 'Termostat'),
        _s('hat_tasima', 'Hat taşıma', _onsiteProject),
        _s('sistem_yenileme', 'Sistem yenileme', _onsiteProject),
      ],
    ),
    MasterCategory(
      id: 'klima_havalandirma',
      displayNameTr: 'Klima ve Havalandırma',
      descriptionTr: 'Klima montajı, kanal ve aspiratör sistemleri.',
      defaultRequestType: RequestType.directService,
      supportedRequestTypes: _allFlows,
      onsiteDiscoveryEligible: true,
      linkedServiceIds: const ['klima'],
      subcategories: [
        _s('klima_montaj', 'Klima montajı'),
        _s('klima_sokum', 'Klima sökümü'),
        _s('coklu_klima', 'Çoklu klima sistemi', _onsiteProject),
        _s('kanal_klima', 'Kanal tipi klima', _onsiteProject),
        _s('havalandirma', 'Havalandırma hattı', _onsiteProject),
        _s('aspirator', 'Aspiratör kanalı'),
        _s('davlumbaaz', 'Davlumbaz kanalı'),
        _s('fan', 'Fan sistemi'),
      ],
    ),
    MasterCategory(
      id: 'su_yalitimi',
      displayNameTr: 'Su Yalıtımı',
      descriptionTr: 'Banyo, teras, çatı ve bodrum yalıtımı.',
      defaultRequestType: RequestType.onsiteDiscovery,
      supportedRequestTypes: _onsiteProject,
      directServiceEligible: false,
      onsiteDiscoveryEligible: true,
      alwaysRequiresDiscovery: true,
      linkedServiceIds: const ['su_yalitimi', 'cati_teras_izolasyon'],
      subcategories: [
        _s('banyo_yalitim', 'Banyo yalıtımı', _onsiteProject),
        _s('dus_yalitim', 'Duş alanı yalıtımı', _onsiteProject),
        _s('teras_yalitim', 'Teras yalıtımı', _onsiteProject),
        _s('cati_yalitim', 'Çatı yalıtımı', _onsiteProject),
        _s('bodrum_izolasyon', 'Bodrum izolasyonu', _onsiteProject),
        _s('temel_izolasyon', 'Temel izolasyonu', _onsiteProject),
        _s('su_sizintisi', 'Su sızıntısı çözümü', _onsiteProject),
      ],
    ),
    MasterCategory(
      id: 'isi_ses_yalitimi',
      displayNameTr: 'Isı ve Ses Yalıtımı',
      descriptionTr: 'İç duvar, tavan, çatı ve mantolama.',
      defaultRequestType: RequestType.onsiteDiscovery,
      supportedRequestTypes: _onsiteProject,
      directServiceEligible: false,
      onsiteDiscoveryEligible: true,
      subcategories: [
        _s('ses_yalitim', 'İç duvar ses yalıtımı', _onsiteProject),
        _s('tavan_yalitim', 'Tavan yalıtımı', _onsiteProject),
        _s('cati_isi', 'Çatı ısı yalıtımı', _onsiteProject),
        _s('mantolama', 'Dış cephe mantolama', _onsiteProject),
        _s('boru_izolasyon', 'Boru izolasyonu'),
      ],
    ),
    MasterCategory(
      id: 'alci_siva_tavan',
      displayNameTr: 'Alçı, Sıva, Alçıpan ve Tavan',
      descriptionTr: 'Alçı sıva, alçıpan bölme ve asma tavan.',
      defaultRequestType: RequestType.remotePreDiscovery,
      supportedRequestTypes: [
        RequestType.remotePreDiscovery,
        RequestType.onsiteDiscovery,
        RequestType.project,
      ],
      linkedServiceIds: const ['alci_siva'],
      subcategories: [
        _s('alci_siva', 'Alçı sıva'),
        _s('saten_alci', 'Saten alçı'),
        _s('kara_siva', 'Kara sıva'),
        _s('duvar_duzeltme', 'Duvar düzeltme'),
        _s('alcipan_bolme', 'Alçıpan bölme', _onsiteProject),
        _s('asma_tavan', 'Asma tavan', _onsiteProject),
        _s('kartonpiyer', 'Kartonpiyer'),
        _s('isik_bandi', 'Işık bandı'),
        _s('nis_alci', 'Niş'),
      ],
    ),
    MasterCategory(
      id: 'fayans_seramik',
      displayNameTr: 'Fayans, Seramik ve Taş',
      descriptionTr: 'Zemin/duvar seramik, granit, mermer ve derz.',
      defaultRequestType: RequestType.directService,
      supportedRequestTypes: _allFlows,
      onsiteDiscoveryEligible: true,
      linkedServiceIds: const ['fayans_seramik'],
      quantityUnits: const ['m²', 'adet'],
      subcategories: [
        _s('zemin_seramik', 'Zemin seramiği'),
        _s('duvar_seramik', 'Duvar seramiği'),
        _s('banyo_seramik', 'Banyo seramiği', _onsiteProject),
        _s('mutfak_arasi', 'Mutfak arası seramik'),
        _s('granit', 'Granit', _onsiteProject),
        _s('mermer', 'Mermer', _onsiteProject),
        _s('dogal_tas', 'Doğal taş', _onsiteProject),
        _s('derz', 'Derz yenileme'),
        _s('kirik_seramik', 'Kırık seramik değişimi'),
      ],
    ),
    MasterCategory(
      id: 'zemin_kaplama',
      displayNameTr: 'Zemin Kaplama',
      descriptionTr: 'Parke, vinil, PVC, epoksi ve süpürgelik.',
      defaultRequestType: RequestType.directService,
      supportedRequestTypes: _allFlows,
      onsiteDiscoveryEligible: true,
      linkedServiceIds: const ['sap_zemin'],
      quantityUnits: const ['m²'],
      subcategories: [
        _s('laminat', 'Laminat parke'),
        _s('masif', 'Masif parke', _onsiteProject),
        _s('vinil', 'Vinil'),
        _s('pvc', 'PVC'),
        _s('epoksi', 'Epoksi', _onsiteProject),
        _s('hali', 'Halı'),
        _s('supurgelik', 'Süpürgelik'),
        _s('zemin_tesviye', 'Zemin tesviye', _onsiteProject),
        _s('parke_tamiri', 'Parke tamiri'),
      ],
    ),
    MasterCategory(
      id: 'boya_badana',
      displayNameTr: 'Boya, Badana ve Duvar Kaplama',
      descriptionTr: 'İç/dış cephe boya, dekoratif boya ve duvar kâğıdı.',
      defaultRequestType: RequestType.directService,
      supportedRequestTypes: _allFlows,
      onsiteDiscoveryEligible: true,
      linkedServiceIds: const ['boya_badana'],
      quantityUnits: const ['m²'],
      subcategories: [
        _s('ic_boya', 'İç cephe boya'),
        _s('dis_boya', 'Dış cephe boya', _onsiteProject),
        _s('tavan_boya', 'Tavan boya'),
        _s('dekoratif', 'Dekoratif boya'),
        _s('ahsap_boya', 'Ahşap boya'),
        _s('metal_boya', 'Metal boya'),
        _s('duvar_kagidi', 'Duvar kâğıdı'),
        _s('rutubet_onarim', 'Rutubet sonrası yüzey onarımı', _onsiteProject),
      ],
    ),
    MasterCategory(
      id: 'mutfak_sistemleri',
      displayNameTr: 'Mutfak Sistemleri',
      descriptionTr: 'Mutfak yenileme, dolap, tezgâh ve cihaz yuvaları.',
      defaultRequestType: RequestType.onsiteDiscovery,
      supportedRequestTypes: [
        RequestType.directService,
        RequestType.onsiteDiscovery,
        RequestType.project,
      ],
      onsiteDiscoveryEligible: true,
      alwaysProject: false,
      alwaysRequiresDiscovery: false,
      teamEligible: true,
      linkedServiceIds: const ['mutfak_tadilati', 'marangoz_dolap'],
      subcategories: [
        _s('komple_mutfak', 'Komple mutfak yenileme', [RequestType.project]),
        _s('alt_dolap', 'Alt dolap'),
        _s('ust_dolap', 'Üst dolap'),
        _s('kapak', 'Kapak değişimi'),
        _s('tezgah', 'Tezgâh', _onsiteProject),
        _s('evye', 'Evye'),
        _s('mutfak_batarya', 'Batarya'),
        _s('mutfak_arasi_kaplama', 'Mutfak arası kaplama'),
        _s('cihaz_yuvalari', 'Cihaz yuvaları'),
        _s('ada_mutfak', 'Ada mutfak', _onsiteProject),
      ],
    ),
    MasterCategory(
      id: 'banyo_wc',
      displayNameTr: 'Banyo ve WC Sistemleri',
      descriptionTr: 'Banyo yenileme, duş, vitrifiye ve armatür.',
      defaultRequestType: RequestType.onsiteDiscovery,
      supportedRequestTypes: [
        RequestType.directService,
        RequestType.onsiteDiscovery,
        RequestType.project,
      ],
      onsiteDiscoveryEligible: true,
      teamEligible: true,
      linkedServiceIds: const ['banyo_tadilati'],
      subcategories: [
        _s('komple_banyo', 'Komple banyo yenileme', [RequestType.project]),
        _s('dus_alani', 'Duş alanı', _onsiteProject),
        _s('dusakabin', 'Duşakabin'),
        _s('lavabo_dolabi', 'Lavabo dolabı'),
        _s('klozet_montaj', 'Klozet'),
        _s('gomme_rezervuar', 'Gömme rezervuar', _onsiteProject),
        _s('kuvet', 'Küvet'),
        _s('armatur', 'Armatür'),
        _s('aksesuar', 'Aksesuar'),
      ],
    ),
    MasterCategory(
      id: 'mobilya_marangoz',
      displayNameTr: 'Mobilya ve Marangozluk',
      descriptionTr: 'Gardırop, özel mobilya ve tamirat.',
      defaultRequestType: RequestType.directService,
      supportedRequestTypes: _allFlows,
      onsiteDiscoveryEligible: true,
      linkedServiceIds: const ['marangoz_dolap'],
      subcategories: [
        _s('gardırop', 'Gardırop', _onsiteProject),
        _s('gomme_dolap', 'Gömme dolap', _onsiteProject),
        _s('tv_unitesi', 'TV ünitesi'),
        _s('raf', 'Raf'),
        _s('masa', 'Masa'),
        _s('ozel_mobilya', 'Özel mobilya', _onsiteProject),
        _s('mobilya_tamiri', 'Mobilya tamiri'),
        _s('kapak_degisim', 'Kapak değişimi'),
        _s('menteşe', 'Menteşe değişimi'),
      ],
    ),
    MasterCategory(
      id: 'kapi_pencere',
      displayNameTr: 'Kapı, Pencere, Cam ve Metal',
      descriptionTr: 'İç kapı, PVC, cam balkon ve kilit.',
      defaultRequestType: RequestType.directService,
      supportedRequestTypes: [
        RequestType.directService,
        RequestType.onsiteDiscovery,
        RequestType.project,
      ],
      onsiteDiscoveryEligible: true,
      linkedServiceIds: const ['montaj'],
      subcategories: [
        _s('ic_kapi', 'İç kapı'),
        _s('celik_kapi', 'Çelik kapı', _onsiteProject),
        _s('pvc_pencere', 'PVC pencere', _onsiteProject),
        _s('aluminyum', 'Alüminyum doğrama', _onsiteProject),
        _s('cam_balkon', 'Cam balkon', _onsiteProject),
        _s('korkuluk', 'Korkuluk', _onsiteProject),
        _s('dusakabin_cam', 'Duşakabin camı'),
        _s('sineklik', 'Sineklik'),
        _s('kilit', 'Kilit'),
        _s('menteşe_kapi', 'Menteşe'),
      ],
    ),
    MasterCategory(
      id: 'cati_teras_cephe',
      displayNameTr: 'Çatı, Teras ve Dış Cephe',
      descriptionTr: 'Çatı, teras kaplama ve dış cephe işleri.',
      defaultRequestType: RequestType.onsiteDiscovery,
      supportedRequestTypes: _onsiteProject,
      directServiceEligible: false,
      onsiteDiscoveryEligible: true,
      alwaysRequiresDiscovery: true,
      linkedServiceIds: const ['cati_teras_izolasyon'],
      subcategories: [
        _s('cati_onarim', 'Çatı onarımı', _onsiteProject),
        _s('cati_yenileme', 'Çatı yenileme', _onsiteProject),
        _s('kiremit', 'Kiremit', _onsiteProject),
        _s('membran', 'Membran', _onsiteProject),
        _s('dere_oluk', 'Dere/oluk'),
        _s('baca_cati', 'Baca', _onsiteProject),
        _s('teras_kaplama', 'Teras kaplama', _onsiteProject),
        _s('dis_cephe_boya', 'Dış cephe boya', _onsiteProject),
        _s('cephe_kaplama', 'Cephe kaplama', _onsiteProject),
      ],
    ),
    MasterCategory(
      id: 'guvenlik_akilli',
      displayNameTr: 'Güvenlik, Zayıf Akım ve Akıllı Ev',
      descriptionTr: 'Kamera, alarm, data ve akıllı aydınlatma.',
      defaultRequestType: RequestType.directService,
      supportedRequestTypes: _allFlows,
      onsiteDiscoveryEligible: true,
      linkedServiceIds: const ['elektrik', 'montaj'],
      subcategories: [
        _s('kamera', 'Kamera'),
        _s('alarm', 'Alarm'),
        _s('diafon', 'Diafon'),
        _s('data', 'İnternet/data hattı'),
        _s('tv_hatti', 'TV hattı'),
        _s('sensor', 'Sensör'),
        _s('akilli_priz', 'Akıllı priz'),
        _s('akilli_aydinlatma', 'Akıllı aydınlatma'),
        _s('erisim', 'Erişim kontrolü'),
      ],
    ),
    MasterCategory(
      id: 'montaj_kurulum',
      displayNameTr: 'Montaj ve Kurulum',
      descriptionTr: 'Mobilya, TV, raf, aydınlatma ve vitrifiye montajı.',
      defaultRequestType: RequestType.directService,
      supportedRequestTypes: [RequestType.directService, RequestType.project],
      linkedServiceIds: const ['montaj'],
      subcategories: [
        _s('mobilya_montaj', 'Mobilya montajı'),
        _s('tv_montaj', 'TV montajı'),
        _s('raf_montaj', 'Raf'),
        _s('perde_kornis', 'Perde kornişi'),
        _s('ayna', 'Ayna'),
        _s('aksesuar_montaj', 'Aksesuar'),
        _s('aydinlatma_montaj', 'Aydınlatma'),
        _s('beyaz_esya_baglanti', 'Beyaz eşya bağlantısı'),
        _s('vitrifiye_montaj', 'Vitrifiye montajı'),
      ],
    ),
    MasterCategory(
      id: 'temizlik',
      displayNameTr: 'Temizlik',
      descriptionTr:
          'Ev/ofis temizliği ve inşaat sonrası detaylı temizlik. Moloz değildir.',
      defaultRequestType: RequestType.directService,
      supportedRequestTypes: [
        RequestType.directService,
        RequestType.remotePreDiscovery,
        RequestType.project,
      ],
      linkedServiceIds: const ['temizlik'],
      quantityUnits: const ['m²', 'oda'],
      subcategories: [
        _s('standart_ev', 'Standart ev temizliği'),
        _s('detayli', 'Detaylı temizlik'),
        _s('bos_ev', 'Boş ev temizliği'),
        _s('tasinma', 'Taşınma temizliği'),
        _s('ofis', 'Ofis temizliği'),
        _s('insaat_sonrasi', 'İnşaat sonrası temizlik', [
          RequestType.directService,
          RequestType.project,
        ]),
        _s('cam', 'Cam temizliği'),
      ],
    ),
    MasterCategory(
      id: 'nakliye_lojistik',
      displayNameTr: 'Nakliye ve Lojistik',
      descriptionTr:
          'Evden eve ve parça eşya taşıma. Moloz nakliyesinden ayrıdır.',
      defaultRequestType: RequestType.remotePreDiscovery,
      supportedRequestTypes: [
        RequestType.remotePreDiscovery,
        RequestType.onsiteDiscovery,
      ],
      projectWorkPackageEligible: false,
      linkedServiceIds: const ['moloz_nakliye'],
      subcategories: [
        _s('evden_eve', 'Evden eve nakliye', [RequestType.onsiteDiscovery]),
        _s('parca_esya', 'Parça eşya'),
        _s('ofis_tasima', 'Ofis taşıma'),
        _s('malzeme_tasima', 'Malzeme taşıma'),
        _s('mobilya_tasima', 'Mobilya taşıma'),
        _s('kat_tasima_nakliye', 'Kat taşıması'),
        _s('vincli', 'Vinçli taşıma', [RequestType.onsiteDiscovery]),
      ],
    ),
    MasterCategory(
      id: 'bahce_dis',
      displayNameTr: 'Bahçe ve Dış Alan',
      descriptionTr: 'Peyzaj, çim, sulama ve dış alan işleri.',
      defaultRequestType: RequestType.remotePreDiscovery,
      supportedRequestTypes: [
        RequestType.remotePreDiscovery,
        RequestType.onsiteDiscovery,
        RequestType.project,
      ],
      onsiteDiscoveryEligible: true,
      linkedServiceIds: const ['peyzaj'],
      subcategories: [
        _s('peyzaj', 'Peyzaj'),
        _s('cim', 'Çim'),
        _s('sulama', 'Sulama'),
        _s('bahce_duvari', 'Bahçe duvarı', _onsiteProject),
        _s('tas_doseme', 'Taş döşeme'),
        _s('cit', 'Çit'),
        _s('pergola', 'Pergola', _onsiteProject),
        _s('dis_aydinlatma', 'Dış alan aydınlatması'),
        _s('bahce_temizlik', 'Bahçe temizliği'),
      ],
    ),
    MasterCategory(
      id: 'kucuk_tadilat',
      displayNameTr: 'Küçük Tadilat ve Tamirat',
      descriptionTr: 'Silikon, derz, kapı ayarı ve küçük yüzey onarımı.',
      defaultRequestType: RequestType.directService,
      supportedRequestTypes: _directRemote,
      projectWorkPackageEligible: false,
      canRequireDiscovery: false,
      linkedServiceIds: const ['kucuk_tamir'],
      subcategories: [
        _s('silikon', 'Silikon'),
        _s('derz_kucuk', 'Derz'),
        _s('kucuk_siva', 'Küçük sıva'),
        _s('catlak', 'Çatlak'),
        _s('kapi_ayari', 'Kapı ayarı'),
        _s('dolap_ayari', 'Dolap ayarı'),
        _s('delme', 'Delme'),
        _s('raf_kucuk', 'Raf'),
        _s('askilik', 'Askılık'),
        _s('kucuk_yuzey', 'Küçük yüzey onarımı'),
      ],
    ),
    MasterCategory(
      id: 'pest_control',
      displayNameTr: 'İlaçlama / Haşere',
      descriptionTr:
          'Yetkili ilaçlama işletmeleri ile haşere mücadelesi ve periyodik planlar.',
      defaultRequestType: RequestType.directService,
      supportedRequestTypes: [
        RequestType.directService,
        RequestType.remotePreDiscovery,
      ],
      projectWorkPackageEligible: true,
      canRequireDiscovery: true,
      linkedServiceIds: const ['pest_control', 'ilaclama'],
      riskIndicators: const ['biyosidal', 'cocuk', 'evcil_hayvan'],
      subcategories: [
        _s('cockroach_and_ant', 'Hamamböceği ve karınca'),
        _s('bedbug', 'Tahta kurusu'),
        _s('flea_and_tick', 'Pire ve kene'),
        _s('mosquito_and_fly', 'Sivrisinek ve sinek'),
        _s('rodent_control', 'Kemirgen mücadelesi'),
        _s('moth_and_storage_pests', 'Güve ve depo zararlıları'),
        _s('general_pest_inspection', 'Genel haşere keşfi'),
        _s('building_common_area_pest_control', 'Bina ortak alan ilaçlama'),
        _s('recurring_pest_control_plan', 'Periyodik ilaçlama planı'),
      ],
    ),
    MasterCategory(
      id: 'periodic_maintenance',
      displayNameTr: 'Periyodik Bakım',
      descriptionTr:
          'Mevcut Cleanza kategorilerinden iş paketleri üreten bakım planları.',
      defaultRequestType: RequestType.project,
      supportedRequestTypes: [
        RequestType.project,
        RequestType.remotePreDiscovery,
        RequestType.directService,
      ],
      alwaysProject: false,
      projectWorkPackageEligible: true,
      canRequireDiscovery: true,
      teamEligible: true,
      linkedServiceIds: const ['periodic_maintenance'],
      subcategories: [
        _s('home_maintenance', 'Ev bakımı'),
        _s('seasonal_maintenance', 'Mevsimsel bakım'),
        _s('apartment_site_maintenance', 'Apartman / site bakımı'),
        _s('office_branch_maintenance', 'Ofis / şube bakımı'),
        _s('hospitality_business_maintenance', 'Otel / işletme bakımı'),
        _s('warehouse_facility_maintenance', 'Depo / tesis bakımı'),
        _s('technical_system_maintenance', 'Teknik sistem bakımı'),
        _s('preventive_maintenance', 'Önleyici bakım'),
        _s('authorized_periodic_inspection', 'Yetkili periyodik kontrol'),
      ],
    ),
  ];
}
