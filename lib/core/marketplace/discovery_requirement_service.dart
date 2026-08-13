import 'package:flutter/foundation.dart';

import '../services/service_catalog.dart';
import 'category_marketplace_rules.dart';
import 'discovery_flow_constants.dart';

class DiscoveryRequirementResult {
  const DiscoveryRequirementResult({
    required this.requiresDiscovery,
    required this.reasonCodes,
  });

  final bool requiresDiscovery;
  final List<String> reasonCodes;
}

/// Merkezi keşif gereksinimi değerlendirmesi.
///
/// Sıra: 1) servis katalog config 2) müşteri cevapları / evrensel tetikleyiciler
/// 3) legacy string fallback. Ekranlar bağımsız karar vermez.
class DiscoveryRequirementService {
  DiscoveryRequirementService._();

  static const _strongDiscoveryReasons = {
    DiscoveryFlowConstants.reasonTadilat,
    DiscoveryFlowConstants.reasonKompleTadilat,
    DiscoveryFlowConstants.reasonMultiTrade,
    DiscoveryFlowConstants.reasonDemolition,
    DiscoveryFlowConstants.reasonBathroomRenovation,
    DiscoveryFlowConstants.reasonKitchenRenovation,
    DiscoveryFlowConstants.reasonMeasurementRequired,
    DiscoveryFlowConstants.reasonCustomerOnsite,
    DiscoveryFlowConstants.reasonHighUncertainty,
    DiscoveryFlowConstants.reasonCategoryRequires,
    'service_requires_discovery',
    'always_requires_discovery',
    'sequential_work',
    'debris_removal',
    'plumbing_and_electrical',
    'exterior_high_altitude',
    'scaffolding_required',
    'waterproofing_required',
    'major_surface_prep',
    'long_duration_project',
    'team_scale_job',
    'area_above_threshold',
    'multiple_dependent_tasks',
  };

  static DiscoveryRequirementResult evaluate({
    String? categoryId,
    String? categoryName,
    String? serviceId,
    String? serviceName,
    Map<String, dynamic>? categoryMetadata,
    Map<String, dynamic>? answers,
    bool physicalDiscoveryRequested = false,
    String? urgencyType,
    double? areaSqm,
  }) {
    debugPrint(
      'DISCOVERY_REQUIRED_CHECK_STARTED category=$categoryName service=$serviceName',
    );
    final reasons = <String>{};
    final service = ServiceCatalog.resolveOrFallback(
      serviceId: serviceId,
      serviceName: serviceName,
      categoryId: categoryId,
      categoryName: categoryName,
    );
    final mergedAnswers = answers ?? const <String, dynamic>{};
    final flatText = _flattenAnswerText(mergedAnswers);

    // 1) Katalog config
    if (service.alwaysRequiresDiscovery || service.requiresDiscoveryDefault) {
      reasons.add('always_requires_discovery');
      reasons.add('service_requires_discovery');
    }
    if (categoryMetadata != null &&
        categoryMetadata['requiresDiscovery'] == true) {
      reasons.add(DiscoveryFlowConstants.reasonCategoryRequires);
    }
    if (service.measurementRequired) {
      reasons.add(DiscoveryFlowConstants.reasonMeasurementRequired);
    }

    if (service.canRequireDiscovery) {
      final threshold = service.discoverySizeThreshold;
      final resolvedArea = areaSqm ?? _extractArea(mergedAnswers);
      if (threshold != null &&
          resolvedArea != null &&
          resolvedArea >= threshold) {
        reasons.add('area_above_threshold');
        reasons.add(DiscoveryFlowConstants.reasonMeasurementRequired);
      }
      _matchIndicators(
        reasons,
        service.sequentialWorkIndicators,
        mergedAnswers,
        flatText,
        'sequential_work',
      );
      _matchIndicators(
        reasons,
        service.multiTradeIndicators,
        mergedAnswers,
        flatText,
        DiscoveryFlowConstants.reasonMultiTrade,
      );
      _matchIndicators(
        reasons,
        service.highRiskIndicators,
        mergedAnswers,
        flatText,
        DiscoveryFlowConstants.reasonHighUncertainty,
      );
    }

    // 2) Evrensel güçlü tetikleyiciler (cevaplar)
    if (_answersNeedMultipleTrades(mergedAnswers)) {
      reasons.add(DiscoveryFlowConstants.reasonMultiTrade);
    }
    if (_answersIndicateDemolition(mergedAnswers) ||
        flatText.contains('sokum') ||
        flatText.contains('kirma')) {
      reasons.add(DiscoveryFlowConstants.reasonDemolition);
    }
    if (mergedAnswers['needs_hauling'] == true ||
        mergedAnswers['debris_removal'] == true ||
        flatText.contains('moloz')) {
      reasons.add('debris_removal');
    }
    if (_plumbingAndElectrical(mergedAnswers, flatText)) {
      reasons.add('plumbing_and_electrical');
      reasons.add(DiscoveryFlowConstants.reasonMultiTrade);
    }
    if (_exteriorOrScaffolding(mergedAnswers, flatText)) {
      reasons.add('exterior_high_altitude');
      if (flatText.contains('iskele') ||
          flatText.contains('scaffold') ||
          mergedAnswers['scaffolding'] == true ||
          mergedAnswers['lift_required'] == true) {
        reasons.add('scaffolding_required');
      }
    }
    if (mergedAnswers['waterproofing'] == true ||
        mergedAnswers['izolasyon'] == true ||
        flatText.contains('izolasyon') ||
        flatText.contains('su yalitimi')) {
      reasons.add('waterproofing_required');
    }
    if (mergedAnswers['major_surface_prep'] == true ||
        flatText.contains('alci') ||
        flatText.contains('siva') ||
        flatText.contains('sap')) {
      if (service.family == ServiceFamily.paintSurface ||
          service.family == ServiceFamily.tileFloor ||
          flatText.contains('hazirlik')) {
        reasons.add('major_surface_prep');
      }
    }
    if (mergedAnswers['yerinde_kesif'] == true ||
        mergedAnswers['on_site_discovery'] == true ||
        mergedAnswers['discovery_only'] == true ||
        mergedAnswers['preferredDiscovery'] == 'on_site' ||
        physicalDiscoveryRequested) {
      reasons.add(DiscoveryFlowConstants.reasonCustomerOnsite);
    }
    if (mergedAnswers['uncertain_scope'] == true ||
        mergedAnswers['not_sure'] == true ||
        mergedAnswers['kaynagi_belirsiz'] == true ||
        flatText.contains('belirsiz')) {
      reasons.add(DiscoveryFlowConstants.reasonHighUncertainty);
    }
    if (mergedAnswers['long_duration'] == true ||
        flatText.contains('uzun sure') ||
        flatText.contains('haftalar')) {
      reasons.add('long_duration_project');
    }
    if (mergedAnswers['needs_team'] == true ||
        mergedAnswers['team'] == true ||
        mergedAnswers['corporate'] == true ||
        mergedAnswers['post_construction'] == true) {
      reasons.add('team_scale_job');
    }
    if (indicatesSequentialWork(mergedAnswers) ||
        (mergedAnswers['dependent_tasks'] is List &&
            (mergedAnswers['dependent_tasks'] as List).length > 1)) {
      reasons.add('sequential_work');
      reasons.add('multiple_dependent_tasks');
    }
    if (urgencyType == 'measurement_required') {
      reasons.add(DiscoveryFlowConstants.reasonMeasurementRequired);
    }
    final area = areaSqm ?? _extractArea(mergedAnswers);
    if (area != null && area >= 80) {
      reasons.add(DiscoveryFlowConstants.reasonMeasurementRequired);
    }

    // 3) Legacy fallback (yalnızca tadilat / proje aileleri — küçük tadilat hariç)
    final normalizedCategory = CategoryMarketplaceRules.normalizeTr(
      categoryName,
    );
    final normalizedService = CategoryMarketplaceRules.normalizeTr(serviceName);
    final smallRepair = CategoryMarketplaceRules.isDirectSmallRepair(
      categoryId: categoryId,
      categoryName: categoryName,
      serviceId: serviceId,
      serviceName: serviceName,
    );
    if (!smallRepair &&
        (service.family == ServiceFamily.renovationProject ||
            CategoryMarketplaceRules.requiresDiscoveryForCategoryName(
              categoryName,
            ))) {
      reasons.add(DiscoveryFlowConstants.reasonTadilat);
    }
    if (normalizedService.contains('komple') ||
        flatText.contains('komple tesisat') ||
        flatText.contains('tesisat yenileme')) {
      reasons.add(DiscoveryFlowConstants.reasonKompleTadilat);
    }
    if (normalizedService.contains('banyo') &&
        (service.family == ServiceFamily.renovationProject ||
            flatText.contains('tadilat') ||
            flatText.contains('yenileme'))) {
      reasons.add(DiscoveryFlowConstants.reasonBathroomRenovation);
    }
    if (normalizedService.contains('mutfak') &&
        (service.family == ServiceFamily.renovationProject ||
            flatText.contains('tadilat') ||
            flatText.contains('yenileme'))) {
      reasons.add(DiscoveryFlowConstants.reasonKitchenRenovation);
    }
    if (normalizedCategory.contains('cati') ||
        normalizedCategory.contains('teras') ||
        normalizedService.contains('cati') ||
        normalizedService.contains('teras') ||
        normalizedService.contains('izolasyon')) {
      reasons.add('waterproofing_required');
      reasons.add('always_requires_discovery');
    }
    if (CategoryMarketplaceRules.requiresDiscoveryForJob(
      categoryId: categoryId,
      categoryName: categoryName,
      serviceId: serviceId,
      serviceName: serviceName,
      categoryMetadata: categoryMetadata,
    )) {
      reasons.add(DiscoveryFlowConstants.reasonCategoryRequires);
    }

    // canRequireDiscovery=false ise yalnızca müşterinin açık keşif talebi geçerli.
    // category_requires / tadilat string eşleşmesi bu servisleri keşfe zorlamaz.
    if (smallRepair ||
        (!service.canRequireDiscovery &&
            !service.alwaysRequiresDiscovery &&
            !service.requiresDiscoveryDefault)) {
      reasons.removeWhere(
        (r) => r != DiscoveryFlowConstants.reasonCustomerOnsite,
      );
    }

    final strong = reasons.where(_strongDiscoveryReasons.contains).toList();
    // Tanı (diagnostic) tetikleyicileri keşif projesi değildir.
    final diagnosticOnly =
        service.diagnosticEligible &&
        strong.length == 1 &&
        strong.contains(DiscoveryFlowConstants.reasonHighUncertainty) &&
        !service.alwaysRequiresDiscovery &&
        service.directOfferEligible;

    final requiresDiscovery = strong.isNotEmpty && !diagnosticOnly;

    // Tanı yolu: belirsiz arıza + diagnostic eligible → keşif değil.
    final result = DiscoveryRequirementResult(
      requiresDiscovery: requiresDiscovery,
      reasonCodes: requiresDiscovery
          ? strong
          : (diagnosticOnly ? const ['diagnostic_required'] : const <String>[]),
    );
    debugPrint(
      'DISCOVERY_REQUIRED_RESULT requiresDiscovery=${result.requiresDiscovery} '
      'reasons=${result.reasonCodes.join(',')}',
    );
    return result;
  }

  static bool indicatesSequentialWork(Map<String, dynamic>? answers) {
    if (answers == null || answers.isEmpty) return false;
    if (answers['sequential_work'] == true ||
        answers['ordered_phases'] == true ||
        answers['depends_on_previous'] == true) {
      return true;
    }
    final text = _flattenAnswerText(answers);
    return text.contains('sirayla') ||
        text.contains('once ') ||
        text.contains('sonra ') ||
        text.contains('asama');
  }

  static List<String> customerExplanationsFor(List<String> reasonCodes) {
    final out = <String>[];
    for (final code in reasonCodes) {
      final text = switch (code) {
        DiscoveryFlowConstants.reasonMultiTrade ||
        'plumbing_and_electrical' => 'Birden fazla usta kategorisi gerekiyor.',
        'sequential_work' ||
        'multiple_dependent_tasks' => 'İşler belirli sırayla yapılmalı.',
        DiscoveryFlowConstants.reasonDemolition =>
          'Kırma/söküm işi gerekiyor.',
        'debris_removal' => 'Moloz çıkışı ve tahliyesi gerekiyor.',
        DiscoveryFlowConstants.reasonMeasurementRequired =>
          'Yerinde ölçüm gerekiyor.',
        'area_above_threshold' =>
          'Alan büyüklüğü nedeniyle yerinde değerlendirme gerekiyor.',
        'waterproofing_required' ||
        'exterior_high_altitude' ||
        'scaffolding_required' ||
        DiscoveryFlowConstants.reasonHighUncertainty =>
          'Altyapı riski bulunuyor.',
        DiscoveryFlowConstants.reasonBathroomRenovation ||
        DiscoveryFlowConstants.reasonKitchenRenovation ||
        DiscoveryFlowConstants.reasonTadilat ||
        DiscoveryFlowConstants.reasonKompleTadilat ||
        'always_requires_discovery' ||
        'service_requires_discovery' => 'Kapsamlı tadilat / yenileme işi.',
        'major_surface_prep' => 'Major yüzey hazırlığı gerekiyor.',
        'long_duration_project' ||
        'team_scale_job' => 'Uzun süreli veya ekip ölçeğinde iş.',
        DiscoveryFlowConstants.reasonCustomerOnsite =>
          'Yerinde keşif talep edildi.',
        _ => null,
      };
      if (text != null && !out.contains(text)) out.add(text);
    }
    if (out.isEmpty && reasonCodes.isNotEmpty) {
      out.add('Yerinde ölçüm ve iş planı gerektiren kapsamlı bir çalışmadır.');
    }
    return out;
  }

  static void _matchIndicators(
    Set<String> reasons,
    List<String> indicators,
    Map<String, dynamic> answers,
    String flatText,
    String reasonCode,
  ) {
    for (final raw in indicators) {
      final key = CategoryMarketplaceRules.normalizeTr(raw);
      if (key.isEmpty) continue;
      if (answers[raw] == true || answers[key] == true) {
        reasons.add(reasonCode);
        return;
      }
      if (flatText.contains(key)) {
        reasons.add(reasonCode);
        return;
      }
    }
  }

  static double? _extractArea(Map<String, dynamic> answers) {
    final candidates = [
      answers['area_sqm'],
      answers['areaSqm'],
      answers['m2'],
      answers['metrekare'],
      answers['estimatedSize'],
    ];
    for (final c in candidates) {
      if (c is num) return c.toDouble();
      if (c is String) {
        final parsed = double.tryParse(c.replaceAll(',', '.'));
        if (parsed != null) return parsed;
      }
    }
    return null;
  }

  static String _flattenAnswerText(Map<String, dynamic> answers) {
    final buf = StringBuffer();
    void walk(dynamic value) {
      if (value == null) return;
      if (value is Map) {
        for (final e in value.entries) {
          buf.write(' ${e.key} ');
          walk(e.value);
        }
      } else if (value is List) {
        for (final item in value) {
          walk(item);
        }
      } else {
        buf.write(' $value ');
      }
    }

    walk(answers);
    return CategoryMarketplaceRules.normalizeTr(buf.toString());
  }

  static bool _answersNeedMultipleTrades(Map<String, dynamic> answers) {
    var count = 0;
    for (final key in DiscoveryFlowConstants.tradeOptions.keys) {
      if (answers[key] == true) count++;
    }
    final listed = answers['requiredTrades'];
    if (listed is List && listed.length > 1) return true;
    return count > 1;
  }

  static bool _answersIndicateDemolition(Map<String, dynamic> answers) {
    return answers['demolition'] == true ||
        answers['breaking'] == true ||
        answers['needs_hauling'] == true ||
        answers['sokum'] == true;
  }

  static bool _plumbingAndElectrical(
    Map<String, dynamic> answers,
    String flatText,
  ) {
    final hasElec =
        answers['elektrik'] == true ||
        flatText.contains('elektrik') ||
        DiscoveryFlowConstants.tradeOptions.keys.any(
          (k) => k.contains('elektrik') && answers[k] == true,
        );
    final hasPlumb =
        answers['su_tesisati'] == true ||
        answers['tesisat'] == true ||
        flatText.contains('tesisat') ||
        flatText.contains('su ');
    return hasElec && hasPlumb;
  }

  static bool _exteriorOrScaffolding(
    Map<String, dynamic> answers,
    String flatText,
  ) {
    return answers['dis_cephe'] == true ||
        answers['exterior'] == true ||
        answers['yukseklik'] == true ||
        answers['iskele'] == true ||
        answers['scaffolding'] == true ||
        answers['lift_required'] == true ||
        flatText.contains('dis cephe') ||
        flatText.contains('iskele') ||
        flatText.contains('yukseklik');
  }
}

/// Alias for architecture spec.
DiscoveryRequirementResult isDiscoveryRequired({
  String? categoryId,
  String? categoryName,
  String? serviceId,
  String? serviceName,
  Map<String, dynamic>? categoryMetadata,
  Map<String, dynamic>? answers,
  bool physicalDiscoveryRequested = false,
  double? areaSqm,
}) {
  return DiscoveryRequirementService.evaluate(
    categoryId: categoryId,
    categoryName: categoryName,
    serviceId: serviceId,
    serviceName: serviceName,
    categoryMetadata: categoryMetadata,
    answers: answers,
    physicalDiscoveryRequested: physicalDiscoveryRequested,
    areaSqm: areaSqm,
  );
}
