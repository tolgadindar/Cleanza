import 'package:flutter/foundation.dart';

import '../marketplace/discovery_requirement_service.dart';
import '../pricing/discovery_pricing.dart';
import 'service_catalog.dart';

/// Evrensel servis yönlendirme kararı.
class ServiceRoutingDecision {
  const ServiceRoutingDecision({
    required this.service,
    required this.fulfillmentModel,
    required this.pricingModel,
    required this.requiresDiscovery,
    required this.requiresDiagnostic,
    required this.requiresTeamJob,
    required this.requiresCorporateFlow,
    required this.riskLevel,
    required this.requiredProviderRoles,
    required this.workflowTemplateId,
    required this.reasonCodes,
    this.fixedPriceTier,
    this.discoveryPriceTier,
    this.intakeFormSchemaId,
    this.discoveryFormSchemaId,
  });

  final ServiceTypeConfig service;
  final FulfillmentModel fulfillmentModel;
  final PricingModel pricingModel;
  final bool requiresDiscovery;
  final bool requiresDiagnostic;
  final bool requiresTeamJob;
  final bool requiresCorporateFlow;
  final String riskLevel;
  final List<String> requiredProviderRoles;
  final String workflowTemplateId;
  final List<String> reasonCodes;
  final String? fixedPriceTier;
  final String? discoveryPriceTier;
  final String? intakeFormSchemaId;
  final String? discoveryFormSchemaId;

  Map<String, dynamic> toMap() => {
        'serviceId': service.serviceId,
        'serviceFamily': service.family.key,
        'fulfillmentModel': fulfillmentModel.key,
        'pricingModel': pricingModel.key,
        'requiresDiscovery': requiresDiscovery,
        'requiresDiagnostic': requiresDiagnostic,
        'requiresTeamJob': requiresTeamJob,
        'requiresCorporateFlow': requiresCorporateFlow,
        'riskLevel': riskLevel,
        'requiredProviderRoles': requiredProviderRoles,
        'workflowTemplateId': workflowTemplateId,
        'fixedPriceTier': fixedPriceTier,
        'discoveryPriceTier': discoveryPriceTier,
        'intakeFormSchemaId': intakeFormSchemaId,
        'discoveryFormSchemaId': discoveryFormSchemaId,
        'reasonCodes': reasonCodes,
        'accountingServiceType': service.accountingServiceType,
      };
}

/// Kategori-bağımsız yönlendirme motoru.
///
/// Sıra: 1) servis katalog config 2) müşteri form cevapları 3) risk kuralları
/// 5) legacy string fallback. String eşleştirme yalnızca fallback içindir.
class ServiceRoutingEngine {
  ServiceRoutingEngine._();

  static ServiceRoutingDecision resolve({
    String? serviceId,
    String? serviceName,
    String? categoryId,
    String? categoryName,
    Map<String, dynamic>? answers,
    Map<String, dynamic>? categoryMetadata,
    bool physicalDiscoveryRequested = false,
    double? areaSqm,
  }) {
    final service = ServiceCatalog.resolveOrFallback(
      serviceId: serviceId,
      serviceName: serviceName,
      categoryId: categoryId,
      categoryName: categoryName,
    );
    debugPrint(
      'SERVICE_ROUTING_STARTED service=${service.serviceId} '
      'family=${service.family.key} fulfillment=${service.fulfillmentModel.key}',
    );

    final reasons = <String>[];
    var fulfillment = service.fulfillmentModel;
    var pricing = service.pricingModel;

    // 2) + legacy: keşif gereksinimini form cevaplarından da hesapla.
    final discoveryEval = DiscoveryRequirementService.evaluate(
      categoryId: categoryId,
      categoryName: categoryName,
      serviceId: serviceId,
      serviceName: serviceName,
      categoryMetadata: categoryMetadata,
      answers: answers,
      physicalDiscoveryRequested: physicalDiscoveryRequested,
      areaSqm: areaSqm,
    );

    var requiresDiscovery = service.requiresDiscoveryDefault;
    if (service.requiresDiscoveryDefault) {
      reasons.add('service_requires_discovery');
    }
    // Cevaplar keşif tetiklerse (ör. büyük/çok kalemli iş) keşfe yönlendir.
    // Tanı (diagnostic) kodları keşif projesi sayılmaz.
    final discoveryReasons = discoveryEval.reasonCodes
        .where((c) => c != 'diagnostic_required')
        .toList();
    if (discoveryEval.requiresDiscovery && discoveryReasons.isNotEmpty) {
      requiresDiscovery = true;
      reasons.addAll(discoveryReasons);
      if (fulfillment == FulfillmentModel.directOffer ||
          fulfillment == FulfillmentModel.fixedPriceDirect) {
        fulfillment = FulfillmentModel.discoveryThenWorkplan;
        pricing = PricingModel.fixedDiscoveryFee;
      }
    } else if (discoveryReasons.contains('diagnostic_required') ||
        discoveryEval.reasonCodes.contains('diagnostic_required')) {
      reasons.add('diagnostic_required');
    }

    // 3) risk / tanı kuralları
    var requiresDiagnostic = service.requiresDiagnosticDefault;
    if (service.requiresDiagnosticDefault) {
      reasons.add('diagnostic_required');
    }
    if (!requiresDiscovery && _answersIndicateDiagnostic(service, answers)) {
      requiresDiagnostic = true;
      fulfillment = FulfillmentModel.diagnosticThenRepair;
      pricing = PricingModel.diagnosticFeeThenOffer;
      reasons.add('diagnostic_required');
    }

    // Ekip / kurumsal
    var requiresTeam = false;
    var requiresCorporate = false;
    if (service.supportsTeamJob && _answersIndicateTeam(answers)) {
      requiresTeam = true;
      reasons.add('team_size_required');
    }
    if (service.supportsCorporateJob && answers?['corporate'] == true) {
      requiresCorporate = true;
      reasons.add('corporate_flow_required');
    }

    if (service.requiredProviderDocuments.isNotEmpty) {
      reasons.add('regulated_document_required');
    }
    if (service.riskLevel == 'high') {
      reasons.add('high_risk_service');
    }
    if (reasons.isEmpty) {
      reasons.add('standard_package');
    }

    final discoveryTier = requiresDiscovery
        ? CleanzaDiscoveryPricing.selectTier(reasons)
        : null;

    final decision = ServiceRoutingDecision(
      service: service,
      fulfillmentModel: fulfillment,
      pricingModel: pricing,
      requiresDiscovery: requiresDiscovery,
      requiresDiagnostic: requiresDiagnostic,
      requiresTeamJob: requiresTeam,
      requiresCorporateFlow: requiresCorporate,
      riskLevel: service.riskLevel,
      requiredProviderRoles: service.allowedProviderRoles,
      workflowTemplateId: service.workflowTemplateId ?? fulfillment.key,
      reasonCodes: reasons.toSet().toList(),
      discoveryPriceTier: discoveryTier,
      intakeFormSchemaId: service.intakeFormSchemaId,
      discoveryFormSchemaId: service.discoveryFormSchemaId,
    );
    debugPrint(
      'SERVICE_ROUTING_RESULT service=${service.serviceId} '
      'fulfillment=${decision.fulfillmentModel.key} '
      'requiresDiscovery=${decision.requiresDiscovery} '
      'requiresDiagnostic=${decision.requiresDiagnostic} '
      'reasons=${decision.reasonCodes.join(',')}',
    );
    return decision;
  }

  static bool _answersIndicateDiagnostic(
    ServiceTypeConfig service,
    Map<String, dynamic>? answers,
  ) {
    if (answers == null) return false;
    if (answers['kaynagi_belirsiz'] == true ||
        answers['uncertain_fault'] == true ||
        answers['diagnostic_needed'] == true) {
      return service.diagnosticEligible ||
          service.family == ServiceFamily.repairTechnical ||
          service.family == ServiceFamily.appliance ||
          service.family == ServiceFamily.hvac;
    }
    if (service.family == ServiceFamily.appliance ||
        service.family == ServiceFamily.hvac ||
        service.diagnosticEligible) {
      final subtype = (answers['serviceSubtype'] ?? answers['type'] ?? '')
          .toString()
          .toLowerCase();
      if (subtype.contains('ariza') || subtype.contains('arıza')) return true;
      if (answers['hasFault'] == true || answers['fault'] == true) return true;
      if (answers['uncertain_scope'] == true || answers['not_sure'] == true) {
        return true;
      }
    }
    return false;
  }

  static bool _answersIndicateTeam(Map<String, dynamic>? answers) {
    if (answers == null) return false;
    if (answers['needs_team'] == true || answers['team'] == true) return true;
    final area = answers['area_sqm'];
    if (area is num && area >= 200) return true;
    if (answers['post_construction'] == true) return true;
    return false;
  }
}
