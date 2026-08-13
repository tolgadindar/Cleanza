import 'models/job_intake_models.dart';

/// Canonical pest-control intake schema (İlaçlama / Haşere).
class PestControlIntakeSchema {
  PestControlIntakeSchema._();

  static const categoryId = 'pest_control';

  static const serviceTypeStepTitle = 'Sorun türü / haşere türü';
  static const serviceTypeStepHelper =
      'Gördüğünüz haşere türünü seçin; usta doğru teklif verebilsin.';
  static const descriptionHelper =
      'Nerede gördünüz? Ne sıklıkla görüyorsunuz? Kaç adet görüyorsunuz? '
      'Yuva / iz / dışkı / koku var mı?';

  static const pestTypes = [
    'Hamam böceği',
    'Karınca',
    'Fare',
    'Tahtakurusu',
    'Pire',
    'Sivrisinek',
    'Kene',
    'Güve',
    'Arı / Eşek arısı',
    'Diğer',
  ];

  static const questions = <IntakeQuestion>[
    IntakeQuestion(
      id: 'pest_type_other',
      label: 'Haşere türünü yazın',
      type: IntakeQuestionType.text,
      placeholder: 'Örn: gümüş böceği',
      required: true,
    ),
    IntakeQuestion(
      id: 'property_type',
      label: 'Mekân türü',
      type: IntakeQuestionType.singleChoice,
      options: [
        IntakeOption(id: 'home_apartment', label: 'Ev / Daire'),
        IntakeOption(id: 'villa', label: 'Villa / Müstakil ev'),
        IntakeOption(id: 'building_common', label: 'Apartman ortak alanı'),
        IntakeOption(id: 'office', label: 'Ofis'),
        IntakeOption(id: 'shop', label: 'Dükkan / Mağaza'),
        IntakeOption(id: 'restaurant', label: 'Restoran / Kafe'),
        IntakeOption(id: 'warehouse', label: 'Depo'),
        IntakeOption(id: 'factory', label: 'Fabrika / Atölye'),
        IntakeOption(id: 'garden', label: 'Bahçe / Açık alan'),
        IntakeOption(id: 'other', label: 'Diğer'),
      ],
    ),
    IntakeQuestion(
      id: 'property_type_other',
      label: 'Mekân türünü yazın',
      type: IntakeQuestionType.text,
      placeholder: 'Örn: okul binası',
      required: true,
    ),
    IntakeQuestion(
      id: 'affected_areas',
      label: 'Etkilenen alanlar',
      type: IntakeQuestionType.multiChoice,
      options: [
        IntakeOption(id: 'kitchen', label: 'Mutfak'),
        IntakeOption(id: 'bathroom', label: 'Banyo / WC'),
        IntakeOption(id: 'living', label: 'Salon'),
        IntakeOption(id: 'bedroom', label: 'Yatak odası'),
        IntakeOption(id: 'children_room', label: 'Çocuk odası'),
        IntakeOption(id: 'balcony', label: 'Balkon / Teras'),
        IntakeOption(id: 'basement', label: 'Bodrum'),
        IntakeOption(id: 'attic', label: 'Çatı / Tavan arası'),
        IntakeOption(id: 'garden', label: 'Bahçe'),
        IntakeOption(id: 'storage', label: 'Depo'),
        IntakeOption(id: 'all_areas', label: 'Tüm alan'),
        IntakeOption(id: 'other', label: 'Diğer'),
      ],
    ),
    IntakeQuestion(
      id: 'affected_areas_other',
      label: 'Diğer etkilenen alanları yazın',
      type: IntakeQuestionType.text,
      placeholder: 'Örn: garaj, merdiven boşluğu',
      required: true,
    ),
    IntakeQuestion(
      id: 'area_size_m2',
      label: 'Alan büyüklüğü (m²)',
      type: IntakeQuestionType.number,
      placeholder: 'Örn: 90',
    ),
    IntakeQuestion(
      id: 'room_count',
      label: 'Oda sayısı (varsa)',
      type: IntakeQuestionType.number,
      required: false,
      placeholder: 'Örn: 3',
    ),
    IntakeQuestion(
      id: 'infestation_level',
      label: 'Yoğunluk / istila seviyesi',
      type: IntakeQuestionType.singleChoice,
      options: [
        IntakeOption(id: 'new_low', label: 'Yeni başladı / az'),
        IntakeOption(id: 'occasional', label: 'Ara sıra görülüyor'),
        IntakeOption(id: 'frequent', label: 'Sık görülüyor'),
        IntakeOption(id: 'heavy', label: 'Yoğun istila'),
      ],
    ),
    IntakeQuestion(
      id: 'infestation_duration',
      label: 'Ne zamandır var?',
      type: IntakeQuestionType.singleChoice,
      options: [
        IntakeOption(id: 'days', label: 'Bugün / birkaç gün'),
        IntakeOption(id: 'week', label: '1 hafta civarı'),
        IntakeOption(id: 'weeks', label: 'Birkaç hafta'),
        IntakeOption(id: 'month_plus', label: '1 aydan uzun'),
        IntakeOption(id: 'long_term', label: 'Uzun süredir'),
      ],
    ),
    IntakeQuestion(
      id: 'previous_treatment',
      label: 'Daha önce ilaçlama yapıldı mı?',
      type: IntakeQuestionType.singleChoice,
      options: [
        IntakeOption(id: 'no', label: 'Hayır'),
        IntakeOption(id: 'yes_recent', label: 'Evet, yakın zamanda'),
        IntakeOption(id: 'yes_failed', label: 'Evet, ama çözülmedi'),
        IntakeOption(id: 'unknown', label: 'Bilmiyorum'),
      ],
    ),
    IntakeQuestion(
      id: 'previous_treatment_note',
      label: 'Önceki ilaçlama notu (isteğe bağlı)',
      type: IntakeQuestionType.text,
      required: false,
      placeholder: 'Ne zaman, hangi firma, hangi ürün?',
    ),
    IntakeQuestion(
      id: 'special_conditions',
      label: 'Hassas durumlar',
      type: IntakeQuestionType.multiChoice,
      options: [
        IntakeOption(id: 'pets', label: 'Evcil hayvan var'),
        IntakeOption(id: 'children', label: 'Çocuk var'),
        IntakeOption(id: 'pregnant', label: 'Hamile var'),
        IntakeOption(id: 'elderly_sick', label: 'Yaşlı / hasta birey var'),
        IntakeOption(
          id: 'food_contact',
          label: 'Gıda üretimi / gıda teması var',
        ),
        IntakeOption(id: 'none', label: 'Hiçbiri'),
      ],
    ),
    IntakeQuestion(
      id: 'service_goal',
      label: 'Ne isteniyor?',
      type: IntakeQuestionType.singleChoice,
      options: [
        IntakeOption(
          id: 'price_research',
          label: 'Sadece fiyat araştırması yapıyorum',
        ),
        IntakeOption(id: 'discovery', label: 'Keşif istiyorum'),
        IntakeOption(id: 'treatment', label: 'İlaçlama hizmeti istiyorum'),
        IntakeOption(
          id: 'periodic',
          label: 'Periyodik düzenli hizmet istiyorum',
        ),
      ],
    ),
  ];

  static bool isQuestionVisible({
    required IntakeQuestion question,
    required Map<String, dynamic> answers,
    required String? selectedServiceType,
  }) {
    switch (question.id) {
      case 'pest_type_other':
        return selectedServiceType == 'Diğer';
      case 'property_type_other':
        return answers['property_type'] == 'other';
      case 'affected_areas_other':
        final areas = answers['affected_areas'];
        return areas is List && areas.contains('other');
      case 'previous_treatment_note':
        final prev = answers['previous_treatment'];
        return prev == 'yes_recent' || prev == 'yes_failed';
      default:
        return true;
    }
  }

  static List<IntakeQuestion> visibleQuestions({
    required Map<String, dynamic> answers,
    required String? selectedServiceType,
  }) {
    return questions
        .where(
          (q) => isQuestionVisible(
            question: q,
            answers: answers,
            selectedServiceType: selectedServiceType,
          ),
        )
        .toList();
  }

  static void applyServiceGoalToState({
    required Map<String, dynamic> answers,
    required void Function(String?) setUrgency,
    required void Function(String, dynamic) setAnswer,
  }) {
    answers.remove('physicalDiscoveryRequested');
    answers.remove('recurring_interest');

    final goal = answers['service_goal']?.toString();
    switch (goal) {
      case 'price_research':
        setUrgency('price_research_only');
        break;
      case 'discovery':
        setUrgency('discovery_only');
        setAnswer('physicalDiscoveryRequested', true);
        break;
      case 'periodic':
        setAnswer('recurring_interest', true);
        break;
      case 'treatment':
        break;
      default:
        break;
    }
  }

  /// Clears answers that depend on [questionId] when the parent selection changes.
  static void clearDependentsForAnswerChange({
    required String questionId,
    required Map<String, dynamic> answers,
  }) {
    switch (questionId) {
      case 'property_type':
        if (answers['property_type'] != 'other') {
          answers.remove('property_type_other');
        }
        break;
      case 'affected_areas':
        final areas = answers['affected_areas'];
        if (areas is! List || !areas.contains('other')) {
          answers.remove('affected_areas_other');
        }
        break;
      case 'previous_treatment':
        final prev = answers['previous_treatment'];
        if (prev != 'yes_recent' && prev != 'yes_failed') {
          answers.remove('previous_treatment_note');
        }
        break;
      case 'service_goal':
        answers.remove('physicalDiscoveryRequested');
        answers.remove('recurring_interest');
        break;
      default:
        break;
    }
  }

  static String? labelForQuestionId(String id) {
    for (final q in questions) {
      if (q.id == id) return q.label;
    }
    return null;
  }
}
