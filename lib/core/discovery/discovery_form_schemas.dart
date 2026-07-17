import '../../models/job_card.dart';
import 'discovery_field.dart';
import 'discovery_inspection_steps.dart';

/// Kategori bazlı keşif form şemaları.
class DiscoveryFormSchema {
  const DiscoveryFormSchema({
    required this.schemaId,
    required this.title,
    required this.fields,
    this.defaultTradeKeys = const [],
    this.legalWarning,
  });

  final String schemaId;
  final String title;
  final List<DiscoveryField> fields;
  final List<String> defaultTradeKeys;
  final String? legalWarning;

  List<DiscoveryField> fieldsForStep(DiscoveryInspectionStep step) {
    return fields.where((f) => f.stepIndex == step.stepIndex).toList();
  }

  List<DiscoveryField> allVisibleFields(Map<String, dynamic> answers) {
    return fields.where((f) => f.isVisible(answers)).toList();
  }
}

class DiscoveryFormSchemas {
  DiscoveryFormSchemas._();

  static DiscoveryField _f(
    String id,
    String label,
    DiscoveryFieldType type, {
    bool required = false,
    int step = 3,
    List<String>? options,
    Map<String, dynamic>? dependsOn,
    String? helpText,
    bool mediaRequired = false,
    bool measurementRequired = false,
    int minPhotos = 0,
    String? mediaGroup,
  }) => DiscoveryField(
    id: id,
    label: label,
    type: type,
    required: required,
    stepIndex: step,
    options: options ?? const [],
    dependsOn: dependsOn,
    helpText: helpText,
    mediaRequired: mediaRequired,
    measurementRequired: measurementRequired,
    minPhotos: minPhotos,
    mediaGroup: mediaGroup,
    outputKey: id,
  );

  static final universalFields = <DiscoveryField>[
    _f(
      'work_area',
      'İş hangi alanda yapılacak?',
      DiscoveryFieldType.text,
      required: true,
      step: DiscoveryInspectionStep.generalArea.index,
    ),
    _f(
      'property_type',
      'Konut/iş yeri tipi',
      DiscoveryFieldType.singleSelect,
      required: true,
      step: DiscoveryInspectionStep.generalArea.index,
      options: ['Konut', 'İş yeri', 'Ofis', 'Dükkan', 'Diğer'],
    ),
    _f(
      'area_in_use',
      'Alan kullanımda mı?',
      DiscoveryFieldType.boolean,
      required: true,
      step: DiscoveryInspectionStep.generalArea.index,
    ),
    _f(
      'customer_on_site',
      'Müşteri evde/iş yerinde mi?',
      DiscoveryFieldType.boolean,
      required: true,
      step: DiscoveryInspectionStep.generalArea.index,
    ),
    _f(
      'approx_sqm',
      'Yaklaşık m²',
      DiscoveryFieldType.number,
      required: true,
      step: DiscoveryInspectionStep.measurements.index,
      measurementRequired: true,
    ),
    _f(
      'affected_room_count',
      'Kaç oda/alan etkileniyor?',
      DiscoveryFieldType.number,
      required: true,
      step: DiscoveryInspectionStep.generalArea.index,
    ),
    _f(
      'urgency_level',
      'İşin aciliyeti',
      DiscoveryFieldType.singleSelect,
      required: true,
      step: DiscoveryInspectionStep.generalArea.index,
      options: ['Acil', '1 hafta içinde', 'Planlı', 'Esnek'],
    ),
    _f(
      'customer_request',
      'Müşteri ne yapılmasını istiyor?',
      DiscoveryFieldType.textarea,
      required: true,
      step: DiscoveryInspectionStep.customerInterview.index,
    ),
    _f(
      'customer_expectation',
      'Müşteri beklentisi nedir?',
      DiscoveryFieldType.textarea,
      required: true,
      step: DiscoveryInspectionStep.customerInterview.index,
    ),
    _f(
      'material_by_customer',
      'Malzeme müşteri tarafından mı alınacak?',
      DiscoveryFieldType.singleSelect,
      required: true,
      step: DiscoveryInspectionStep.customerInterview.index,
      options: ['Evet', 'Hayır', 'Kısmen'],
    ),
    _f(
      'area_usable_during_work',
      'İş sırasında ev/iş yeri kullanılacak mı?',
      DiscoveryFieldType.boolean,
      required: true,
      step: DiscoveryInspectionStep.customerInterview.index,
    ),
    _f(
      'previous_work_done',
      'Daha önce bu alanda işlem yapıldı mı?',
      DiscoveryFieldType.boolean,
      required: true,
      step: DiscoveryInspectionStep.customerInterview.index,
    ),
    _f(
      'access_notes',
      'Erişim / park / asansör notu',
      DiscoveryFieldType.textarea,
      step: DiscoveryInspectionStep.addressAccess.index,
      helpText: 'Opsiyonel',
    ),
    _f(
      'building_permit',
      'Bina yönetimi izni gerekiyor mu?',
      DiscoveryFieldType.boolean,
      step: DiscoveryInspectionStep.addressAccess.index,
    ),
    _f(
      'work_hour_restriction',
      'Çalışma saati kısıtı var mı?',
      DiscoveryFieldType.boolean,
      step: DiscoveryInspectionStep.addressAccess.index,
    ),
    _f(
      'demolition_needed',
      'Kırma/söküm var mı?',
      DiscoveryFieldType.boolean,
      required: true,
      step: DiscoveryInspectionStep.riskMaterials.index,
    ),
    _f(
      'debris_expected',
      'Moloz çıkacak mı?',
      DiscoveryFieldType.boolean,
      required: true,
      step: DiscoveryInspectionStep.riskMaterials.index,
      dependsOn: {'demolition_needed': true},
    ),
    _f(
      'plumbing_risk',
      'Su tesisatı riski var mı?',
      DiscoveryFieldType.boolean,
      required: true,
      step: DiscoveryInspectionStep.riskMaterials.index,
    ),
    _f(
      'electrical_risk',
      'Elektrik hattı riski var mı?',
      DiscoveryFieldType.boolean,
      required: true,
      step: DiscoveryInspectionStep.riskMaterials.index,
    ),
    _f(
      'moisture_mold',
      'Nem/rutubet/küf var mı?',
      DiscoveryFieldType.boolean,
      required: true,
      step: DiscoveryInspectionStep.riskMaterials.index,
    ),
    _f(
      'height_work_risk',
      'Yüksekte çalışma var mı?',
      DiscoveryFieldType.boolean,
      required: true,
      step: DiscoveryInspectionStep.riskMaterials.index,
    ),
    _f(
      'risk_notes',
      'Risk notları',
      DiscoveryFieldType.textarea,
      step: DiscoveryInspectionStep.riskMaterials.index,
      dependsOn: {'height_work_risk': true},
      mediaRequired: true,
    ),
    _f(
      'material_notes',
      'Malzeme notları',
      DiscoveryFieldType.textarea,
      step: DiscoveryInspectionStep.riskMaterials.index,
    ),
    _f(
      'budget_range',
      'Müşterinin bütçe aralığı',
      DiscoveryFieldType.text,
      step: DiscoveryInspectionStep.customerInterview.index,
    ),
    _f(
      'color_brand_preference',
      'Renk/marka tercihi',
      DiscoveryFieldType.text,
      step: DiscoveryInspectionStep.customerInterview.index,
    ),
    _f(
      'operator_summary',
      'Operatör rapor özeti',
      DiscoveryFieldType.textarea,
      required: true,
      step: DiscoveryInspectionStep.reportSummary.index,
    ),
    _f(
      'work_sequence_notes',
      'Önce hangi iş yapılmalı?',
      DiscoveryFieldType.textarea,
      required: true,
      step: DiscoveryInspectionStep.workSequence.index,
    ),
    _f(
      'parallel_work_possible',
      'Aynı anda yapılabilecek işler var mı?',
      DiscoveryFieldType.boolean,
      required: true,
      step: DiscoveryInspectionStep.workSequence.index,
    ),
  ];

  static DiscoveryFormSchema get discoveryTadilat => DiscoveryFormSchema(
    schemaId: 'discovery_tadilat',
    title: 'Tadilat / Komple Tadilat',
    defaultTradeKeys: const [
      'demolition_removal',
      'needs_hauling',
      'needs_plumbing',
      'needs_electrical',
      'needs_tile',
      'needs_masonry',
      'needs_paint',
      'needs_carpentry',
      'needs_cleaning',
    ],
    fields: [
      ...universalFields,
      _f(
        'renovation_areas',
        'Hangi alanlar tadilata girecek?',
        DiscoveryFieldType.multiSelect,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
        options: [
          'Banyo',
          'Mutfak',
          'Salon',
          'Yatak odası',
          'Balkon',
          'Cephe',
          'Tüm daire',
        ],
      ),
      _f(
        'plumbing_change',
        'Su tesisatı değişecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'electrical_change',
        'Elektrik hattı değişecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'tile_work',
        'Fayans/seramik yapılacak mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'paint_work',
        'Boya badana yapılacak mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'masonry_work',
        'Alçı/sıva gerekiyor mu?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'carpentry_work',
        'Marangoz/dolap işi var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'floor_change',
        'Zemin değişecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'step_by_step_or_empty',
        'İş adım adım mı, komple boşaltılacak mı?',
        DiscoveryFieldType.singleSelect,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
        options: ['Adım adım', 'Komple boşaltma', 'Kısmen'],
      ),
    ],
  );

  static DiscoveryFormSchema get discoveryBathroom => DiscoveryFormSchema(
    schemaId: 'discovery_bathroom',
    title: 'Banyo Tadilatı',
    fields: [
      ...universalFields,
      _f(
        'bathroom_sqm',
        'Banyo m²?',
        DiscoveryFieldType.number,
        required: true,
        step: DiscoveryInspectionStep.measurements.index,
      ),
      _f(
        'tile_remove',
        'Fayans sökülecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'floor_remove',
        'Zemin sökülecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'plumbing_change',
        'Su tesisatı değişecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'drain_change',
        'Gider değişecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
        dependsOn: {'plumbing_change': true},
      ),
      _f(
        'fixture_change',
        'Duşakabin/klozet/lavabo değişecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'electrical_change',
        'Elektrik/priz/aydınlatma değişecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'waterproofing',
        'Su yalıtımı gerekiyor mu?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'suspended_ceiling',
        'Tavan/asma tavan var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'material_ready',
        'Malzeme hazır mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
    ],
  );

  static DiscoveryFormSchema get discoveryKitchen => DiscoveryFormSchema(
    schemaId: 'discovery_kitchen',
    title: 'Mutfak Tadilatı',
    fields: [
      ...universalFields,
      _f(
        'kitchen_sqm',
        'Mutfak m²?',
        DiscoveryFieldType.number,
        required: true,
        step: DiscoveryInspectionStep.measurements.index,
      ),
      _f(
        'cabinet_change',
        'Dolaplar değişecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'countertop_change',
        'Tezgah değişecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'plumbing_change',
        'Su tesisatı/gider değişecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'electrical_change',
        'Elektrik priz/aydınlatma değişecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'tile_work',
        'Fayans/seramik değişecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'paint_work',
        'Boya yapılacak mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'built_in_change',
        'Ankastre/ocak/fırın yeri değişecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'gas_line_note',
        'Doğalgaz hattı var mı? (not)',
        DiscoveryFieldType.textarea,
        step: DiscoveryInspectionStep.categorySpecific.index,
        helpText: 'Müdahale ayrı uzmanlık gerektirir',
      ),
    ],
  );

  static DiscoveryFormSchema get discoveryFacade => DiscoveryFormSchema(
    schemaId: 'discovery_facade',
    title: 'Dış Cephe Boya / Cephe İşleri',
    fields: [
      ...universalFields,
      _f(
        'building_type',
        'Bina tipi?',
        DiscoveryFieldType.singleSelect,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
        options: ['Apartman', 'Villa', 'İş yeri', 'Sanayi'],
      ),
      _f(
        'floor_count',
        'Kat sayısı?',
        DiscoveryFieldType.number,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'facade_sqm',
        'Cephe yaklaşık m²?',
        DiscoveryFieldType.number,
        required: true,
        step: DiscoveryInspectionStep.measurements.index,
      ),
      _f(
        'scaffold_needed',
        'İskele gerekiyor mu?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'lift_needed',
        'Vinç/sepet gerekiyor mu?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'surface_crack',
        'Zeminde/cephede çatlak/kabarma var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'old_paint_peeling',
        'Eski boya dökülüyor mu?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'insulation_exists',
        'Mantolama var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'moisture_problem',
        'Su/nem problemi var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'mgmt_permit',
        'Bina yönetimi izni gerekiyor mu?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'weather_risk',
        'Hava koşulu riski var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'safety_area',
        'Güvenlik alanı oluşturulabilir mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
    ],
  );

  static DiscoveryFormSchema get discoveryPaintLarge => DiscoveryFormSchema(
    schemaId: 'discovery_paint_large',
    title: 'Boya Badana Büyük İş',
    fields: [
      ...universalFields,
      _f(
        'room_count',
        'Kaç oda?',
        DiscoveryFieldType.number,
        required: true,
        step: DiscoveryInspectionStep.measurements.index,
      ),
      _f(
        'ceiling_included',
        'Tavan dahil mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'wall_condition',
        'Duvar durumu nasıl?',
        DiscoveryFieldType.singleSelect,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
        options: ['İyi', 'Orta', 'Kötü', 'Rutubetli'],
      ),
      _f(
        'plaster_repair',
        'Alçı/sıva tamiri gerekiyor mu?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'furniture_present',
        'Eşya var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'protection_needed',
        'Koruma/örtü gerekiyor mu?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'color_count',
        'Renk sayısı?',
        DiscoveryFieldType.number,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'property_empty',
        'Ev boş mu dolu mu?',
        DiscoveryFieldType.singleSelect,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
        options: ['Boş', 'Dolu', 'Kısmen'],
      ),
    ],
  );

  static DiscoveryFormSchema get discoveryTile => DiscoveryFormSchema(
    schemaId: 'discovery_tile',
    title: 'Fayans / Seramik',
    fields: [
      ...universalFields,
      _f(
        'surface_type',
        'Duvar mı zemin mi?',
        DiscoveryFieldType.multiSelect,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
        options: ['Duvar', 'Zemin', 'Her ikisi'],
      ),
      _f(
        'old_tile_remove',
        'Eski fayans sökülecek mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'surface_flat',
        'Yüzey düzgün mü?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'waterproofing',
        'Su yalıtımı gerekiyor mu?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'material_ready',
        'Malzeme hazır mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'grout_silicone',
        'Derz/silikon işi var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'plumbing_touch',
        'Tesisat müdahalesi var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'custom_cut',
        'Kesim/özel ölçü var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
    ],
  );

  static DiscoveryFormSchema get discoveryFloor => DiscoveryFormSchema(
    schemaId: 'discovery_floor',
    title: 'Zemin / Parke',
    fields: [
      ...universalFields,
      _f(
        'current_floor_type',
        'Mevcut zemin tipi?',
        DiscoveryFieldType.singleSelect,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
        options: ['Parke', 'Seramik', 'Halı', 'Beton', 'Diğer'],
      ),
      _f(
        'removal_needed',
        'Söküm gerekiyor mu?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'floor_uneven',
        'Zemin eğri/kabarık mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'screed_needed',
        'Şap gerekiyor mu?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'skirting_board',
        'Süpürgelik var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'material_ready',
        'Malzeme hazır mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
    ],
  );

  static DiscoveryFormSchema get discoveryRoof => DiscoveryFormSchema(
    schemaId: 'discovery_roof_waterproof',
    title: 'Çatı / Teras / Su Yalıtımı',
    fields: [
      ...universalFields,
      _f(
        'water_entry_point',
        'Su alma noktası?',
        DiscoveryFieldType.textarea,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'old_insulation',
        'Eski izolasyon var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'slope_condition',
        'Eğim durumu?',
        DiscoveryFieldType.singleSelect,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
        options: ['İyi', 'Yetersiz', 'Bilinmiyor'],
      ),
      _f(
        'drains_working',
        'Giderler çalışıyor mu?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'urgent_leak',
        'Acil su sızıntısı var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'access_method',
        'Erişim nasıl?',
        DiscoveryFieldType.textarea,
        required: true,
        step: DiscoveryInspectionStep.addressAccess.index,
      ),
    ],
  );

  static DiscoveryFormSchema get discoveryCleaningLarge => DiscoveryFormSchema(
    schemaId: 'discovery_cleaning_large',
    title: 'Temizlik Büyük / İnşaat Sonrası',
    fields: [
      ...universalFields,
      _f(
        'room_count',
        'Oda sayısı?',
        DiscoveryFieldType.number,
        required: true,
        step: DiscoveryInspectionStep.measurements.index,
      ),
      _f(
        'post_construction',
        'İnşaat sonrası mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'property_empty',
        'Boş/dolu mu?',
        DiscoveryFieldType.singleSelect,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
        options: ['Boş', 'Dolu'],
      ),
      _f(
        'window_count',
        'Cam sayısı?',
        DiscoveryFieldType.number,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'kitchen_bathroom_detail',
        'Mutfak/banyo detay var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'dirt_level',
        'Yoğun kir seviyesi?',
        DiscoveryFieldType.singleSelect,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
        options: ['Hafif', 'Orta', 'Yoğun'],
      ),
      _f(
        'team_required',
        'Ekip gerekir mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
    ],
  );

  static DiscoveryFormSchema get discoveryPest => DiscoveryFormSchema(
    schemaId: 'discovery_pest',
    title: 'İlaçlama',
    legalWarning: 'Bu hizmet için belge ve mevzuat kontrolü gereklidir.',
    fields: [
      ...universalFields,
      _f(
        'pest_type',
        'Haşere türü?',
        DiscoveryFieldType.text,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'infestation_level',
        'Yoğunluk seviyesi?',
        DiscoveryFieldType.singleSelect,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
        options: ['Düşük', 'Orta', 'Yüksek'],
      ),
      _f(
        'children_pets',
        'Çocuk/evcil hayvan var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'food_area',
        'Gıda alanı var mı?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'repeat_treatment',
        'Tekrar uygulama gerekebilir mi?',
        DiscoveryFieldType.boolean,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
    ],
  );

  static DiscoveryFormSchema get discoveryAppliance => DiscoveryFormSchema(
    schemaId: 'discovery_appliance',
    title: 'Klima / Beyaz Eşya / Arıza Tespiti',
    fields: [
      ...universalFields,
      _f(
        'device_type',
        'Cihaz türü?',
        DiscoveryFieldType.text,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'brand_model',
        'Marka/model?',
        DiscoveryFieldType.text,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'symptom',
        'Hata belirtisi?',
        DiscoveryFieldType.textarea,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'error_code',
        'Hata kodu?',
        DiscoveryFieldType.text,
        step: DiscoveryInspectionStep.categorySpecific.index,
      ),
      _f(
        'access_status',
        'Erişim durumu?',
        DiscoveryFieldType.textarea,
        required: true,
        step: DiscoveryInspectionStep.addressAccess.index,
      ),
      _f(
        'warranty_status',
        'Garanti durumu?',
        DiscoveryFieldType.singleSelect,
        required: true,
        step: DiscoveryInspectionStep.categorySpecific.index,
        options: ['Garantili', 'Garanti yok', 'Bilinmiyor'],
      ),
    ],
  );

  static final Map<String, DiscoveryFormSchema> _byId = {
    'discovery_tadilat': discoveryTadilat,
    'discovery_bathroom': discoveryBathroom,
    'discovery_kitchen': discoveryKitchen,
    'discovery_facade': discoveryFacade,
    'discovery_paint_large': discoveryPaintLarge,
    'discovery_tile': discoveryTile,
    'discovery_floor': discoveryFloor,
    'discovery_roof_waterproof': discoveryRoof,
    'discovery_cleaning_large': discoveryCleaningLarge,
    'discovery_pest': discoveryPest,
    'discovery_appliance': discoveryAppliance,
  };

  static DiscoveryFormSchema? byId(String? schemaId) {
    if (schemaId == null || schemaId.isEmpty) return null;
    return _byId[schemaId];
  }

  static DiscoveryFormSchema resolve(String? schemaId) {
    return byId(schemaId) ?? discoveryTadilat;
  }

  static DiscoveryFormSchema resolveForJob(JobCard job) {
    final cat = '${job.category} ${job.serviceName ?? ''}'.toLowerCase();
    if (cat.contains('banyo')) return discoveryBathroom;
    if (cat.contains('mutfak')) return discoveryKitchen;
    if (cat.contains('cephe') || cat.contains('dış')) return discoveryFacade;
    if (cat.contains('fayans') || cat.contains('seramik')) return discoveryTile;
    if (cat.contains('parke') || cat.contains('zemin')) return discoveryFloor;
    if (cat.contains('çatı') ||
        cat.contains('teras') ||
        cat.contains('yalıtım')) {
      return discoveryRoof;
    }
    if (cat.contains('boya')) return discoveryPaintLarge;
    if (cat.contains('temizlik') || cat.contains('inşaat sonrası'))
      return discoveryCleaningLarge;
    if (cat.contains('ilaç')) return discoveryPest;
    if (cat.contains('klima') || cat.contains('beyaz eşya'))
      return discoveryAppliance;
    return discoveryTadilat;
  }

  /// Medya grupları ve minimum gereksinimler.
  static const mediaGroups = <String, Map<String, dynamic>>{
    'general_area': {
      'label': 'Genel Alan',
      'minPhotos': 1,
      'videoOptional': true,
      'required': true,
    },
    'problem_area': {
      'label': 'Sorunlu Bölgeler',
      'minPhotos': 1,
      'required': true,
    },
    'measurement_proof': {
      'label': 'Ölçü Kanıtı',
      'minPhotos': 1,
      'required': true,
    },
    'risk_area': {
      'label': 'Riskli Alan',
      'minPhotos': 1,
      'requiredWhen': 'any_risk',
    },
    'material_condition': {
      'label': 'Malzeme / Mevcut Durum',
      'minPhotos': 1,
      'required': false,
    },
  };
}
