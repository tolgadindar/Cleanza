import 'category_marketplace_rules.dart';

class DiscoveryRequirementResult {
  const DiscoveryRequirementResult({
    required this.requiresDiscovery,
    required this.reasonCodes,
  });

  final bool requiresDiscovery;
  final List<String> reasonCodes;
}

/// Central discovery-required evaluation for jobs.
///
/// Keşif kuralları: [CLEANZA_CORE_SPEC.md](../../../CLEANZA_CORE_SPEC.md) — Bölüm 5.
class DiscoveryRequirementService {
  DiscoveryRequirementService._();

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
    final reasons = <String>[];

    if (physicalDiscoveryRequested) {
      reasons.add('physical_discovery_requested');
    }

    if (categoryMetadata != null && categoryMetadata['requiresDiscovery'] == true) {
      reasons.add('category_config');
    }

    if (CategoryMarketplaceRules.requiresDiscoveryForJob(
      categoryId: categoryId,
      categoryName: categoryName,
      serviceId: serviceId,
      serviceName: serviceName,
      categoryMetadata: categoryMetadata,
    )) {
      reasons.add('category_or_service_rule');
    }

    if (answers != null && answers.isNotEmpty) {
      if (_answersNeedMultipleTrades(answers)) {
        reasons.add('multiple_trades_needed');
      }
      if (answers['yerinde_kesif'] == true || answers['on_site_discovery'] == true) {
        reasons.add('customer_selected_on_site_discovery');
      }
      if (answers['demolition'] == true || answers['breaking'] == true) {
        reasons.add('demolition_or_breaking');
      }
    }

    if (areaSqm != null && areaSqm >= 80) {
      reasons.add('large_area');
    }

    if (urgencyType == 'measurement_required') {
      reasons.add('measurement_required');
    }

    return DiscoveryRequirementResult(
      requiresDiscovery: reasons.isNotEmpty,
      reasonCodes: reasons,
    );
  }

  static bool _answersNeedMultipleTrades(Map<String, dynamic> answers) {
    const tradeKeys = [
      'needs_electrical',
      'needs_plumbing',
      'needs_tile',
      'needs_paint',
      'needs_carpentry',
      'needs_masonry',
    ];
    var count = 0;
    for (final key in tradeKeys) {
      if (answers[key] == true) count++;
    }
    return count > 1;
  }
}

/// Alias requested in architecture spec.
DiscoveryRequirementResult isDiscoveryRequired({
  String? categoryId,
  String? categoryName,
  String? serviceId,
  String? serviceName,
  Map<String, dynamic>? categoryMetadata,
  Map<String, dynamic>? answers,
  bool physicalDiscoveryRequested = false,
}) {
  return DiscoveryRequirementService.evaluate(
    categoryId: categoryId,
    categoryName: categoryName,
    serviceId: serviceId,
    serviceName: serviceName,
    categoryMetadata: categoryMetadata,
    answers: answers,
    physicalDiscoveryRequested: physicalDiscoveryRequested,
  );
}
