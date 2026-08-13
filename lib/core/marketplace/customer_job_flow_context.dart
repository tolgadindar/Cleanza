import '../../features/job_create/job_intake_state.dart';
import 'category_marketplace_rules.dart';
import 'job_flow_decision_service.dart';

/// Canonical customer job flow decision for intake → create (shared Web/Android).
class CustomerJobFlowContext {
  CustomerJobFlowContext._();

  static JobFlowDecision resolveFromIntake(JobIntakeState intake) {
    final serviceName = (intake.selectedServiceType ?? '').trim();
    return JobFlowDecisionService.resolve(
      categoryId: intake.canonicalCategoryId,
      categoryName: intake.categoryConfig.label,
      serviceId: CategoryMarketplaceRules.deriveServiceId(serviceName),
      serviceName: serviceName.isEmpty ? null : serviceName,
      answers: intake.buildAnswersPayload(),
      physicalDiscoveryRequested: intake.physicalDiscoveryRequested,
    );
  }
}
