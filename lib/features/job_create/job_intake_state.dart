import '../../core/locality/locality_service.dart';
import '../../core/marketplace/category_marketplace_rules.dart';
import '../../core/trust/trust_validation.dart';
import '../../models/job_card.dart';
import 'job_intake_flow.dart';
import 'models/job_intake_models.dart';
import 'models/job_media_models.dart';
import 'services/job_media_limits.dart';
import 'widgets/intake_summary_row.dart';

class JobIntakeState {
  JobIntakeState({
    required JobIntakeCategoryConfig categoryConfig,
    this.includeCategoryStep = false,
  }) : categoryConfig = categoryConfig {
    steps = JobIntakeFlow.buildSteps(
      config: categoryConfig,
      includeCategoryStep: includeCategoryStep,
    );
  }

  JobIntakeCategoryConfig categoryConfig;
  final bool includeCategoryStep;
  late List<WizardStepDefinition> steps;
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

  String? propertyType;
  String? floor;
  String? elevatorAvailable;
  String? parkingAvailable;
  String? buildingAge;
  String? materialProvidedBy;
  String? invoiceNeeded;

  String description = '';
  String? extraNotes;
  double? budgetMin;
  double? budgetMax;
  List<PendingJobMedia> pendingMedia = [];

  WizardStepDefinition get currentStep => steps[stepIndex];
  int get totalSteps => steps.length;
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
    steps = JobIntakeFlow.buildSteps(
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
        if (selectedServiceType == null || selectedServiceType!.trim().isEmpty) {
          return 'Hizmet türü seçmeden devam edemezsin.';
        }
        return null;
      case WizardStepKind.detailsChunk:
        for (final q in step.questions.where((q) => q.required)) {
          final value = answers[q.id];
          if (value == null || value.toString().trim().isEmpty) {
            return 'Bu bilgi ustanın doğru teklif verebilmesi için zorunlu.';
          }
        }
        return null;
      case WizardStepKind.media:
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
        if (urgency == null) return 'Bu bilgi ustanın doğru teklif verebilmesi için zorunlu.';
        if (preferredDateType == null) {
          return 'Bu bilgi ustanın doğru teklif verebilmesi için zorunlu.';
        }
        if (preferredTimeRange == null) {
          return 'Bu bilgi ustanın doğru teklif verebilmesi için zorunlu.';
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

  String? validateAllStepsExceptSummary() {
    for (final step in steps) {
      if (step.kind == WizardStepKind.summary) continue;
      final error = validateStep(step);
      if (error != null) return error;
    }
    return null;
  }

  String? validateForSubmit() {
    final stepError = validateAllStepsExceptSummary();
    if (stepError != null) return stepError;

    final descriptionError = TrustValidation.validateJobDescription(description);
    if (descriptionError != null) return descriptionError;

    return TrustValidation.validateDetailedJobCreatePayload(
      customerId: 'submit-check',
      category: categoryConfig.label,
      serviceType: selectedServiceType,
      city: city,
      district: district,
      neighborhood: neighborhood,
      fullAddress: fullAddress,
      description: description,
      mediaCount: pendingMedia.length,
    );
  }

  Map<String, dynamic> submitDebugSnapshot() => {
        'category': categoryConfig.label,
        'serviceType': selectedServiceType,
        'city': city,
        'district': district,
        'neighborhood': neighborhood,
        'fullAddressExists': fullAddress != null && fullAddress!.trim().length >= 10,
        'mediaCount': pendingMedia.length,
      };

  static bool isSubmitButtonEnabled({
    required bool isSubmitting,
    required bool isCheckingSubmit,
  }) =>
      !isSubmitting && !isCheckingSubmit;

  Map<String, dynamic> buildSiteConditions() => {
        'floor': floor,
        'elevatorAvailable': elevatorAvailable,
        'parkingAvailable': parkingAvailable,
        if (propertyType != null) 'propertyType': propertyType,
        if (buildingAge != null) 'buildingAge': buildingAge,
        if (addressNote != null && addressNote!.trim().isNotEmpty) 'accessNote': addressNote,
      };

  Map<String, dynamic> buildAnswersPayload() {
    final payload = <String, dynamic>{
      ...answers,
      'serviceType': selectedServiceType,
      'urgency': urgency,
      'preferredDateType': preferredDateType,
      'preferredTimeRange': preferredTimeRange,
    };
    if (materialProvidedBy != null) payload['materialProvidedBy'] = materialProvidedBy;
    if (invoiceNeeded != null) payload['invoiceNeeded'] = invoiceNeeded;
    if (extraNotes != null && extraNotes!.trim().isNotEmpty) {
      payload['extraNotes'] = extraNotes!.trim();
    }
    payload.removeWhere((_, value) => value == null || value.toString().trim().isEmpty);
    return payload;
  }

  String buildTitle() => '${categoryConfig.label} - $selectedServiceType';

  List<IntakeSummaryItem> buildSummaryItems({required bool phoneVerified}) {
    final items = <IntakeSummaryItem>[
      IntakeSummaryItem(label: 'Kategori', value: categoryConfig.label),
      IntakeSummaryItem(
        label: 'Hizmet türü',
        value: selectedServiceType ?? '-',
      ),
    ];

    for (final q in categoryConfig.questions) {
      final raw = answers[q.id];
      if (raw == null || raw.toString().isEmpty) continue;
      items.add(
        IntakeSummaryItem(
          label: q.label,
          value: _labelForAnswer(q, raw),
        ),
      );
    }

    items.addAll([
      IntakeSummaryItem(label: 'Medya', value: '${pendingMedia.length} dosya'),
      IntakeSummaryItem(
        label: 'Konum',
        value: '${neighborhood ?? '-'}, ${district ?? '-'}, ${city ?? '-'}',
      ),
      IntakeSummaryItem(label: 'Kat', value: floor ?? '-'),
      IntakeSummaryItem(label: 'Asansör', value: _labelForId(elevatorAvailable)),
      IntakeSummaryItem(label: 'Park', value: _labelForId(parkingAvailable)),
      IntakeSummaryItem(label: 'Aciliyet', value: _labelForId(urgency)),
      IntakeSummaryItem(label: 'Tarih', value: _labelForId(preferredDateType)),
      IntakeSummaryItem(label: 'Saat', value: _labelForId(preferredTimeRange)),
      IntakeSummaryItem(label: 'Açıklama', value: description.trim()),
      IntakeSummaryItem(
        label: 'Telefon',
        value: phoneVerified ? 'doğrulandı' : 'doğrulanmadı',
      ),
    ]);
    return items;
  }

  List<String> buildSummaryLines({required bool phoneVerified}) {
    return buildSummaryItems(phoneVerified: phoneVerified)
        .map((item) => '${item.label}: ${item.value}')
        .toList(growable: false);
  }

  String _labelForAnswer(IntakeQuestion q, dynamic raw) {
    if (q.type == IntakeQuestionType.singleChoice || q.type == IntakeQuestionType.yesNo) {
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
      'planli': 'Planlı iş',
      'bugun_acil': 'Bugün acil',
      'discovery_only': 'Sadece keşif istiyorum',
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
      categoryId: categoryConfig.id,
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
