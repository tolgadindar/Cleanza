import 'package:flutter/foundation.dart';

import '../../core/locality/locality_service.dart';
import '../../core/marketplace/category_id_registry.dart';
import '../../core/marketplace/category_marketplace_rules.dart';
import '../../core/trust/trust_validation.dart';
import '../../models/job_card.dart';
import '../fixed_prices/fixed_price_order.dart';
import '../products/product_marketplace_models.dart' show formatTry;
import 'job_intake_flow.dart';
import 'models/job_intake_models.dart';
import 'models/job_media_models.dart';
import 'pest_control_intake_schema.dart';
import 'services/job_media_limits.dart';
import 'widgets/intake_scheduling_step.dart';
import 'widgets/intake_summary_row.dart';

class JobIntakeState {
  JobIntakeState({
    required JobIntakeCategoryConfig categoryConfig,
    this.includeCategoryStep = false,
    this.fixedPriceOrder,
  }) : categoryConfig = categoryConfig {
    final order = fixedPriceOrder;
    if (order != null) {
      selectedServiceType = order.title;
      urgency = 'planli';
      city = FixedPriceOrderDraft.city;
      district = order.district;
    }
    rebuildSteps();
  }

  /// Set when the customer orders at an usta's fixed price: the jobs, the
  /// district and the kind of request are settled, only the photo, time and
  /// address are asked.
  final FixedPriceOrderDraft? fixedPriceOrder;

  bool get mediaRequired =>
      fixedPriceOrder != null || categoryConfig.photosRequired;

  JobIntakeCategoryConfig categoryConfig;
  final bool includeCategoryStep;
  List<WizardStepDefinition> steps = const [];
  int stepIndex = 0;

  String? selectedServiceType;
  final Map<String, dynamic> answers = {};

  String? city;
  String? district;
  String? neighborhood;
  String? fullAddress;
  String? addressNote;

  String? urgency;
  String? preferredDateType;
  DateTime? preferredDate;
  String? preferredTimeRange;
  DateTime? alternativeDate;
  String? alternativeTimeRange;

  String? propertyType;
  String? floor;
  String? elevatorAvailable;
  String? parkingAvailable;
  String? buildingAge;
  String? materialProvidedBy;
  String? invoiceNeeded;

  String description = '';
  String? extraNotes;

  /// "Cleanza Halletsin": Cleanza calls providers and quotes the job itself.
  bool cleanzaManaged = false;
  double? budgetMin;
  double? budgetMax;
  List<PendingJobMedia> pendingMedia = [];

  WizardStepDefinition get currentStep => steps[stepIndex];
  int get totalSteps => steps.length;

  /// Weighted progress (0..1) for the progress bar — see
  /// [WizardStepDefinition.weight]. Falls back to the flat stepIndex/total
  /// ratio if, implausibly, every step has zero weight.
  double get progressFraction {
    final totalWeight = steps.fold<int>(0, (sum, s) => sum + s.weight);
    if (totalWeight <= 0) return (stepIndex + 1) / totalSteps;
    final completedWeight = steps
        .take(stepIndex + 1)
        .fold<int>(0, (sum, s) => sum + s.weight);
    return completedWeight / totalWeight;
  }
  bool get isFirstStep => stepIndex == 0;
  bool get isSummaryStep => currentStep.kind == WizardStepKind.summary;

  int get answerCount =>
      answers.length +
      [
        selectedServiceType,
        city,
        district,
        fullAddress,
        urgency,
        floor,
        description,
      ].where((v) => v != null && v.toString().trim().isNotEmpty).length;

  int get serviceTypeOptionCount => categoryConfig.serviceTypes.length;

  void rebuildSteps() {
    steps = fixedPriceOrder != null
        ? JobIntakeFlow.fixedPriceOrderSteps
        : JobIntakeFlow.buildSteps(
            config: categoryConfig,
            includeCategoryStep: includeCategoryStep,
          );
    if (stepIndex >= steps.length) {
      stepIndex = steps.length - 1;
    }
  }

  void setCategory(JobIntakeCategoryConfig config) {
    categoryConfig = config;
    selectedServiceType = null;
    answers.clear();
    rebuildSteps();
  }

  String? validateStep(WizardStepDefinition step) {
    switch (step.kind) {
      case WizardStepKind.category:
        if (categoryConfig.label.trim().isEmpty) {
          return 'Hizmet kategorisi seçmeden devam edemezsin.';
        }
        return null;
      case WizardStepKind.serviceType:
        if (selectedServiceType == null ||
            selectedServiceType!.trim().isEmpty) {
          return 'Hizmet türü seçmeden devam edemezsin.';
        }
        if (categoryConfig.id == PestControlIntakeSchema.categoryId &&
            selectedServiceType == 'Diğer') {
          final other = answers['pest_type_other'];
          if (other == null || other.toString().trim().isEmpty) {
            return 'Haşere türünü yazmadan devam edemezsin.';
          }
        }
        return null;
      case WizardStepKind.detailsChunk:
        for (final q in visibleQuestionsForStep(
          step,
        ).where((q) => q.required)) {
          final value = answers[q.id];
          if (value == null) {
            return 'Bu bilgi ustanın doğru teklif verebilmesi için zorunlu.';
          }
          if (value is List && value.isEmpty) {
            return 'Bu bilgi ustanın doğru teklif verebilmesi için zorunlu.';
          }
          if (value.toString().trim().isEmpty) {
            return 'Bu bilgi ustanın doğru teklif verebilmesi için zorunlu.';
          }
        }
        return null;
      case WizardStepKind.media:
        if (!mediaRequired) return null;
        if (pendingMedia.isEmpty) {
          return 'Ustanın doğru teklif verebilmesi için en az 1 fotoğraf veya video eklemelisin.';
        }
        if (pendingMedia.length > JobMediaLimits.maxFiles) {
          return 'En fazla ${JobMediaLimits.maxFiles} fotoğraf veya video yükleyebilirsin.';
        }
        return null;
      case WizardStepKind.locationAddress:
        final localityError = LocalityService.validate(
          city: city,
          district: district,
          neighborhood: neighborhood,
        );
        if (localityError != null) return localityError;
        if (fullAddress == null || fullAddress!.trim().length < 10) {
          return 'Lütfen açık adres girin.';
        }
        final order = fixedPriceOrder;
        if (order != null &&
            (city?.trim() != FixedPriceOrderDraft.city ||
                district?.trim() != order.district)) {
          return 'Bu fiyat ${order.district} ilçesi için. Başka bir ilçe için '
              'sipariş ekranına dönüp ilçeyi değiştir.';
        }
        return null;
      case WizardStepKind.locationSite:
        if (floor == null || floor!.trim().isEmpty) {
          return 'Bu bilgi ustanın doğru teklif verebilmesi için zorunlu.';
        }
        if (elevatorAvailable == null) {
          return 'Bu bilgi ustanın doğru teklif verebilmesi için zorunlu.';
        }
        if (parkingAvailable == null) {
          return 'Bu bilgi ustanın doğru teklif verebilmesi için zorunlu.';
        }
        return null;
      case WizardStepKind.scheduling:
        if (urgency == null) {
          return 'Bu bilgi ustanın doğru teklif verebilmesi için zorunlu.';
        }
        if (urgency == 'price_research_only') return null;
        if (urgency == 'planli') {
          if (preferredDateType == null) {
            return 'Planlı iş için tarih tercihi seçmelisin.';
          }
          if (preferredDateType == 'pick_date' && preferredDate == null) {
            return 'Planlı iş için takvimden tarih seçmelisin.';
          }
        }
        if (preferredTimeRange == null) {
          return 'Tercih ettiğin saat aralığını seçmelisin.';
        }
        return null;
      case WizardStepKind.description:
        if (description.trim().length < 30) {
          return 'İş açıklaması çok kısa veya geçersiz.';
        }
        return null;
      case WizardStepKind.summary:
        return null;
    }
  }

  /// Where the form opens when the service is already picked. A question step
  /// is passed over only when it has been answered: the home page knows the
  /// service but asks nothing, and a skipped required question made the last
  /// step refuse the whole request.
  int firstStepAfterKnownAnswers() {
    final index = steps.indexWhere((step) {
      switch (step.kind) {
        case WizardStepKind.category:
          return false;
        case WizardStepKind.serviceType:
          return validateStep(step) != null;
        case WizardStepKind.detailsChunk:
          return answers.isEmpty || validateStep(step) != null;
        default:
          return true;
      }
    });
    return index < 0 ? 0 : index;
  }

  String? validateAllStepsExceptSummary() {
    for (final step in steps) {
      if (step.kind == WizardStepKind.summary) continue;
      if (isPriceResearchOnly &&
          (step.kind == WizardStepKind.media ||
              step.kind == WizardStepKind.locationSite)) {
        continue;
      }
      final error = validateStep(step);
      if (error != null) return error;
    }
    return null;
  }

  static const _descriptionSkipLabels = {
    // Only on an order. The server writes that text itself; an usta's name must
    // not be read as part of it ("Test U." was refused as a made-up request).
    'Usta',
    'Ödeyeceğiniz toplam',
    'Kategori',
    'Hizmet türü',
    'Haşere türü',
    'Medya',
    'Konum',
    'Kat',
    'Asansör',
    'Park',
    'Talep türü',
    'Tarih',
    'Saat aralığı',
    'Alternatif tarih',
    'Alternatif saat',
    'Açıklama',
    'Telefon',
    'Adres gizliliği',
  };

  /// The wizard no longer has a free-text description step (funnel
  /// simplification, 2026-10-03). When the customer wrote nothing, derive a
  /// readable description from the category, service type and the answered
  /// questions so providers and the backend (min length) still get one.
  void ensureDescription() {
    if (description.trim().length >= 30) return;
    final parts = <String>['${categoryConfig.label} - ${selectedServiceType ?? ''} talebi.'];
    // Question labels carry UI hints ("(birden fazla seçebilirsin)") and a
    // trailing "?" — strip them so the text reads naturally to providers.
    String clean(String label) => label
        .replaceAll(RegExp(r'\s*\([^)]*\)'), '')
        .replaceAll(RegExp(r'[?:\s]+$'), '')
        .trim();
    for (final item in buildSummaryItems(phoneVerified: false)) {
      if (_descriptionSkipLabels.contains(item.label)) continue;
      parts.add('${clean(item.label)}: ${item.value}.');
    }
    var text = parts.join(' ').trim();
    if (text.length < 30) {
      text = '$text Ayrıntılar usta ile görüşülecek.';
    }
    description = text;
  }

  String? validateForSubmit() {
    ensureDescription();
    final stepError = validateAllStepsExceptSummary();
    if (stepError != null) return stepError;

    final descriptionError = TrustValidation.validateJobDescription(
      description,
    );
    if (descriptionError != null) return descriptionError;

    if (isPriceResearchOnly) {
      return TrustValidation.validatePriceResearchPayload(
        category: categoryConfig.label,
        serviceType: selectedServiceType,
        city: city,
        district: district,
        neighborhood: neighborhood,
        description: description,
      );
    }

    return TrustValidation.validateDetailedJobCreatePayload(
      customerId: 'submit-check',
      category: categoryConfig.label,
      serviceType: selectedServiceType,
      city: city,
      district: district,
      neighborhood: neighborhood,
      fullAddress: fullAddress,
      description: description,
      // Yalnızca kategori adım seviyesinde fotoğraf zorunlu kılıyorsa
      // (categoryConfig.photosRequired) gönderimde de zorunlu tutulur —
      // aksi halde adım ekranı 0 fotoğrafla geçişe izin verirken gönderim
      // her zaman reddediyordu (Temizlik gibi kategorilerde tutarsızlık).
      mediaCount: mediaRequired ? pendingMedia.length : null,
    );
  }

  Map<String, dynamic> submitDebugSnapshot() => {
    'category': categoryConfig.label,
    'serviceType': selectedServiceType,
    'city': city,
    'district': district,
    'neighborhood': neighborhood,
    'fullAddressExists':
        fullAddress != null && fullAddress!.trim().length >= 10,
    'mediaCount': pendingMedia.length,
  };

  static bool isSubmitButtonEnabled({
    required bool isSubmitting,
    required bool isCheckingSubmit,
  }) => !isSubmitting && !isCheckingSubmit;

  Map<String, dynamic> buildSiteConditions() => {
    'floor': floor,
    'elevatorAvailable': elevatorAvailable,
    'parkingAvailable': parkingAvailable,
    if (propertyType != null) 'propertyType': propertyType,
    if (buildingAge != null) 'buildingAge': buildingAge,
    if (addressNote != null && addressNote!.trim().isNotEmpty)
      'accessNote': addressNote,
  };

  bool get isPriceResearchOnly => urgency == 'price_research_only';

  bool get isDiscoveryOnly => urgency == 'discovery_only';

  bool get physicalDiscoveryRequested =>
      isDiscoveryOnly ||
      answers['site_visit_needed'] == 'yes' ||
      answers['service_goal'] == 'discovery';

  /// Müşteri "Keşif gerekli mi?" sorusuna açıkça "Hayır" dedi mi?
  /// Salt okunur bir bayrak — keşif kararını etkilemez, yalnızca onay
  /// ekranında sistem yine de keşif zorunlu kılarsa bunu açıkça
  /// belirtebilmek için kullanılır.
  bool get customerDeclinedDiscovery => answers['site_visit_needed'] == 'no';

  bool get isPestControl =>
      categoryConfig.id == PestControlIntakeSchema.categoryId;

  List<IntakeQuestion> visibleQuestionsForStep(WizardStepDefinition step) {
    if (!isPestControl) return step.questions;
    return step.questions
        .where(
          (q) => PestControlIntakeSchema.isQuestionVisible(
            question: q,
            answers: answers,
            selectedServiceType: selectedServiceType,
          ),
        )
        .toList();
  }

  /// Commits a wizard answer into canonical state. Returns false when unchanged.
  bool commitAnswer(String questionId, dynamic value) {
    if (_valuesEqual(answers[questionId], value)) {
      return false;
    }

    answers[questionId] = value;
    if (questionId == 'property_type') {
      propertyType = value?.toString();
    }

    if (isPestControl) {
      PestControlIntakeSchema.clearDependentsForAnswerChange(
        questionId: questionId,
        answers: answers,
      );
      if (questionId == 'service_goal') {
        PestControlIntakeSchema.applyServiceGoalToState(
          answers: answers,
          setUrgency: (u) => urgency = u,
          setAnswer: (k, v) => answers[k] = v,
        );
      }
    }

    if (kDebugMode) {
      debugPrint('WIZARD_SELECTION_COMMITTED q=$questionId');
    }
    return true;
  }

  void onAnswerChanged(String questionId, dynamic value) {
    commitAnswer(questionId, value);
  }

  bool commitServiceType(String? value) {
    if (selectedServiceType == value) {
      return false;
    }
    selectedServiceType = value;
    if (value != 'Diğer') {
      answers.remove('pest_type_other');
    }
    if (kDebugMode) {
      debugPrint('WIZARD_SELECTION_COMMITTED q=serviceType');
    }
    return true;
  }

  static bool _valuesEqual(dynamic a, dynamic b) {
    if (identical(a, b)) return true;
    if (a is List && b is List) {
      if (a.length != b.length) return false;
      for (var i = 0; i < a.length; i++) {
        if (a[i] != b[i]) return false;
      }
      return true;
    }
    return a == b;
  }

  String get canonicalCategoryId =>
      CategoryIdRegistry.canonicalKey(categoryConfig.id);

  Map<String, dynamic> buildAnswersPayload() {
    final payload = <String, dynamic>{
      ...answers,
      'serviceType': selectedServiceType,
      'urgency': urgency,
      'requestIntent': urgency ?? answers['service_goal'],
      'preferredDateType': preferredDateType,
      'preferredTimeRange': preferredTimeRange,
    };
    if (isPestControl) {
      payload['pest_type'] = selectedServiceType == 'Diğer'
          ? answers['pest_type_other']
          : selectedServiceType;
    }
    if (preferredDate != null) {
      payload['preferredDate'] = preferredDate!.toIso8601String();
    }
    if (alternativeDate != null) {
      payload['alternativeDate'] = alternativeDate!.toIso8601String();
    }
    if (alternativeTimeRange != null) {
      payload['alternativeTimeRange'] = alternativeTimeRange;
    }
    if (materialProvidedBy != null)
      payload['materialProvidedBy'] = materialProvidedBy;
    if (invoiceNeeded != null) payload['invoiceNeeded'] = invoiceNeeded;
    if (physicalDiscoveryRequested) {
      payload['physicalDiscoveryRequested'] = true;
    }
    if (extraNotes != null && extraNotes!.trim().isNotEmpty) {
      payload['extraNotes'] = extraNotes!.trim();
    }
    payload.removeWhere(
      (_, value) => value == null || value.toString().trim().isEmpty,
    );
    return payload;
  }

  String buildTitle() => '${categoryConfig.label} - $selectedServiceType';

  List<IntakeSummaryItem> buildSummaryItems({required bool phoneVerified}) {
    if (isPestControl) {
      return _buildPestSummaryItems(phoneVerified: phoneVerified);
    }

    final order = fixedPriceOrder;
    final items = <IntakeSummaryItem>[
      if (order != null) ...[
        IntakeSummaryItem(label: 'Usta', value: order.providerName),
        IntakeSummaryItem(label: 'İşler', value: order.title),
        for (final line in order.answerLines.entries)
          IntakeSummaryItem(label: line.key, value: line.value),
        IntakeSummaryItem(
          label: 'Ödeyeceğiniz toplam',
          value: formatTry(order.total),
        ),
      ] else ...[
        IntakeSummaryItem(label: 'Kategori', value: categoryConfig.label),
        IntakeSummaryItem(
          label: 'Hizmet türü',
          value: selectedServiceType ?? '-',
        ),
      ],
    ];

    for (final q in categoryConfig.questions) {
      final raw = answers[q.id];
      if (raw == null || raw.toString().isEmpty) continue;
      items.add(
        IntakeSummaryItem(label: q.label, value: _labelForAnswer(q, raw)),
      );
    }

    items.addAll([
      IntakeSummaryItem(label: 'Medya', value: '${pendingMedia.length} dosya'),
      IntakeSummaryItem(
        label: 'Konum',
        value: '${neighborhood ?? '-'}, ${district ?? '-'}, ${city ?? '-'}',
      ),
      IntakeSummaryItem(label: 'Kat', value: floor ?? '-'),
      IntakeSummaryItem(
        label: 'Asansör',
        value: _labelForId(elevatorAvailable, options: _elevatorOptions),
      ),
      IntakeSummaryItem(
        label: 'Park',
        value: _labelForId(parkingAvailable, options: _parkingOptions),
      ),
      if (order == null)
        IntakeSummaryItem(
          label: 'Talep türü',
          value: IntakeSchedulingLabels.urgencyLabel(urgency),
        ),
      if (urgency == 'planli' && preferredDateType != null)
        IntakeSummaryItem(
          label: 'Tarih',
          value: preferredDateType == 'pick_date' && preferredDate != null
              ? '${IntakeSchedulingLabels.dateLabel(preferredDateType)} (${_formatDate(preferredDate!)})'
              : IntakeSchedulingLabels.dateLabel(preferredDateType),
        ),
      if (preferredTimeRange != null)
        IntakeSummaryItem(
          label: 'Saat aralığı',
          value: IntakeSchedulingLabels.timeLabel(preferredTimeRange),
        ),
      if (alternativeDate != null)
        IntakeSummaryItem(
          label: 'Alternatif tarih',
          value: _formatDate(alternativeDate!),
        ),
      if (alternativeTimeRange != null)
        IntakeSummaryItem(
          label: 'Alternatif saat',
          value: IntakeSchedulingLabels.timeLabel(alternativeTimeRange),
        ),
      if (order == null)
        IntakeSummaryItem(label: 'Açıklama', value: description.trim()),
      IntakeSummaryItem(
        label: 'Telefon',
        value: phoneVerified ? 'Doğrulandı' : 'Doğrulanmadı',
      ),
      const IntakeSummaryItem(
        label: 'Adres gizliliği',
        value: 'Tam adres ödeme/kabul sonrası paylaşılır',
      ),
    ]);
    return items
        .where((item) => item.value.trim().isNotEmpty && item.value != '-')
        .toList();
  }

  static const _elevatorOptions = [
    IntakeOption(id: 'yes', label: 'Var'),
    IntakeOption(id: 'no', label: 'Yok'),
    IntakeOption(id: 'ground', label: 'Giriş kat'),
  ];

  static const _parkingOptions = [
    IntakeOption(id: 'front', label: 'Kapı önü var'),
    IntakeOption(id: 'street', label: 'Yakında var'),
    IntakeOption(id: 'hard', label: 'Park zor'),
    IntakeOption(id: 'lot', label: 'Otopark var'),
  ];

  List<IntakeSummaryItem> _buildPestSummaryItems({
    required bool phoneVerified,
  }) {
    String pestTypeLabel() {
      if (selectedServiceType == 'Diğer') {
        return answers['pest_type_other']?.toString() ?? 'Diğer';
      }
      return selectedServiceType ?? '-';
    }

    IntakeQuestion? questionById(String id) {
      for (final q in PestControlIntakeSchema.questions) {
        if (q.id == id) return q;
      }
      return null;
    }

    String? answerLabel(String id) {
      final q = questionById(id);
      final raw = answers[id];
      if (q == null || raw == null || raw.toString().isEmpty) return null;
      return _labelForAnswer(q, raw);
    }

    final items = <IntakeSummaryItem>[
      IntakeSummaryItem(label: 'Kategori', value: categoryConfig.label),
      IntakeSummaryItem(label: 'Haşere türü', value: pestTypeLabel()),
      if (answerLabel('property_type') != null)
        IntakeSummaryItem(
          label: 'Mekân türü',
          value: answerLabel('property_type')!,
        ),
      if (answerLabel('affected_areas') != null)
        IntakeSummaryItem(
          label: 'Etkilenen alanlar',
          value: answerLabel('affected_areas')!,
        ),
      if (answers['area_size_m2'] != null)
        IntakeSummaryItem(
          label: 'Alan büyüklüğü',
          value: '${answers['area_size_m2']} m²',
        ),
      if (answers['room_count'] != null &&
          answers['room_count'].toString().trim().isNotEmpty)
        IntakeSummaryItem(
          label: 'Oda sayısı',
          value: answers['room_count'].toString(),
        ),
      if (answerLabel('infestation_level') != null)
        IntakeSummaryItem(
          label: 'Yoğunluk',
          value: answerLabel('infestation_level')!,
        ),
      if (answerLabel('infestation_duration') != null)
        IntakeSummaryItem(
          label: 'Ne zamandır var',
          value: answerLabel('infestation_duration')!,
        ),
      if (answerLabel('previous_treatment') != null)
        IntakeSummaryItem(
          label: 'Önceki ilaçlama',
          value: answerLabel('previous_treatment')!,
        ),
      if (answers['previous_treatment_note'] != null &&
          answers['previous_treatment_note'].toString().trim().isNotEmpty)
        IntakeSummaryItem(
          label: 'Önceki ilaçlama notu',
          value: answers['previous_treatment_note'].toString(),
        ),
      if (answerLabel('special_conditions') != null)
        IntakeSummaryItem(
          label: 'Hassas durumlar',
          value: answerLabel('special_conditions')!,
        ),
      if (answerLabel('service_goal') != null)
        IntakeSummaryItem(
          label: 'Hizmet amacı',
          value: answerLabel('service_goal')!,
        ),
      if (answers['recurring_interest'] == true)
        const IntakeSummaryItem(
          label: 'Periyodik hizmet',
          value: 'Düzenli hizmet ilgisi belirtildi',
        ),
      IntakeSummaryItem(label: 'Tarih / saat', value: _pestScheduleSummary()),
      IntakeSummaryItem(label: 'Medya', value: '${pendingMedia.length} dosya'),
      IntakeSummaryItem(label: 'Açıklama', value: description.trim()),
      IntakeSummaryItem(
        label: 'Konum',
        value: '${neighborhood ?? '-'}, ${district ?? '-'}, ${city ?? '-'}',
      ),
      IntakeSummaryItem(
        label: 'Telefon doğrulama',
        value: phoneVerified ? 'Doğrulandı' : 'Doğrulanmadı',
      ),
      const IntakeSummaryItem(
        label: 'Adres gizliliği',
        value: 'Tam adres ödeme/kabul sonrası paylaşılır',
      ),
    ];
    return items
        .where((item) => item.value.trim().isNotEmpty && item.value != '-')
        .toList();
  }

  String _pestScheduleSummary() {
    final parts = <String>[];
    final urgencyLabel = IntakeSchedulingLabels.urgencyLabel(urgency);
    if (urgencyLabel.isNotEmpty) parts.add(urgencyLabel);
    if (urgency == 'planli' && preferredDateType != null) {
      if (preferredDateType == 'pick_date' && preferredDate != null) {
        parts.add(
          '${IntakeSchedulingLabels.dateLabel(preferredDateType)} (${_formatDate(preferredDate!)})',
        );
      } else {
        parts.add(IntakeSchedulingLabels.dateLabel(preferredDateType));
      }
    }
    if (preferredTimeRange != null) {
      parts.add(IntakeSchedulingLabels.timeLabel(preferredTimeRange));
    }
    return parts.isEmpty ? '-' : parts.join(' · ');
  }

  String _formatDate(DateTime date) {
    final d = date.day.toString().padLeft(2, '0');
    final m = date.month.toString().padLeft(2, '0');
    return '$d.$m.${date.year}';
  }

  List<String> buildSummaryLines({required bool phoneVerified}) {
    return buildSummaryItems(
      phoneVerified: phoneVerified,
    ).map((item) => '${item.label}: ${item.value}').toList(growable: false);
  }

  String _labelForAnswer(IntakeQuestion q, dynamic raw) {
    if (q.type == IntakeQuestionType.multiChoice && raw is List) {
      return raw
          .map((id) => _labelForId(id.toString(), options: q.options))
          .join(', ');
    }
    if (q.type == IntakeQuestionType.singleChoice ||
        q.type == IntakeQuestionType.yesNo) {
      return _labelForId(raw.toString(), options: q.options);
    }
    return raw.toString();
  }

  String _labelForId(String? id, {List<IntakeOption> options = const []}) {
    if (id == null) return '-';
    for (final opt in options) {
      if (opt.id == id) return opt.label;
    }
    const common = {
      'yes': 'Evet',
      'no': 'Hayır',
      'planli': 'Planlı İş',
      'bugun_acil': 'Bugün Acil',
      'discovery_only': 'Sadece Keşif İstiyorum',
      'price_research_only': 'Sadece Fiyat Araştırması',
      'asap': 'En kısa zamanda',
      'today': 'Bugün',
      'tomorrow': 'Yarın',
      'this_week': 'Bu hafta',
      'pick_date': 'Tarih seç',
      'morning': 'Sabah',
      'noon': 'Öğlen',
      'evening': 'Akşam',
      'any_time': 'Fark etmez',
      'provider': 'Usta getirsin',
      'customer': 'Müşteri temin etti',
      'unsure': 'Emin değilim',
      'front': 'Kapı önü var',
      'street': 'Yakında var',
      'hard': 'Park zor',
      'lot': 'Otopark var',
      'ground': 'Giriş kat',
    };
    return common[id] ?? id;
  }

  JobUrgency resolveJobUrgency() {
    switch (urgency) {
      case 'bugun_acil':
        return JobUrgency.bugun;
      case 'discovery_only':
        return JobUrgency.planli;
      default:
        return JobUrgency.planli;
    }
  }

  JobPriority resolvePriority() =>
      urgency == 'bugun_acil' ? JobPriority.urgent : JobPriority.normal;

  /// Text/selection snapshot for `JobDraftStorageService` — deliberately
  /// excludes `pendingMedia` bytes (see `job_draft_media_store.dart`, saved
  /// separately keyed by `PendingJobMedia.id`). Only the metadata needed to
  /// re-fetch those bytes and rebuild the `PendingJobMedia` list is kept
  /// here (`mediaRefs`).
  Map<String, dynamic> toDraftJson() => {
    'version': 1,
    'categoryName': categoryConfig.label,
    'savedAt': DateTime.now().toIso8601String(),
    'stepIndex': stepIndex,
    'selectedServiceType': selectedServiceType,
    'answers': answers,
    'city': city,
    'district': district,
    'neighborhood': neighborhood,
    'fullAddress': fullAddress,
    'addressNote': addressNote,
    'urgency': urgency,
    'preferredDateType': preferredDateType,
    'preferredDate': preferredDate?.toIso8601String(),
    'preferredTimeRange': preferredTimeRange,
    'alternativeDate': alternativeDate?.toIso8601String(),
    'alternativeTimeRange': alternativeTimeRange,
    'propertyType': propertyType,
    'floor': floor,
    'elevatorAvailable': elevatorAvailable,
    'parkingAvailable': parkingAvailable,
    'buildingAge': buildingAge,
    'materialProvidedBy': materialProvidedBy,
    'invoiceNeeded': invoiceNeeded,
    'description': description,
    'extraNotes': extraNotes,
    'cleanzaManaged': cleanzaManaged,
    'budgetMin': budgetMin,
    'budgetMax': budgetMax,
    'mediaRefs': pendingMedia
        .map(
          (m) => {
            'id': m.id,
            'name': m.name,
            'isVideo': m.isVideo,
            'contentType': m.contentType,
            'knownByteSize': m.knownByteSize,
            'capturedAt': m.capturedAt?.toIso8601String(),
          },
        )
        .toList(),
  };

  /// Restores every field this class owns from a draft previously produced
  /// by [toDraftJson]. Caller is responsible for matching `categoryName`
  /// beforehand (see `JobDraftStorageService.read`) and for rebuilding
  /// `pendingMedia` from the restored `mediaRefs` once the corresponding
  /// bytes are fetched from `JobDraftMediaStore` (async, done by the wizard
  /// screen — this method only restores the metadata list as a placeholder
  /// with empty bytes, immediately overwritten by the caller).
  void applyDraftJson(Map<String, dynamic> json) {
    stepIndex = (json['stepIndex'] as num?)?.toInt() ?? 0;
    selectedServiceType = json['selectedServiceType'] as String?;
    final restoredAnswers = json['answers'];
    if (restoredAnswers is Map) {
      answers
        ..clear()
        ..addAll(Map<String, dynamic>.from(restoredAnswers));
    }
    city = json['city'] as String?;
    district = json['district'] as String?;
    neighborhood = json['neighborhood'] as String?;
    fullAddress = json['fullAddress'] as String?;
    addressNote = json['addressNote'] as String?;
    urgency = json['urgency'] as String?;
    preferredDateType = json['preferredDateType'] as String?;
    preferredDate = _parseDate(json['preferredDate']);
    preferredTimeRange = json['preferredTimeRange'] as String?;
    alternativeDate = _parseDate(json['alternativeDate']);
    alternativeTimeRange = json['alternativeTimeRange'] as String?;
    propertyType = json['propertyType'] as String?;
    floor = json['floor'] as String?;
    elevatorAvailable = json['elevatorAvailable'] as String?;
    parkingAvailable = json['parkingAvailable'] as String?;
    buildingAge = json['buildingAge'] as String?;
    materialProvidedBy = json['materialProvidedBy'] as String?;
    invoiceNeeded = json['invoiceNeeded'] as String?;
    description = json['description'] as String? ?? '';
    extraNotes = json['extraNotes'] as String?;
    cleanzaManaged = json['cleanzaManaged'] == true;
    budgetMin = (json['budgetMin'] as num?)?.toDouble();
    budgetMax = (json['budgetMax'] as num?)?.toDouble();
    if (stepIndex >= steps.length) stepIndex = steps.length - 1;
    if (stepIndex < 0) stepIndex = 0;
  }

  static DateTime? _parseDate(Object? value) {
    if (value is! String || value.isEmpty) return null;
    return DateTime.tryParse(value);
  }

  /// The `mediaRefs` metadata list from a draft JSON — used by the wizard
  /// screen to know which media ids to fetch bytes for.
  static List<Map<String, dynamic>> draftMediaRefs(Map<String, dynamic> json) {
    final raw = json['mediaRefs'];
    if (raw is! List) return const [];
    return raw.whereType<Map>().map(Map<String, dynamic>.from).toList();
  }

  JobCard toJobCard({
    required String jobId,
    required String customerId,
    required String? customerName,
    required String? customerPhone,
    List<Map<String, dynamic>>? uploadedMedia,
  }) {
    final media = uploadedMedia ?? const <Map<String, dynamic>>[];
    final imageUrls = media
        .where((m) => m['type'] == 'image')
        .map((m) => m['url'] as String)
        .toList();
    final resolvedCity = city?.trim() ?? '';
    final resolvedDistrict = district?.trim() ?? '';
    final publicLocation = JobCard.formatJobLocationParts(
      city: resolvedCity,
      district: resolvedDistrict,
      neighborhood: neighborhood,
    );

    return JobCard(
      id: jobId,
      customerId: customerId,
      customerName: customerName,
      title: buildTitle(),
      description: description.trim(),
      category: categoryConfig.label,
      categoryId: canonicalCategoryId,
      categoryName: categoryConfig.label,
      serviceName: selectedServiceType,
      serviceId: CategoryMarketplaceRules.deriveServiceId(selectedServiceType),
      serviceType: selectedServiceType,
      subCategory: selectedServiceType,
      city: city,
      district: district,
      neighborhood: neighborhood,
      fullAddress: fullAddress,
      addressNote: addressNote,
      location: publicLocation,
      publicLocationText: publicLocation,
      customerPhone: customerPhone,
      urgency: resolveJobUrgency(),
      priority: resolvePriority(),
      preferredDateType: preferredDateType,
      preferredTimeRange: preferredTimeRange,
      propertyType: propertyType,
      floor: floor,
      elevatorAvailable: elevatorAvailable,
      parkingAvailable: parkingAvailable,
      buildingAge: buildingAge,
      materialProvidedBy: materialProvidedBy,
      invoiceNeeded: invoiceNeeded,
      siteAccessType: propertyType,
      photosRequiredStatus: media.isNotEmpty ? 'completed' : 'required',
      answers: buildAnswersPayload(),
      siteConditions: buildSiteConditions(),
      discoveryData: buildAnswersPayload(),
      budgetMin: budgetMin,
      budgetMax: budgetMax,
      scheduledDate: preferredDate,
      imageUrls: imageUrls.isEmpty ? null : imageUrls,
      media: media.isEmpty ? null : media,
      mediaCount: media.isEmpty ? null : media.length,
      hasMedia: media.isNotEmpty,
      customerNote: extraNotes,
      createdAt: DateTime.now(),
      status: JobStatus.pending,
      paymentStatus: PaymentStatus.odemeAlinmadi,
      offerStatus: JobOfferStatus.waitingOffers,
      addressHiddenUntilPayment: true,
    );
  }
}
