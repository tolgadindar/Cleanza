import 'package:flutter/foundation.dart';

import '../pricing/discovery_pricing.dart';
import '../services/master_category_catalog.dart';
import '../services/service_catalog.dart';
import '../services/service_routing_engine.dart';
import 'category_marketplace_rules.dart';
import 'discovery_flow_constants.dart';
import 'discovery_requirement_service.dart';
import 'project_title_resolver.dart';
import 'request_type.dart';

/// Merkezi iş akışı kararı — ekranlar bağımsız karar vermez.
class JobFlowDecision {
  const JobFlowDecision({
    required this.requestType,
    required this.fulfillmentModel,
    required this.requiresDiscovery,
    required this.discoveryType,
    required this.requiresProject,
    required this.requiresDiagnostic,
    required this.requiresSequentialWork,
    required this.requiresMultipleTrades,
    required this.measurementRequired,
    required this.requiresTeamCapability,
    required this.teamEligible,
    required this.directProviderEligible,
    required this.discoveryTier,
    required this.reasonCodes,
    required this.customerExplanation,
    required this.decisionVersion,
    this.suggestedProjectTitle,
    this.routing = const {},
    this.decidedAt,
  });

  final RequestType requestType;
  final String fulfillmentModel;
  final bool requiresDiscovery;
  final DiscoveryType discoveryType;
  final bool requiresProject;
  final bool requiresDiagnostic;
  final bool requiresSequentialWork;
  final bool requiresMultipleTrades;
  final bool measurementRequired;
  final bool requiresTeamCapability;
  final bool teamEligible;
  final bool directProviderEligible;
  final String? discoveryTier;
  final List<String> reasonCodes;
  final List<String> customerExplanation;
  final String decisionVersion;
  final String? suggestedProjectTitle;
  final Map<String, dynamic> routing;
  final DateTime? decidedAt;

  static const decisionVersionValue = 'job_flow_v2';

  Map<String, dynamic> toRoutingDecisionMap() => {
    'requestType': requestType.key,
    'fulfillmentModel': fulfillmentModel,
    'requiresDiscovery': requiresDiscovery,
    'discoveryType': discoveryType.key,
    'requiresProject': requiresProject,
    'requiresDiagnostic': requiresDiagnostic,
    'requiresSequentialWork': requiresSequentialWork,
    'requiresMultipleTrades': requiresMultipleTrades,
    'measurementRequired': measurementRequired,
    'requiresTeamCapability': requiresTeamCapability,
    'teamEligible': teamEligible,
    'directProviderEligible': directProviderEligible,
    'discoveryTier': discoveryTier,
    'reasonCodes': reasonCodes,
    'customerExplanation': customerExplanation,
    'suggestedProjectTitle': suggestedProjectTitle,
    'decidedAt': (decidedAt ?? DateTime.now()).toIso8601String(),
    'decisionVersion': decisionVersion,
    ...routing,
  };
}

/// Kategori + alt hizmet + müşteri cevaplarından keşif / proje / yürütme kararı.
class JobFlowDecisionService {
  JobFlowDecisionService._();

  static JobFlowDecision resolve({
    String? categoryId,
    String? categoryName,
    String? serviceId,
    String? serviceName,
    String? subServiceId,
    Map<String, dynamic>? answers,
    Map<String, dynamic>? categoryMetadata,
    bool physicalDiscoveryRequested = false,
    double? areaSqm,
    List<String>? requiredTrades,
    List<String>? riskIndicators,
    List<String>? sequenceIndicators,
  }) {
    final mergedAnswers = <String, dynamic>{
      ...?answers,
      if (subServiceId != null && subServiceId.trim().isNotEmpty)
        'subServiceId': subServiceId.trim(),
      if (requiredTrades != null && requiredTrades.isNotEmpty)
        'requiredTrades': requiredTrades,
      if (riskIndicators != null)
        for (final r in riskIndicators) r: true,
      if (sequenceIndicators != null)
        for (final s in sequenceIndicators) s: true,
    };

    final master = MasterCategoryCatalog.resolve(
      categoryId: categoryId,
      categoryName: categoryName,
      serviceId: serviceId ?? subServiceId,
    );

    final routing = ServiceRoutingEngine.resolve(
      serviceId: serviceId,
      serviceName: serviceName,
      categoryId: categoryId,
      categoryName: categoryName,
      answers: mergedAnswers.isEmpty ? answers : mergedAnswers,
      categoryMetadata: categoryMetadata,
      physicalDiscoveryRequested: physicalDiscoveryRequested,
      areaSqm: areaSqm,
    );

    final discoveryEval = DiscoveryRequirementService.evaluate(
      categoryId: categoryId,
      categoryName: categoryName,
      serviceId: serviceId ?? subServiceId,
      serviceName: serviceName,
      categoryMetadata: categoryMetadata,
      answers: mergedAnswers.isEmpty ? answers : mergedAnswers,
      physicalDiscoveryRequested: physicalDiscoveryRequested,
      areaSqm: areaSqm,
    );

    final reasons = <String>{
      ...routing.reasonCodes,
      ...discoveryEval.reasonCodes,
    }.toList();

    var requiresDiscovery =
        routing.requiresDiscovery || discoveryEval.requiresDiscovery;
    if (master?.alwaysRequiresDiscovery == true) {
      requiresDiscovery = true;
      if (!reasons.contains('always_requires_discovery')) {
        reasons.add('always_requires_discovery');
      }
    }

    // Master katalog: keşif kapalıysa string/legacy eşleşmeyi ezer.
    final smallRepair = CategoryMarketplaceRules.isDirectSmallRepair(
      categoryId: categoryId,
      categoryName: categoryName,
      serviceId: serviceId ?? subServiceId,
      serviceName: serviceName,
    );
    if (!physicalDiscoveryRequested &&
        (smallRepair ||
            (master != null &&
                !master.canRequireDiscovery &&
                !master.alwaysRequiresDiscovery))) {
      requiresDiscovery = false;
      reasons.removeWhere(
        (r) =>
            r == DiscoveryFlowConstants.reasonCategoryRequires ||
            r == DiscoveryFlowConstants.reasonTadilat,
      );
    }

    final multiTrade =
        reasons.contains(DiscoveryFlowConstants.reasonMultiTrade) ||
        _hasMultipleTrades(mergedAnswers, requiredTrades);
    final sequential =
        reasons.contains('sequential_work') ||
        DiscoveryRequirementService.indicatesSequentialWork(mergedAnswers) ||
        multiTrade ||
        (requiresDiscovery && master?.sequenceIndicators.isNotEmpty == true);
    final teamEligible =
        routing.requiresTeamJob ||
        routing.service.supportsTeamJob ||
        master?.teamEligible == true ||
        reasons.contains('team_size_required') ||
        multiTrade;
    final measurementRequired =
        routing.service.measurementRequired ||
        master?.measurementRequired == true ||
        reasons.contains(DiscoveryFlowConstants.reasonMeasurementRequired);

    // Geçici decision — proje tetikleyicisi için
    final provisional = JobFlowDecision(
      requestType: RequestType.directService,
      fulfillmentModel: FulfillmentModelKeys.directOffer,
      requiresDiscovery: requiresDiscovery,
      discoveryType: DiscoveryType.none,
      requiresProject: false,
      requiresDiagnostic: routing.requiresDiagnostic,
      requiresSequentialWork: sequential,
      requiresMultipleTrades: multiTrade,
      measurementRequired: measurementRequired,
      requiresTeamCapability: teamEligible,
      teamEligible: teamEligible,
      directProviderEligible: true,
      discoveryTier: null,
      reasonCodes: reasons,
      customerExplanation: const [],
      decisionVersion: JobFlowDecision.decisionVersionValue,
    );

    final requiresProject = ProjectTriggerEngine.requiresProject(
      decision: provisional,
      master: master,
      requiredTrades: requiredTrades,
      answers: mergedAnswers,
    );

    // Komple mutfak/banyo — her zaman proje + yerinde keşif
    final kompleMutfak = _flag(mergedAnswers, const [
      'komple_mutfak',
      'mutfak_tadilati',
    ]);
    final kompleBanyo = _flag(mergedAnswers, const [
      'komple_banyo',
      'banyo_tadilati',
    ]);
    final forceOnsiteProject =
        kompleMutfak ||
        kompleBanyo ||
        (master?.id == 'mutfak_sistemleri' &&
            _flag(mergedAnswers, const ['komple_mutfak'])) ||
        (master?.id == 'banyo_wc' &&
            _flag(mergedAnswers, const ['komple_banyo']));

    late RequestType requestType;
    late DiscoveryType discoveryType;
    late String fulfillment;

    // Corporate / catalog recurring maintenance plans.
    final isRecurringCatalog =
        (serviceId ?? '').trim() == 'periodic_maintenance' ||
        (categoryId ?? '').trim() == 'periodic_maintenance' ||
        (categoryName ?? '').toLowerCase().contains('periyodik');
    if (isRecurringCatalog ||
        _flag(mergedAnswers, const ['recurring_plan', 'periyodik_plan'])) {
      reasons.add('recurring_plan');
      return JobFlowDecision(
        requestType: RequestType.recurringPlan,
        fulfillmentModel: FulfillmentModelKeys.recurringPlan,
        requiresDiscovery: false,
        discoveryType: DiscoveryType.none,
        requiresProject: true,
        requiresDiagnostic: false,
        requiresSequentialWork: true,
        requiresMultipleTrades: false,
        measurementRequired: false,
        requiresTeamCapability: true,
        teamEligible: true,
        directProviderEligible: false,
        discoveryTier: null,
        reasonCodes: reasons.toSet().toList(),
        customerExplanation: const [
          'Periyodik bakım planı oluşturulacak; her dönem kanonik iş paketleri üretilir.',
        ],
        decisionVersion: JobFlowDecision.decisionVersionValue,
        suggestedProjectTitle: 'Periyodik bakım planı',
        routing: routing.toMap(),
        decidedAt: DateTime.now(),
      );
    }

    if (forceOnsiteProject || (requiresProject && requiresDiscovery)) {
      requestType = RequestType.project;
      discoveryType = DiscoveryType.onsite;
      requiresDiscovery = true;
      fulfillment = teamEligible
          ? FulfillmentModelKeys.teamProject
          : FulfillmentModelKeys.sequentialProject;
      if (kompleMutfak) {
        reasons.add(DiscoveryFlowConstants.reasonKitchenRenovation);
      }
      if (kompleBanyo) {
        reasons.add(DiscoveryFlowConstants.reasonBathroomRenovation);
      }
    } else if (requiresProject) {
      requestType = RequestType.project;
      discoveryType = requiresDiscovery
          ? DiscoveryType.onsite
          : DiscoveryType.remote;
      fulfillment = FulfillmentModelKeys.sequentialProject;
    } else if (requiresDiscovery) {
      // Tek trade ama keşif zorunlu
      final remoteOk =
          master?.remotePreDiscoveryEligible == true &&
          !master!.alwaysRequiresDiscovery &&
          !physicalDiscoveryRequested &&
          !reasons.contains(DiscoveryFlowConstants.reasonCustomerOnsite);
      if (remoteOk &&
          reasons.contains('area_above_threshold') &&
          !reasons.contains(DiscoveryFlowConstants.reasonHighUncertainty)) {
        requestType = RequestType.remotePreDiscovery;
        discoveryType = DiscoveryType.remote;
        fulfillment = FulfillmentModelKeys.remotePreDiscovery;
      } else {
        requestType = RequestType.onsiteDiscovery;
        discoveryType = DiscoveryType.onsite;
        fulfillment = FulfillmentModelKeys.onsiteDiscovery;
      }
    } else if (routing.requiresDiagnostic) {
      requestType = RequestType.directService;
      discoveryType = DiscoveryType.none;
      fulfillment = FulfillmentModelKeys.diagnosticThenRepair;
    } else if (routing.fulfillmentModel == FulfillmentModel.fixedPriceDirect ||
        routing.fulfillmentModel == FulfillmentModel.packageCleaning) {
      requestType = RequestType.directService;
      discoveryType = DiscoveryType.none;
      fulfillment = FulfillmentModelKeys.fixedPriceDirect;
    } else {
      requestType = master?.defaultRequestType ?? RequestType.directService;
      if (requestType == RequestType.project) {
        // Master default project ama tetikleyici yoksa direct'e düş
        requestType = RequestType.directService;
      }
      discoveryType = DiscoveryType.none;
      fulfillment = FulfillmentModelKeys.directOffer;
    }

    // Bağımsız moloz: proje parent üretme
    final isIndependentDebris =
        routing.service.serviceId == 'moloz_nakliye' &&
        !requiresProject &&
        !multiTrade;
    if (isIndependentDebris) {
      requestType = RequestType.directService;
      fulfillment = FulfillmentModelKeys.directOffer;
      discoveryType = DiscoveryType.none;
      requiresDiscovery = false;
    }

    final tier = requiresDiscovery
        ? (routing.discoveryPriceTier ??
              CleanzaDiscoveryPricing.selectTier(reasons))
        : null;

    final explanations = DiscoveryRequirementService.customerExplanationsFor(
      reasons,
    );

    final projectTitle = ProjectTitleResolver.resolve(
      categoryId: categoryId,
      categoryName: categoryName,
      serviceId: serviceId,
      serviceName: serviceName,
      answers: mergedAnswers,
      requiredTrades: requiredTrades,
      requestType: requestType,
    );

    final directEligible =
        !requiresProject &&
        requestType == RequestType.directService &&
        routing.service.directOfferEligible;

    final decision = JobFlowDecision(
      requestType: requestType,
      fulfillmentModel: fulfillment,
      requiresDiscovery: requiresDiscovery,
      discoveryType: discoveryType,
      requiresProject: requiresProject || requestType == RequestType.project,
      requiresDiagnostic: routing.requiresDiagnostic,
      requiresSequentialWork: sequential || requiresProject,
      requiresMultipleTrades: multiTrade,
      measurementRequired: measurementRequired,
      requiresTeamCapability: teamEligible,
      teamEligible: teamEligible,
      directProviderEligible: directEligible,
      discoveryTier: tier,
      reasonCodes: reasons.toSet().toList(),
      customerExplanation: explanations,
      decisionVersion: JobFlowDecision.decisionVersionValue,
      suggestedProjectTitle: projectTitle,
      routing: routing.toMap(),
      decidedAt: DateTime.now(),
    );

    debugPrint(
      'JOB_FLOW_DECISION requestType=${decision.requestType.key} '
      'fulfillment=${decision.fulfillmentModel} '
      'discovery=${decision.requiresDiscovery} '
      'project=${decision.requiresProject} '
      'title=${decision.suggestedProjectTitle} '
      'reasons=${decision.reasonCodes}',
    );
    return decision;
  }

  static bool _hasMultipleTrades(
    Map<String, dynamic> answers,
    List<String>? requiredTrades,
  ) {
    if (requiredTrades != null && requiredTrades.length > 1) return true;
    var count = 0;
    for (final key in DiscoveryFlowConstants.tradeOptions.keys) {
      if (answers[key] == true) count++;
    }
    final listed = answers['requiredTrades'];
    if (listed is List && listed.length > 1) return true;
    return count > 1;
  }

  static bool _flag(Map<String, dynamic> answers, List<String> keys) {
    for (final k in keys) {
      if (answers[k] == true) return true;
      final service = answers['subServiceId']?.toString() ?? '';
      if (service == k) return true;
    }
    return false;
  }
}
