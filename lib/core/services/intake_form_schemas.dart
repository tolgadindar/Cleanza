/// Kategori-özel intake (talep) form şemaları — yeniden kullanılabilir config.
///
/// Ekranlar bu şemaları okuyarak dinamik intake soruları oluşturabilir.
/// Anayasa: CLEANZA_CORE_SPEC.md.
library;

enum IntakeQuestionType {
  text,
  number,
  yesNo,
  singleChoice,
  multiChoice,
  measurement,
  dateTime,
  photoRequired,
  videoRequired,
  addressNote,
}

extension IntakeQuestionTypeKey on IntakeQuestionType {
  String get key {
    switch (this) {
      case IntakeQuestionType.text:
        return 'text';
      case IntakeQuestionType.number:
        return 'number';
      case IntakeQuestionType.yesNo:
        return 'yes_no';
      case IntakeQuestionType.singleChoice:
        return 'single_choice';
      case IntakeQuestionType.multiChoice:
        return 'multi_choice';
      case IntakeQuestionType.measurement:
        return 'measurement';
      case IntakeQuestionType.dateTime:
        return 'date_time';
      case IntakeQuestionType.photoRequired:
        return 'photo_required';
      case IntakeQuestionType.videoRequired:
        return 'video_required';
      case IntakeQuestionType.addressNote:
        return 'address_note';
    }
  }
}

class IntakeQuestion {
  const IntakeQuestion({
    required this.id,
    required this.label,
    required this.type,
    this.required = false,
    this.options = const [],
  });

  final String id;
  final String label;
  final IntakeQuestionType type;
  final bool required;
  final List<String> options;

  Map<String, dynamic> toMap() => {
    'id': id,
    'label': label,
    'type': type.key,
    'required': required,
    if (options.isNotEmpty) 'options': options,
  };
}

class IntakeFormSchema {
  const IntakeFormSchema({
    required this.schemaId,
    required this.title,
    required this.questions,
  });

  final String schemaId;
  final String title;
  final List<IntakeQuestion> questions;
}

class IntakeFormSchemas {
  IntakeFormSchemas._();

  static const Map<String, IntakeFormSchema> _schemas = {
    'intake_elektrik': IntakeFormSchema(
      schemaId: 'intake_elektrik',
      title: 'Elektrik',
      questions: [
        IntakeQuestion(
          id: 'type',
          label: 'Arıza mı montaj mı?',
          type: IntakeQuestionType.singleChoice,
          required: true,
          options: ['Arıza', 'Montaj'],
        ),
        IntakeQuestion(
          id: 'outlet_count',
          label: 'Priz/anahtar sayısı?',
          type: IntakeQuestionType.number,
        ),
        IntakeQuestion(
          id: 'panel_work',
          label: 'Sigorta/pano müdahalesi var mı?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'power_cut',
          label: 'Elektrik kesintisi var mı?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'media',
          label: 'Görsel/video ekle',
          type: IntakeQuestionType.photoRequired,
          required: true,
        ),
      ],
    ),
    'intake_su_tesisati': IntakeFormSchema(
      schemaId: 'intake_su_tesisati',
      title: 'Su Tesisatı',
      questions: [
        IntakeQuestion(
          id: 'type',
          label: 'Kaçak mı tıkanıklık mı montaj mı?',
          type: IntakeQuestionType.singleChoice,
          required: true,
          options: ['Kaçak', 'Tıkanıklık', 'Montaj'],
        ),
        IntakeQuestion(
          id: 'water_type',
          label: 'Temiz su / pis su?',
          type: IntakeQuestionType.singleChoice,
          options: ['Temiz su', 'Pis su'],
        ),
        IntakeQuestion(
          id: 'urgent_leak',
          label: 'Acil su kaçağı var mı?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'downstairs_leak',
          label: 'Alt kata sızıntı var mı?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'media',
          label: 'Görsel/video ekle',
          type: IntakeQuestionType.photoRequired,
          required: true,
        ),
      ],
    ),
    'intake_boya': IntakeFormSchema(
      schemaId: 'intake_boya',
      title: 'Boya Badana',
      questions: [
        IntakeQuestion(
          id: 'area_sqm',
          label: 'm² / oda sayısı',
          type: IntakeQuestionType.measurement,
        ),
        IntakeQuestion(
          id: 'ceiling',
          label: 'Tavan dahil mi?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'wall_condition',
          label: 'Duvar durumu',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'damp',
          label: 'Rutubet/nem var mı?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'material_by',
          label: 'Boya malzemesi kimden?',
          type: IntakeQuestionType.singleChoice,
          options: ['Müşteri', 'Usta'],
        ),
        IntakeQuestion(
          id: 'furniture',
          label: 'Eşya var mı?',
          type: IntakeQuestionType.yesNo,
        ),
      ],
    ),
    'intake_tadilat': IntakeFormSchema(
      schemaId: 'intake_tadilat',
      title: 'Tadilat / Banyo / Mutfak',
      questions: [
        IntakeQuestion(
          id: 'area',
          label: 'Alan',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'area_sqm',
          label: 'm²',
          type: IntakeQuestionType.measurement,
        ),
        IntakeQuestion(
          id: 'demolition',
          label: 'Kırma/dökme',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'needs_hauling',
          label: 'Moloz',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'needs_electrical',
          label: 'Elektrik',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'needs_plumbing',
          label: 'Su tesisatı',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'needs_tile',
          label: 'Fayans',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'needs_paint',
          label: 'Boya',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'needs_carpentry',
          label: 'Dolap/marangoz',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'expectations',
          label: 'Özel beklenti',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'media',
          label: 'Medya zorunlu',
          type: IntakeQuestionType.photoRequired,
          required: true,
        ),
      ],
    ),
    'intake_temizlik': IntakeFormSchema(
      schemaId: 'intake_temizlik',
      title: 'Temizlik',
      questions: [
        IntakeQuestion(
          id: 'place',
          label: 'Ev / ofis',
          type: IntakeQuestionType.singleChoice,
          options: ['Ev', 'Ofis'],
        ),
        IntakeQuestion(
          id: 'area_sqm',
          label: 'm²',
          type: IntakeQuestionType.measurement,
        ),
        IntakeQuestion(
          id: 'room_count',
          label: 'Oda sayısı',
          type: IntakeQuestionType.number,
        ),
        IntakeQuestion(
          id: 'occupancy',
          label: 'Boş / dolu',
          type: IntakeQuestionType.singleChoice,
          options: ['Boş', 'Dolu'],
        ),
        IntakeQuestion(
          id: 'post_construction',
          label: 'İnşaat sonrası mı?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'detail_clean',
          label: 'Detay temizlik mi?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'needs_team',
          label: 'Ekip gerekir mi?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'material_by',
          label: 'Malzeme kimden?',
          type: IntakeQuestionType.singleChoice,
          options: ['Müşteri', 'Usta'],
        ),
      ],
    ),
    'intake_yikama': IntakeFormSchema(
      schemaId: 'intake_yikama',
      title: 'Yıkama',
      questions: [
        IntakeQuestion(
          id: 'item_type',
          label: 'Ürün türü',
          type: IntakeQuestionType.singleChoice,
          required: true,
          options: ['Halı', 'Koltuk', 'Yatak', 'Perde'],
        ),
        IntakeQuestion(
          id: 'quantity',
          label: 'Adet',
          type: IntakeQuestionType.number,
        ),
        IntakeQuestion(
          id: 'size_sqm',
          label: 'Ölçü / m²',
          type: IntakeQuestionType.measurement,
        ),
        IntakeQuestion(
          id: 'fabric',
          label: 'Kumaş / malzeme',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'stain_level',
          label: 'Leke durumu',
          type: IntakeQuestionType.singleChoice,
          options: ['Az', 'Orta', 'Yoğun'],
        ),
        IntakeQuestion(
          id: 'pickup',
          label: 'Yerinde mi alınacak mı?',
          type: IntakeQuestionType.singleChoice,
          options: ['Yerinde', 'Alınacak'],
        ),
        IntakeQuestion(
          id: 'urgent',
          label: 'Acil mi?',
          type: IntakeQuestionType.yesNo,
        ),
      ],
    ),
    'intake_ilaclama': IntakeFormSchema(
      schemaId: 'intake_ilaclama',
      title: 'İlaçlama',
      questions: [
        IntakeQuestion(
          id: 'pest_type',
          label: 'Haşere türü',
          type: IntakeQuestionType.singleChoice,
          required: true,
          options: [
            'Hamam böceği',
            'Karınca',
            'Fare/kemirgen',
            'Tahta kurusu',
            'Diğer',
          ],
        ),
        IntakeQuestion(
          id: 'area_sqm',
          label: 'Alan m²',
          type: IntakeQuestionType.measurement,
        ),
        IntakeQuestion(
          id: 'place',
          label: 'Ev / ofis / depo',
          type: IntakeQuestionType.singleChoice,
          options: ['Ev', 'Ofis', 'Depo'],
        ),
        IntakeQuestion(
          id: 'children_pets',
          label: 'Çocuk/evcil hayvan var mı?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'intensity',
          label: 'Yoğunluk seviyesi',
          type: IntakeQuestionType.singleChoice,
          options: ['Az', 'Orta', 'Yoğun'],
        ),
        IntakeQuestion(
          id: 'repeat',
          label: 'Tekrar uygulama gerekebilir mi?',
          type: IntakeQuestionType.yesNo,
        ),
      ],
    ),
    'intake_pest_control': IntakeFormSchema(
      schemaId: 'intake_pest_control',
      title: 'İlaçlama / Haşere',
      questions: [
        IntakeQuestion(
          id: 'pest_type',
          label: 'Haşere türü',
          type: IntakeQuestionType.singleChoice,
          required: true,
          options: [
            'Hamamböceği / karınca',
            'Tahta kurusu',
            'Pire / kene',
            'Sivrisinek / sinek',
            'Kemirgen',
            'Güve / depo zararlısı',
            'Diğer',
          ],
        ),
        IntakeQuestion(
          id: 'property_type',
          label: 'Mülk tipi',
          type: IntakeQuestionType.singleChoice,
          required: true,
          options: ['Ev', 'Apartman', 'Ofis', 'Depo', 'Ortak alan'],
        ),
        IntakeQuestion(
          id: 'approx_area',
          label: 'Yaklaşık alan (m²)',
          type: IntakeQuestionType.measurement,
        ),
        IntakeQuestion(
          id: 'affected_areas',
          label: 'Etkilenen alanlar',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'infestation_severity',
          label: 'Bulaşma şiddeti',
          type: IntakeQuestionType.singleChoice,
          options: ['Az', 'Orta', 'Yoğun'],
        ),
        IntakeQuestion(
          id: 'children_pets',
          label: 'Çocuk veya evcil hayvan var mı?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'previous_treatment',
          label: 'Daha önce ilaçlama yapıldı mı?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'media',
          label: 'Fotoğraf / video',
          type: IntakeQuestionType.photoRequired,
        ),
        IntakeQuestion(
          id: 'recurrence_preference',
          label: 'Tek seferlik veya periyodik',
          type: IntakeQuestionType.singleChoice,
          options: ['Tek seferlik', 'Periyodik plan'],
        ),
      ],
    ),
    'intake_periodic_maintenance': IntakeFormSchema(
      schemaId: 'intake_periodic_maintenance',
      title: 'Periyodik Bakım',
      questions: [
        IntakeQuestion(
          id: 'plan_type',
          label: 'Plan tipi',
          type: IntakeQuestionType.singleChoice,
          required: true,
          options: [
            'Ev bakımı',
            'Mevsimsel bakım',
            'Apartman / site bakımı',
            'Ofis / şube bakımı',
            'Otel / işletme bakımı',
            'Depo / tesis bakımı',
            'Teknik sistem bakımı',
          ],
        ),
        IntakeQuestion(
          id: 'maintenance_kind',
          label: 'Bakım türü',
          type: IntakeQuestionType.singleChoice,
          required: true,
          options: ['Önleyici bakım', 'Yetkili periyodik kontrol'],
        ),
        IntakeQuestion(
          id: 'property_context',
          label: 'Mülk / lokasyon notu',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'one_time_preferred',
          label: 'Önce tek seferlik mi başlansın?',
          type: IntakeQuestionType.yesNo,
        ),
      ],
    ),
    'intake_klima': IntakeFormSchema(
      schemaId: 'intake_klima',
      title: 'Klima',
      questions: [
        IntakeQuestion(
          id: 'type',
          label: 'Bakım / temizlik / arıza / montaj',
          type: IntakeQuestionType.singleChoice,
          required: true,
          options: ['Bakım', 'Temizlik', 'Arıza', 'Montaj'],
        ),
        IntakeQuestion(
          id: 'brand_model',
          label: 'Marka/model',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'unit_access',
          label: 'İç/dış ünite erişimi',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'height_risk',
          label: 'Yükseklik riski',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'fault_symptom',
          label: 'Hata belirtisi',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'media',
          label: 'Foto/video',
          type: IntakeQuestionType.photoRequired,
        ),
      ],
    ),
    'intake_beyaz_esya': IntakeFormSchema(
      schemaId: 'intake_beyaz_esya',
      title: 'Beyaz Eşya',
      questions: [
        IntakeQuestion(
          id: 'device_type',
          label: 'Cihaz türü',
          type: IntakeQuestionType.singleChoice,
          required: true,
          options: [
            'Çamaşır makinesi',
            'Bulaşık makinesi',
            'Buzdolabı',
            'Fırın/ocak',
            'Davlumbaz',
          ],
        ),
        IntakeQuestion(
          id: 'brand_model',
          label: 'Marka/model',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'error_code',
          label: 'Hata kodu',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'device_age',
          label: 'Cihaz yaşı',
          type: IntakeQuestionType.number,
        ),
        IntakeQuestion(
          id: 'warranty',
          label: 'Garanti durumu',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'symptom',
          label: 'Belirti',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'media',
          label: 'Foto/video',
          type: IntakeQuestionType.photoRequired,
        ),
      ],
    ),
    'intake_montaj': IntakeFormSchema(
      schemaId: 'intake_montaj',
      title: 'Montaj',
      questions: [
        IntakeQuestion(
          id: 'product_type',
          label: 'Ürün türü',
          type: IntakeQuestionType.text,
          required: true,
        ),
        IntakeQuestion(
          id: 'quantity',
          label: 'Adet',
          type: IntakeQuestionType.number,
        ),
        IntakeQuestion(
          id: 'wall_type',
          label: 'Duvar tipi',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'drilling',
          label: 'Delme gerekiyor mu?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'connection',
          label: 'Elektrik/su bağlantısı gerekiyor mu?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'media',
          label: 'Ürün fotoğrafı',
          type: IntakeQuestionType.photoRequired,
        ),
      ],
    ),
    'intake_fayans': IntakeFormSchema(
      schemaId: 'intake_fayans',
      title: 'Fayans / Seramik / Parke',
      questions: [
        IntakeQuestion(
          id: 'area_sqm',
          label: 'm²',
          type: IntakeQuestionType.measurement,
        ),
        IntakeQuestion(
          id: 'demolition',
          label: 'Söküm var mı?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'material_ready',
          label: 'Malzeme hazır mı?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'surface',
          label: 'Zemin durumu',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'waterproofing',
          label: 'Su yalıtımı gerekiyor mu?',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'media',
          label: 'Görsel/video',
          type: IntakeQuestionType.photoRequired,
        ),
      ],
    ),
    'intake_moloz': IntakeFormSchema(
      schemaId: 'intake_moloz',
      title: 'Moloz / Nakliye',
      questions: [
        IntakeQuestion(
          id: 'volume',
          label: 'Hacim',
          type: IntakeQuestionType.text,
        ),
        IntakeQuestion(
          id: 'floor',
          label: 'Kat',
          type: IntakeQuestionType.number,
        ),
        IntakeQuestion(
          id: 'elevator',
          label: 'Asansör',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'parking',
          label: 'Park erişimi',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'heavy_item',
          label: 'Ağır parça',
          type: IntakeQuestionType.yesNo,
        ),
        IntakeQuestion(
          id: 'disposal',
          label: 'Bertaraf türü',
          type: IntakeQuestionType.text,
        ),
      ],
    ),
  };

  static IntakeFormSchema? byId(String? schemaId) {
    if (schemaId == null) return null;
    return _schemas[schemaId];
  }

  static Iterable<IntakeFormSchema> get all => _schemas.values;
}
