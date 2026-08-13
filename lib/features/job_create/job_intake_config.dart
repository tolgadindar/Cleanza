import '../../core/catalog/canonical_category_registry.dart';
import '../../core/marketplace/category_id_registry.dart';
import 'models/job_intake_models.dart';
import 'pest_control_intake_schema.dart';

/// Static job intake configuration — always available without Firestore.
class JobIntakeConfig {
  JobIntakeConfig._();

  static const List<String> mainCategoryLabels = [
    'Temizlik',
    'Su Tesisatı',
    'Elektrik',
    'Boya/Badana',
    'Montaj',
    'Tadilat',
    'Beyaz Eşya',
    'Kombi ve Klima',
    'Peyzaj',
    'Kapı/Pencere',
    'İlaçlama / Haşere',
    'Periyodik Bakım',
    'Çilingir',
    'Su Arıtma',
    'Demir Doğrama',
  ];

  static JobIntakeCategoryConfig resolveCategory(String rawName) {
    final trimmed = rawName.trim();
    if (trimmed.isEmpty) return _genericFallback(rawName);

    final canonicalKey = CategoryIdRegistry.canonicalKey(trimmed);
    final fromCanonicalKey = byCanonicalId(canonicalKey);
    if (fromCanonicalKey != null) return fromCanonicalKey;

    final registryId = CanonicalCategoryRegistry.resolveCategoryId(trimmed);
    if (registryId != null) {
      final fromRegistry = byCanonicalId(registryId);
      if (fromRegistry != null) return fromRegistry;
    }

    final normalized = _normalize(trimmed);
    if (normalized.contains('ilaclama') ||
        normalized.contains('hasere') ||
        normalized == 'pestcontrol') {
      final pest = byCanonicalId('pest_control');
      if (pest != null) return pest;
    }

    for (final config in _all) {
      if (_normalize(config.label) == normalized) return config;
      if (config.id == normalized.replaceAll(' ', '_')) return config;
      if (CategoryIdRegistry.canonicalKey(config.id) == canonicalKey) {
        return config;
      }
    }
    return _genericFallback(rawName);
  }

  static JobIntakeCategoryConfig? byCanonicalId(String canonicalId) {
    final key = CategoryIdRegistry.canonicalKey(canonicalId);
    for (final config in _all) {
      if (CategoryIdRegistry.canonicalKey(config.id) == key) return config;
    }
    return null;
  }

  static String _normalize(String value) => value
      .toLowerCase()
      .replaceAll(' ', '')
      .replaceAll('/', '')
      .replaceAll('ı', 'i')
      .replaceAll('ş', 's')
      .replaceAll('ğ', 'g')
      .replaceAll('ü', 'u')
      .replaceAll('ö', 'o')
      .replaceAll('ç', 'c');

  static JobIntakeCategoryConfig _genericFallback(String label) {
    return JobIntakeCategoryConfig(
      id: 'generic',
      label: label,
      icon: 'handyman_outlined',
      serviceTypes: const ['Arıza', 'Onarım', 'Montaj', 'Diğer'],
      questions: const [
        IntakeQuestion(
          id: 'issue_scope',
          label: 'İşin kapsamını kısaca belirtin',
          type: IntakeQuestionType.text,
          placeholder: 'Ne yapılması gerekiyor?',
        ),
      ],
      photosRecommended: true,
    );
  }

  static List<JobIntakeCategoryConfig> get all => List.unmodifiable(_all);

  static const _yesNo = [
    IntakeOption(id: 'yes', label: 'Evet'),
    IntakeOption(id: 'no', label: 'Hayır'),
  ];

  static const _materialBy = [
    IntakeOption(id: 'provider', label: 'Usta getirsin'),
    IntakeOption(id: 'customer', label: 'Müşteri temin edecek'),
    IntakeOption(id: 'unsure', label: 'Emin değilim'),
  ];

  static final List<JobIntakeCategoryConfig> _all = [
    JobIntakeCategoryConfig(
      id: 'temizlik',
      label: 'Temizlik',
      icon: 'cleaning_services_outlined',
      serviceTypes: const [
        'Ev Temizliği',
        'Ofis Temizliği',
        'Boş Ev Temizliği',
        'Taşınma Öncesi / Sonrası Temizlik',
        'İnşaat Sonrası Temizlik',
        'Koltuk / Yatak Temizliği',
        'Cam Temizliği',
        'Merdiven / Apartman Temizliği',
        'Halı / Kilim Temizliği',
        'Diğer',
      ],
      questions: const [
        IntakeQuestion(
          id: 'area_sqm',
          label: 'Alan büyüklüğü kaç m²?',
          type: IntakeQuestionType.number,
          placeholder: 'Örn: 90',
        ),
        IntakeQuestion(
          id: 'rooms_to_clean',
          label: 'Temizlenecek odalar (birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          options: [
            IntakeOption(id: 'living', label: 'Salon'),
            IntakeOption(id: 'kitchen', label: 'Mutfak'),
            IntakeOption(id: 'bedroom', label: 'Yatak odası'),
            IntakeOption(id: 'bathroom', label: 'Banyo'),
            IntakeOption(id: 'balcony', label: 'Balkon'),
            IntakeOption(id: 'hallway', label: 'Koridor'),
            IntakeOption(id: 'storage', label: 'Depo'),
          ],
        ),
        IntakeQuestion(
          id: 'room_count',
          label: 'Kaç oda?',
          type: IntakeQuestionType.number,
          placeholder: 'Örn: 3',
        ),
        IntakeQuestion(
          id: 'bathroom_count',
          label: 'Kaç banyo / WC?',
          type: IntakeQuestionType.number,
          placeholder: 'Örn: 1',
        ),
        IntakeQuestion(
          id: 'furnished_state',
          label: 'Ev/alan eşyalı mı boş mu?',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'furnished', label: 'Eşyalı'),
            IntakeOption(id: 'empty', label: 'Boş'),
            IntakeOption(id: 'partial', label: 'Kısmen eşyalı'),
          ],
        ),
        IntakeQuestion(
          id: 'dirt_level',
          label: 'Kir durumu nasıl?',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'light', label: 'Hafif'),
            IntakeOption(id: 'medium', label: 'Orta'),
            IntakeOption(id: 'heavy', label: 'Ağır'),
            IntakeOption(id: 'post_construction', label: 'İnşaat sonrası'),
          ],
        ),
        IntakeQuestion(
          id: 'has_pets',
          label: 'Evcil hayvan var mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'cleaning_material',
          label: 'Temizlik malzemesi kimden?',
          type: IntakeQuestionType.singleChoice,
          options: _materialBy,
        ),
        IntakeQuestion(
          id: 'include_windows',
          label: 'Cam temizliği dahil mi?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'include_balcony',
          label: 'Balkon dahil mi?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
      ],
      photosRecommended: true,
    ),
    JobIntakeCategoryConfig(
      id: 'plumbing',
      label: 'Su Tesisatı',
      icon: 'plumbing_outlined',
      serviceTypes: const [
        'Su Kaçağı',
        'Tıkanıklık Açma',
        'Musluk / Batarya Değişimi',
        'Klozet / Rezervuar Arızası',
        'Lavabo / Duşakabin Gideri',
        'Kombi / Petek Tesisatı',
        'Boru Değişimi',
        'Komple Tesisat Yenileme',
        'Su Arıtma / Filtre Montajı',
        'Diğer',
      ],
      questions: const [
        IntakeQuestion(
          id: 'issue_location',
          label: 'Etkilenen alanlar (birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          options: [
            IntakeOption(id: 'kitchen', label: 'Mutfak'),
            IntakeOption(id: 'bathroom', label: 'Banyo'),
            IntakeOption(id: 'toilet', label: 'Tuvalet'),
            IntakeOption(id: 'balcony', label: 'Balkon'),
            IntakeOption(id: 'boiler', label: 'Kombi alanı'),
            IntakeOption(id: 'garden', label: 'Bahçe'),
            IntakeOption(id: 'other', label: 'Diğer'),
          ],
        ),
        IntakeQuestion(
          id: 'issue_type',
          label: 'Sorun tipleri (birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          options: [
            IntakeOption(id: 'leak', label: 'Su akıtıyor'),
            IntakeOption(id: 'clog', label: 'Tıkanıklık var'),
            IntakeOption(id: 'smell', label: 'Koku var'),
            IntakeOption(id: 'no_water', label: 'Su gelmiyor'),
            IntakeOption(id: 'low_pressure', label: 'Basınç düşük'),
            IntakeOption(id: 'downstairs_leak', label: 'Alt kata sızıyor'),
            IntakeOption(id: 'other', label: 'Diğer'),
          ],
        ),
        IntakeQuestion(
          id: 'water_can_be_shut',
          label: 'Su kesilebilir mi?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'wall_break_ok',
          label: 'Duvar/kırma ihtimali var mı?',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'ok', label: 'Olabilir'),
            IntakeOption(id: 'no', label: 'İstemiyorum'),
            IntakeOption(id: 'unsure', label: 'Emin değilim'),
          ],
        ),
        IntakeQuestion(
          id: 'issue_duration',
          label: 'Sorun ne zamandır var?',
          type: IntakeQuestionType.text,
          placeholder: 'Örn: 2 gündür',
        ),
        IntakeQuestion(
          id: 'neighbor_damage',
          label: 'Alt kata veya komşuya zarar var mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'parts_ready',
          label: 'Parça/malzeme hazır mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
      ],
      photosRequired: true,
    ),
    JobIntakeCategoryConfig(
      id: 'electric',
      label: 'Elektrik',
      icon: 'bolt_outlined',
      serviceTypes: const [
        'Arıza',
        'Onarım',
        'Montaj',
        'Pano Yenileme / Güç Artışı',
        'Komple Tesisat Yenileme',
        'Aydınlatma',
        'Priz / Anahtar',
        'Sigorta / Kaçak Akım',
        'Diğer',
      ],
      questions: const [
        IntakeQuestion(
          id: 'issue_location',
          label: 'Etkilenen alanlar (birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          options: [
            IntakeOption(id: 'living', label: 'Salon'),
            IntakeOption(id: 'kitchen', label: 'Mutfak'),
            IntakeOption(id: 'bathroom', label: 'Banyo'),
            IntakeOption(id: 'room', label: 'Oda'),
            IntakeOption(id: 'panel', label: 'Pano'),
            IntakeOption(id: 'common', label: 'Apartman ortak alanı'),
            IntakeOption(id: 'shop', label: 'Dükkan'),
            IntakeOption(id: 'other', label: 'Diğer'),
          ],
        ),
        IntakeQuestion(
          id: 'symptoms',
          label: 'Belirtiler (birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          options: [
            IntakeOption(id: 'no_power', label: 'Elektrik yok'),
            IntakeOption(id: 'partial', label: 'Kısmi kesinti'),
            IntakeOption(id: 'breaker', label: 'Sigorta atıyor'),
            IntakeOption(id: 'spark', label: 'Kıvılcım'),
            IntakeOption(id: 'smell', label: 'Yanık kokusu'),
            IntakeOption(id: 'flicker', label: 'Işık titriyor'),
            IntakeOption(id: 'install', label: 'Montaj/kurulum'),
          ],
        ),
        IntakeQuestion(
          id: 'power_state',
          label: 'Elektrik şu an çalışıyor mu?',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'none', label: 'Tamamen yok'),
            IntakeOption(id: 'partial', label: 'Kısmen var'),
            IntakeOption(id: 'breaker', label: 'Sigorta atıyor'),
            IntakeOption(id: 'install_only', label: 'Sadece montaj'),
          ],
        ),
        IntakeQuestion(
          id: 'work_count',
          label: 'Kaç adet işlem yapılacak?',
          type: IntakeQuestionType.number,
          placeholder: 'Örn: 2',
        ),
        IntakeQuestion(
          id: 'wiring_ready',
          label: 'Mevcut kablo/tesisat hazır mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'panel_work',
          label: 'Pano/sigorta ile işlem var mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'high_risk',
          label: 'Yüksek riskli durum var mı?',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'smell_smoke', label: 'Koku/duman var'),
            IntakeOption(id: 'spark', label: 'Kıvılcım var'),
            IntakeOption(id: 'breaker_trip', label: 'Sigorta sürekli atıyor'),
            IntakeOption(id: 'none', label: 'Yok'),
          ],
        ),
        IntakeQuestion(
          id: 'parts_ready',
          label: 'Malzeme hazır mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
      ],
      photosRequired: true,
    ),
    JobIntakeCategoryConfig(
      id: 'painting',
      label: 'Boya/Badana',
      icon: 'format_paint_outlined',
      serviceTypes: const [
        'İç Cephe Boya',
        'Dış Cephe Boya',
        'Tek Oda Boya',
        'Tavan Boya',
        'Kapı / Pencere Boya',
        'Alçı / Sıva Tamiri',
        'Rutubet / Küf Onarımı',
        'Duvar Kağıdı',
        'Dekoratif Boya',
        'Diğer',
      ],
      questions: const [
        IntakeQuestion(
          id: 'surfaces_to_paint',
          label: 'Boyanacak yüzeyler (birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          options: [
            IntakeOption(id: 'walls', label: 'Duvarlar'),
            IntakeOption(id: 'ceiling', label: 'Tavan'),
            IntakeOption(id: 'doors', label: 'Kapılar'),
            IntakeOption(id: 'windows', label: 'Pencereler'),
            IntakeOption(id: 'balcony', label: 'Balkon'),
            IntakeOption(id: 'facade', label: 'Cephe'),
          ],
        ),
        IntakeQuestion(
          id: 'paint_area_sqm',
          label: 'Boyanacak alan kaç m²?',
          type: IntakeQuestionType.number,
        ),
        IntakeQuestion(
          id: 'room_count',
          label: 'Kaç oda boyanacak?',
          type: IntakeQuestionType.number,
        ),
        IntakeQuestion(
          id: 'include_ceiling',
          label: 'Tavan dahil mi?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'furnished_state',
          label: 'Eşyalı mı boş mu?',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'furnished', label: 'Eşyalı'),
            IntakeOption(id: 'empty', label: 'Boş'),
            IntakeOption(id: 'partial', label: 'Kısmen eşyalı'),
          ],
        ),
        IntakeQuestion(
          id: 'wall_condition',
          label: 'Duvar durumu nasıl?',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'clean', label: 'Temiz'),
            IntakeOption(id: 'cracks', label: 'Delik-çatlak var'),
            IntakeOption(id: 'moisture', label: 'Rutubet var'),
            IntakeOption(id: 'peeling', label: 'Kabarma var'),
            IntakeOption(id: 'bad_paint', label: 'Eski boya kötü'),
          ],
        ),
        IntakeQuestion(
          id: 'color_known',
          label: 'Renk belli mi?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'paint_material',
          label: 'Boya/malzeme kimden?',
          type: IntakeQuestionType.singleChoice,
          options: _materialBy,
        ),
        IntakeQuestion(
          id: 'remote_quote_ok',
          label: 'Usta alanı görmeden teklif verebilir mi?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
      ],
      photosRecommended: true,
    ),
    JobIntakeCategoryConfig(
      id: 'montaj',
      label: 'Montaj',
      icon: 'handyman_outlined',
      serviceTypes: const [
        'Avize / Aydınlatma Montajı',
        'TV Ünitesi / Televizyon Montajı',
        'Raf / Dolap Montajı',
        'Perde / Korniş Montajı',
        'Mobilya Montajı',
        'Banyo Aksesuarı Montajı',
        'Beyaz Eşya Bağlantı Montajı',
        'Spor Aleti / Ürün Montajı',
        'Diğer',
      ],
      questions: const [
        IntakeQuestion(
          id: 'mount_locations',
          label: 'Montaj yapılacak alanlar (birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          options: [
            IntakeOption(id: 'living', label: 'Salon'),
            IntakeOption(id: 'bedroom', label: 'Yatak odası'),
            IntakeOption(id: 'kitchen', label: 'Mutfak'),
            IntakeOption(id: 'bathroom', label: 'Banyo'),
            IntakeOption(id: 'balcony', label: 'Balkon'),
            IntakeOption(id: 'garden', label: 'Bahçe'),
            IntakeOption(id: 'office', label: 'Ofis'),
          ],
        ),
        IntakeQuestion(
          id: 'item_description',
          label: 'Ne monte edilecek?',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'item_count',
          label: 'Kaç adet?',
          type: IntakeQuestionType.number,
        ),
        IntakeQuestion(
          id: 'wall_type',
          label: 'Duvar tipi nedir?',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'concrete', label: 'Beton'),
            IntakeOption(id: 'brick', label: 'Tuğla'),
            IntakeOption(id: 'drywall', label: 'Alçıpan'),
            IntakeOption(id: 'tile', label: 'Fayans'),
            IntakeOption(id: 'unknown', label: 'Bilmiyorum'),
          ],
        ),
        IntakeQuestion(
          id: 'product_ready',
          label: 'Ürün hazır mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'mounting_hardware',
          label: 'Montaj aparatı/vida mevcut mu?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'drilling_needed',
          label: 'Matkap/delik açma gerekiyor mu?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'carrying_needed',
          label: 'Taşıma gerekiyor mu?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'heavy_item',
          label: 'Ürün ağır mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
      ],
      photosRecommended: true,
    ),
    JobIntakeCategoryConfig(
      id: 'cilingir',
      label: 'Çilingir',
      icon: 'key_outlined',
      serviceTypes: const [
        'Kapıda Kaldım (Acil)',
        'Kilit Değişimi',
        'Kilit Tamiri',
        'Çelik Kapı Kilidi',
        'Kasa Açma',
        'Anahtar Kopyalama',
        'Diğer',
      ],
      questions: const [
        IntakeQuestion(
          id: 'situation',
          label: 'Durumu tanımlayın',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(
              id: 'locked_out',
              label: 'Kapıda kaldım, içeri giremiyorum',
            ),
            IntakeOption(id: 'lock_broken', label: 'Kilit kırıldı / bozuldu'),
            IntakeOption(
              id: 'lock_replace',
              label: 'Kilit değiştirmek istiyorum',
            ),
            IntakeOption(id: 'key_copy', label: 'Yeni anahtar / kopya'),
          ],
        ),
        IntakeQuestion(
          id: 'door_type',
          label: 'Kapı / kasa türü nedir?',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'wood_door', label: 'Ahşap kapı'),
            IntakeOption(id: 'steel_door', label: 'Çelik kapı'),
            IntakeOption(id: 'safe', label: 'Kasa'),
            IntakeOption(id: 'other', label: 'Diğer'),
          ],
        ),
        IntakeQuestion(
          id: 'currently_locked_out',
          label: 'Şu anda kapıda/dışarıda mı kaldınız?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'spare_key_available',
          label: 'Yanınızda çalışan bir yedek anahtar var mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
      ],
      photosRecommended: true,
    ),
    JobIntakeCategoryConfig(
      id: 'su_aritma',
      label: 'Su Arıtma',
      icon: 'water_drop_outlined',
      serviceTypes: const [
        'Yeni Cihaz Montajı',
        'Filtre Değişimi',
        'Arıza / Bakım',
        'Bakım Anlaşması',
        'Diğer',
      ],
      questions: const [
        IntakeQuestion(
          id: 'device_status',
          label: 'Cihaz durumu nedir?',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'no_device', label: 'Cihaz yok, yeni kurulum'),
            IntakeOption(
              id: 'device_maintenance',
              label: 'Cihaz var, bakım/tamir gerekiyor',
            ),
            IntakeOption(
              id: 'device_filter',
              label: 'Cihaz var, filtre değişimi gerekiyor',
            ),
          ],
        ),
        IntakeQuestion(
          id: 'device_brand',
          label: 'Cihaz markası (biliniyorsa)',
          type: IntakeQuestionType.text,
          placeholder: 'Ör. marka/model',
        ),
        IntakeQuestion(
          id: 'issue_description',
          label: 'Sorunu kısaca açıklayın',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'material_by',
          label: 'Filtre/malzeme kimden temin edilecek?',
          type: IntakeQuestionType.singleChoice,
          options: _materialBy,
        ),
      ],
      photosRecommended: true,
    ),
    JobIntakeCategoryConfig(
      id: 'demir_dograma',
      label: 'Demir Doğrama',
      icon: 'fence_outlined',
      serviceTypes: const [
        'Korkuluk',
        'Demir Kapı',
        'Güvenlik Kapısı / Kasa Kapısı',
        'Pencere Demiri / Parmaklık',
        'Ferforje İşi',
        'Tamir',
        'Diğer',
      ],
      questions: const [
        IntakeQuestion(
          id: 'application_areas',
          label: 'Uygulama alanları (birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          options: [
            IntakeOption(id: 'balcony', label: 'Balkon'),
            IntakeOption(id: 'window', label: 'Pencere'),
            IntakeOption(id: 'door', label: 'Kapı'),
            IntakeOption(id: 'staircase', label: 'Merdiven'),
            IntakeOption(id: 'garden', label: 'Bahçe'),
            IntakeOption(id: 'roof_terrace', label: 'Çatı / Teras'),
          ],
        ),
        IntakeQuestion(
          id: 'measurement_ready',
          label: 'Ölçüler netleşti mi?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'material_by',
          label: 'Demir/malzeme kimden temin edilecek?',
          type: IntakeQuestionType.singleChoice,
          options: _materialBy,
        ),
        IntakeQuestion(
          id: 'old_removal_needed',
          label: 'Eski demirin sökülmesi gerekiyor mu?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
      ],
      photosRecommended: true,
    ),
    JobIntakeCategoryConfig(
      id: 'renovation',
      label: 'Tadilat',
      icon: 'construction_outlined',
      serviceTypes: const [
        'Küçük Tamirat',
        'Banyo Tadilatı',
        'Mutfak Tadilatı',
        'Fayans / Seramik',
        'Alçıpan',
        'Zemin / Parke',
        'Duvar Kırma / Örme',
        'Kapı / Pencere Revizyonu',
        'Komple Tadilat',
        'Diğer',
      ],
      questions: const [
        IntakeQuestion(
          id: 'work_scopes',
          label: 'İş kapsamı (birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          options: [
            IntakeOption(id: 'demolition', label: 'Yıkım / söküm'),
            IntakeOption(id: 'plaster', label: 'Sıva / alçı'),
            IntakeOption(id: 'tile', label: 'Fayans / seramik'),
            IntakeOption(id: 'plumbing', label: 'Tesisat'),
            IntakeOption(id: 'electrical', label: 'Elektrik'),
            IntakeOption(id: 'painting', label: 'Boya'),
            IntakeOption(id: 'cabinet', label: 'Dolap / marangoz'),
            IntakeOption(id: 'flooring', label: 'Zemin / parke'),
          ],
        ),
        IntakeQuestion(
          id: 'renovation_area',
          label: 'Tadilat alanı neresi?',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'area_sqm',
          label: 'Tahmini alan kaç m²?',
          type: IntakeQuestionType.number,
        ),
        IntakeQuestion(
          id: 'demolition',
          label: 'Kırma/dökme olacak mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'debris',
          label: 'Moloz çıkacak mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'material_by',
          label: 'Malzeme kimden?',
          type: IntakeQuestionType.singleChoice,
          options: _materialBy,
        ),
        IntakeQuestion(
          id: 'site_visit_needed',
          label: 'Keşif gerekli mi?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'occupied',
          label: 'Ev/iş yeri kullanımda mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'work_hours_limit',
          label: 'Çalışma saat sınırlaması var mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'hoa_permission',
          label: 'Komşu/site yönetimi izni gerekiyor mu?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
      ],
      photosRequired: true,
    ),
    JobIntakeCategoryConfig(
      id: 'white_goods',
      label: 'Beyaz Eşya',
      icon: 'kitchen_outlined',
      serviceTypes: const [
        'Çamaşır Makinesi',
        'Bulaşık Makinesi',
        'Buzdolabı',
        'Fırın / Ocak',
        'Davlumbaz',
        'Kurutma Makinesi',
        'Ankastre Montaj',
        'Arıza Tespiti',
        'Diğer',
      ],
      questions: const [
        IntakeQuestion(
          id: 'device_types',
          label: 'Cihaz tipleri (birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          options: [
            IntakeOption(id: 'washer', label: 'Çamaşır makinesi'),
            IntakeOption(id: 'dishwasher', label: 'Bulaşık makinesi'),
            IntakeOption(id: 'fridge', label: 'Buzdolabı'),
            IntakeOption(id: 'oven', label: 'Fırın / ocak'),
            IntakeOption(id: 'hood', label: 'Davlumbaz'),
            IntakeOption(id: 'dryer', label: 'Kurutma makinesi'),
            IntakeOption(id: 'built_in', label: 'Ankastre'),
          ],
        ),
        IntakeQuestion(
          id: 'brand_model',
          label: 'Marka/model biliyor musun?',
          type: IntakeQuestionType.text,
          placeholder: 'Örn: Arçelik 9103',
        ),
        IntakeQuestion(
          id: 'issue_type',
          label: 'Sorun belirtileri (birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          options: [
            IntakeOption(id: 'not_working', label: 'Çalışmıyor'),
            IntakeOption(id: 'leak', label: 'Su akıtıyor'),
            IntakeOption(id: 'noise', label: 'Ses yapıyor'),
            IntakeOption(id: 'no_power', label: 'Elektrik almıyor'),
            IntakeOption(id: 'no_heat', label: 'Isıtmıyor'),
            IntakeOption(id: 'no_cool', label: 'Soğutmuyor'),
            IntakeOption(id: 'install', label: 'Montaj'),
            IntakeOption(id: 'error_code', label: 'Hata kodu var'),
          ],
        ),
        IntakeQuestion(
          id: 'warranty',
          label: 'Garanti devam ediyor mu?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'installed',
          label: 'Cihaz yerine takılı mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'connections_ready',
          label: 'Su/elektrik bağlantısı hazır mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'parts_change_ok',
          label: 'Parça değişimi olabilir mi?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
      ],
      photosRecommended: true,
    ),
    JobIntakeCategoryConfig(
      id: 'hvac',
      label: 'Kombi ve Klima',
      icon: 'ac_unit_outlined',
      serviceTypes: const [
        'Kombi Bakımı',
        'Kombi Arızası',
        'Petek Temizliği',
        'Klima Bakımı',
        'Klima Montaj',
        'Klima Demontaj',
        'Klima Gaz / Performans Sorunu',
        'Termostat / Kumanda Sorunu',
        'Diğer',
      ],
      questions: const [
        IntakeQuestion(
          id: 'device_type',
          label: 'Cihaz tipi',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'boiler', label: 'Kombi'),
            IntakeOption(id: 'ac', label: 'Klima'),
            IntakeOption(id: 'radiator', label: 'Petek'),
            IntakeOption(id: 'other', label: 'Diğer'),
          ],
        ),
        IntakeQuestion(
          id: 'brand_model',
          label: 'Marka/model',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'issue_type',
          label: 'Sorun / iş tipi (birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          options: [
            IntakeOption(id: 'no_heat', label: 'Isıtmıyor'),
            IntakeOption(id: 'no_cool', label: 'Soğutmuyor'),
            IntakeOption(id: 'leak', label: 'Su akıtıyor'),
            IntakeOption(id: 'noise', label: 'Ses yapıyor'),
            IntakeOption(id: 'error_code', label: 'Hata kodu var'),
            IntakeOption(id: 'maintenance', label: 'Bakım istiyorum'),
            IntakeOption(id: 'install', label: 'Montaj'),
            IntakeOption(id: 'gas_flue', label: 'Baca / gaz hattı'),
          ],
        ),
        IntakeQuestion(
          id: 'error_code_text',
          label: 'Hata kodu varsa yaz',
          type: IntakeQuestionType.text,
          required: false,
        ),
        IntakeQuestion(
          id: 'device_accessible',
          label: 'Cihaz erişilebilir yerde mi?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'outdoor_access',
          label: 'Dış ünite erişimi kolay mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'lift_needed',
          label: 'Merdiven/vinç gerekebilir mi?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'gas_flue_work',
          label: 'Baca/gaz hattı işlemi var mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
      ],
      photosRequired: true,
    ),
    JobIntakeCategoryConfig(
      id: 'landscape',
      label: 'Peyzaj',
      icon: 'grass_outlined',
      serviceTypes: const [
        'Bahçe Bakımı',
        'Çim Biçme',
        'Ağaç Budama',
        'Bitki Dikimi',
        'Sulama Sistemi',
        'Toprak / Düzenleme',
        'Peyzaj Tasarım',
        'Bahçe Temizliği',
        'Diğer',
      ],
      questions: const [
        IntakeQuestion(
          id: 'services_needed',
          label: 'İstenen hizmetler (birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          options: [
            IntakeOption(id: 'mowing', label: 'Çim biçme'),
            IntakeOption(id: 'pruning', label: 'Budama'),
            IntakeOption(id: 'planting', label: 'Dikim'),
            IntakeOption(id: 'irrigation', label: 'Sulama sistemi'),
            IntakeOption(id: 'soil', label: 'Toprak / düzenleme'),
            IntakeOption(id: 'cleanup', label: 'Bahçe temizliği'),
            IntakeOption(id: 'design', label: 'Peyzaj tasarım'),
          ],
        ),
        IntakeQuestion(
          id: 'area_sqm',
          label: 'Alan kaç m²?',
          type: IntakeQuestionType.number,
        ),
        IntakeQuestion(
          id: 'garden_type',
          label: 'Bahçe/site/müstakil alan mı?',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'work_type_detail',
          label: 'İş tipi nedir?',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'waste_removal',
          label: 'Atık/çöp çıkacak mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'utilities',
          label: 'Sulama veya elektrik bağlantısı var mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'vehicle_access',
          label: 'Araç girişi mümkün mü?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'material_by',
          label: 'Malzeme/bitki kimden?',
          type: IntakeQuestionType.singleChoice,
          options: _materialBy,
        ),
      ],
      photosRecommended: true,
    ),
    JobIntakeCategoryConfig(
      id: 'door_window',
      label: 'Kapı/Pencere',
      icon: 'window_outlined',
      serviceTypes: const [
        'Kapı Tamiri',
        'Kapı Kilidi / Göbek Değişimi',
        'Pencere Tamiri',
        'PVC Ayarı',
        'Sineklik',
        'Cam Değişimi',
        'Kapı/Pencere Montaj',
        'Menteşe / Kol / Aksesuar',
        'Diğer',
      ],
      questions: const [
        IntakeQuestion(
          id: 'item_type',
          label: 'Kapı mı pencere mi?',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'door', label: 'Kapı'),
            IntakeOption(id: 'window', label: 'Pencere'),
            IntakeOption(id: 'both', label: 'Her ikisi'),
          ],
        ),
        IntakeQuestion(
          id: 'material_type',
          label: 'Malzeme tipi',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'wood', label: 'Ahşap'),
            IntakeOption(id: 'pvc', label: 'PVC'),
            IntakeOption(id: 'aluminum', label: 'Alüminyum'),
            IntakeOption(id: 'steel', label: 'Çelik kapı'),
            IntakeOption(id: 'glass', label: 'Cam'),
            IntakeOption(id: 'unknown', label: 'Bilmiyorum'),
          ],
        ),
        IntakeQuestion(
          id: 'issue_type',
          label: 'Sorun tipleri (birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          options: [
            IntakeOption(id: 'wont_close', label: 'Kapanmıyor'),
            IntakeOption(id: 'wont_open', label: 'Açılmıyor'),
            IntakeOption(id: 'broken', label: 'Kırık'),
            IntakeOption(id: 'lock', label: 'Kilit arızalı'),
            IntakeOption(id: 'adjust', label: 'Ayar gerekiyor'),
            IntakeOption(id: 'install', label: 'Montaj'),
            IntakeOption(id: 'draft', label: 'Hava alıyor'),
            IntakeOption(id: 'glass', label: 'Cam sorunu'),
          ],
        ),
        IntakeQuestion(
          id: 'size_known',
          label: 'Ölçü biliyor musun?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'security_issue',
          label: 'Acil güvenlik sorunu var mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'parts_ready',
          label: 'Parça/malzeme hazır mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
      ],
      photosRequired: true,
    ),
    JobIntakeCategoryConfig(
      id: 'pest_control',
      label: 'İlaçlama / Haşere',
      icon: 'pest_control_outlined',
      serviceTypes: PestControlIntakeSchema.pestTypes,
      questions: PestControlIntakeSchema.questions,
      serviceTypeStepTitle: PestControlIntakeSchema.serviceTypeStepTitle,
      serviceTypeStepHelper: PestControlIntakeSchema.serviceTypeStepHelper,
      descriptionHelper: PestControlIntakeSchema.descriptionHelper,
      serviceTypePickerTitle: 'Haşere türünü seçin',
      photosRecommended: true,
    ),
    JobIntakeCategoryConfig(
      id: 'periodic_maintenance',
      label: 'Periyodik Bakım',
      icon: 'build_circle_outlined',
      serviceTypes: const [
        'Klima Bakımı',
        'Kombi Bakımı',
        'Elektrik Tesisatı Kontrolü',
        'Su Tesisatı Kontrolü',
        'Beyaz Eşya Bakımı',
        'Havalandırma Bakımı',
        'Site / Apartman Teknik Bakımı',
        'İş Yeri Periyodik Bakımı',
        'Diğer',
      ],
      questions: const [
        IntakeQuestion(
          id: 'systems_to_maintain',
          label: 'Bakım yapılacak sistemler (birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          options: [
            IntakeOption(id: 'hvac', label: 'Klima'),
            IntakeOption(id: 'boiler', label: 'Kombi'),
            IntakeOption(id: 'electrical', label: 'Elektrik tesisatı'),
            IntakeOption(id: 'plumbing', label: 'Su tesisatı'),
            IntakeOption(id: 'appliance', label: 'Beyaz eşya'),
            IntakeOption(id: 'ventilation', label: 'Havalandırma'),
            IntakeOption(id: 'generator', label: 'Jeneratör'),
            IntakeOption(id: 'elevator', label: 'Asansör'),
          ],
        ),
        IntakeQuestion(
          id: 'system_type',
          label: 'Ekipman / sistem tipi',
          type: IntakeQuestionType.text,
          placeholder: 'Örn: VRF klima, kombi, jeneratör',
        ),
        IntakeQuestion(
          id: 'brand_model',
          label: 'Marka / model',
          type: IntakeQuestionType.text,
          placeholder: 'Örn: Daikin / 18.000 BTU',
        ),
        IntakeQuestion(
          id: 'quantity',
          label: 'Adet / miktar',
          type: IntakeQuestionType.number,
          placeholder: 'Örn: 4',
        ),
        IntakeQuestion(
          id: 'malfunction_now',
          label: 'Şu an arıza var mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'malfunction_symptoms',
          label: 'Arıza belirtileri (varsa, birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          required: false,
          options: [
            IntakeOption(id: 'no_cool', label: 'Soğutmuyor'),
            IntakeOption(id: 'no_heat', label: 'Isıtmıyor'),
            IntakeOption(id: 'noise', label: 'Ses yapıyor'),
            IntakeOption(id: 'leak', label: 'Su akıtıyor'),
            IntakeOption(id: 'error_code', label: 'Hata kodu'),
            IntakeOption(id: 'smell', label: 'Koku var'),
            IntakeOption(id: 'power', label: 'Elektrik almıyor'),
          ],
        ),
        IntakeQuestion(
          id: 'last_maintenance_date',
          label: 'Son bakım tarihi',
          type: IntakeQuestionType.text,
          placeholder: 'Örn: 8 ay önce',
        ),
        IntakeQuestion(
          id: 'desired_frequency',
          label: 'İstenen bakım sıklığı',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'monthly', label: 'Aylık'),
            IntakeOption(id: 'quarterly', label: '3 ayda bir'),
            IntakeOption(id: 'biannual', label: '6 ayda bir'),
            IntakeOption(id: 'annual', label: 'Yıllık'),
            IntakeOption(id: 'custom', label: 'Özel plan'),
          ],
        ),
        IntakeQuestion(
          id: 'contract_type',
          label: 'Tek seferlik mi sözleşmeli mi?',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'one_time', label: 'Tek seferlik'),
            IntakeOption(id: 'recurring', label: 'Düzenli sözleşme'),
          ],
        ),
        IntakeQuestion(
          id: 'property_type',
          label: 'Mekan tipi',
          type: IntakeQuestionType.singleChoice,
          options: [
            IntakeOption(id: 'home', label: 'Konut'),
            IntakeOption(id: 'office', label: 'Ofis'),
            IntakeOption(id: 'retail', label: 'Mağaza'),
            IntakeOption(id: 'site', label: 'Site / apartman'),
            IntakeOption(id: 'factory', label: 'İş yeri / fabrika'),
          ],
        ),
        IntakeQuestion(
          id: 'site_location',
          label: 'Şube / lokasyon / site adı',
          type: IntakeQuestionType.text,
          placeholder: 'Örn: Merkez şube, A blok',
        ),
        IntakeQuestion(
          id: 'service_report_required',
          label: 'Servis raporu gerekli mi?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'spare_parts_possible',
          label: 'Yedek parça ihtimali var mı?',
          type: IntakeQuestionType.yesNo,
          options: _yesNo,
        ),
        IntakeQuestion(
          id: 'access_constraints',
          label: 'Erişim kısıtları (varsa, birden fazla seçebilirsin)',
          type: IntakeQuestionType.multiChoice,
          required: false,
          options: [
            IntakeOption(id: 'business_hours', label: 'Mesai saatleri'),
            IntakeOption(id: 'security_card', label: 'Güvenlik kartı'),
            IntakeOption(id: 'appointment', label: 'Randevu şart'),
            IntakeOption(id: 'height', label: 'Yükseklik / merdiven'),
            IntakeOption(id: 'parking', label: 'Park kısıtı'),
          ],
        ),
      ],
      photosRecommended: true,
    ),
  ];
}
