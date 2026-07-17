import 'package:flutter/foundation.dart';

import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../marketplace/discovery_open_request_helper.dart';
import '../marketplace/job_status_mapper.dart';
import 'super_test_constants.dart';
import 'super_test_persona.dart';
import 'super_test_persona_service.dart';
import 'test_eligibility_resolver.dart';

/// Süper test hesabı için güvenli kapı — üretim kurallarını etkilemez.
class SuperTestGate {
  SuperTestGate._();

  static const validPersonas = {
    'customer',
    'corporate_requester',
    'provider_normal',
    'provider_badged',
    'provider_emergency',
    'provider_pest_control',
    'provider_periodic_specialist',
    'discovery_operator',
    'team_owner',
    'team_manager',
    'team_leader',
    'team_member',
  };

  static Set<String> get validActorKeys => SuperTestConstants.allActorKeys;

  static bool isEligibleUser(UserModel? user) {
    return TestEligibilityResolver.isIsolatedSuperTestActor(user: user) ||
        _legacyEligibleWithoutRun(user);
  }

  /// Before a run starts, still recognize the Super Test account.
  static bool _legacyEligibleWithoutRun(UserModel? user) {
    if (user == null) return false;
    if (!SuperTestConstants.isTestRuntime()) return false;
    final emailOk = SuperTestConstants.isSuperTestEmail(user.email);
    final superFlag = UserModel.parseBool(user.isSuperTestAccount) == true;
    final testFlag = UserModel.parseBool(user.isTestAccount) == true;
    if (!(superFlag || emailOk)) return false;
    if (!(testFlag || emailOk)) return false;
    return true;
  }

  static bool isTestJob(JobCard job) {
    if (UserModel.parseBool(job.isTestData) != true) return false;
    final runId = job.testRunId?.trim();
    return runId != null && runId.isNotEmpty;
  }

  static bool _runMatches(JobCard job) {
    return TestEligibilityResolver.isIsolatedTestJob(job);
  }

  static const _ownJobOpenStatuses = {
    'open',
    'ready_for_offers',
    'waiting_offers',
    'offer_received',
    'pending',
  };

  /// Aynı UID ile müşteri/kurumsal işine usta erişimi —
  /// yalnızca izole süper test koşullarında.
  static bool canBypassOwnJobRestriction({
    required UserModel? actor,
    required JobCard job,
    required SuperTestPersona? activePersona,
  }) {
    if (!isEligibleUser(actor)) return false;
    if (UserModel.parseBool(actor!.isSuperTestAccount) != true &&
        !SuperTestConstants.isSuperTestEmail(actor.email)) {
      return false;
    }
    if (UserModel.parseBool(actor.isTestAccount) != true) return false;
    if (!isTestJob(job)) return false;
    if (!_runMatches(job)) return false;
    if (job.customerId != actor.uid) return false;

    final persona =
        activePersona ??
        SuperTestSession.activePersona ??
        SuperTestPersonaX.tryParse(actor.activeTestPersona);

    return TestEligibilityResolver.canSelfOffer(
      user: actor,
      job: job,
      activePersona: persona,
    );
  }

  /// Discovery open-request path (stricter UI statuses).
  static bool canBypassOwnJobForDiscovery({
    required UserModel? actor,
    required JobCard job,
    required SuperTestPersona? activePersona,
  }) {
    if (!canBypassOwnJobRestriction(
      actor: actor,
      job: job,
      activePersona: activePersona,
    )) {
      return false;
    }
    final persona =
        activePersona ??
        SuperTestSession.activePersona ??
        SuperTestPersonaX.tryParse(actor?.activeTestPersona);
    if (persona != SuperTestPersona.discoveryOperator) return false;
    if (job.visibleToDiscoveryProviders != true) return false;
    if (!DiscoveryOpenRequestHelper.isOpenForOperatorRequests(job)) {
      return false;
    }
    debugPrint(
      'SUPER_TEST_OWN_DISCOVERY_BYPASS uid=${actor?.uid} jobId=${job.id} '
      'testRunId=${job.testRunId}',
    );
    return true;
  }

  /// Provider offer path with publish/status guards.
  static bool canBypassOwnJobForProviderOffer({
    required UserModel? actor,
    required JobCard job,
    required SuperTestPersona? activePersona,
  }) {
    if (!canBypassOwnJobRestriction(
      actor: actor,
      job: job,
      activePersona: activePersona,
    )) {
      return false;
    }
    final persona =
        activePersona ??
        SuperTestSession.activePersona ??
        SuperTestPersonaX.tryParse(actor?.activeTestPersona);
    if (persona == null ||
        (!persona.isProviderWorkspace &&
            persona != SuperTestPersona.discoveryOperator &&
            !persona.isTeamWorkspace)) {
      return false;
    }

    final isImplChild =
        job.isProjectChild == true ||
        job.createdFromDiscoveryReport ||
        (job.parentDiscoveryJobId != null &&
            job.parentDiscoveryJobId!.trim().isNotEmpty);
    if (!isImplChild &&
        job.requiresDiscovery &&
        persona != SuperTestPersona.discoveryOperator) {
      return false;
    }

    if (persona.isProviderWorkspace && job.visibleToNormalProviders == false) {
      return false;
    }

    final rawStatus = JobStatusMapper.normalize(
      job.firestoreStatus,
    ).trim().toLowerCase();
    if (!_ownJobOpenStatuses.contains(rawStatus) &&
        rawStatus != 'approval_pending') {
      // approval_pending corporate: still block until approved unless waiting
      if (rawStatus.isNotEmpty && !_ownJobOpenStatuses.contains(rawStatus)) {
        return false;
      }
    }

    debugPrint(
      'SUPER_TEST_OWN_JOB_BYPASS uid=${actor?.uid} jobId=${job.id} '
      'persona=${persona.storageValue} testRunId=${job.testRunId}',
    );
    return true;
  }

  static bool canBypassDiscoveryConflict({
    required UserModel? actor,
    required JobCard job,
    required SuperTestPersona? activePersona,
  }) {
    if (!isEligibleUser(actor)) return false;
    if (!isTestJob(job)) return false;
    if (!_runMatches(job)) return false;
    final p = activePersona;
    return p == SuperTestPersona.discoveryOperator ||
        p == SuperTestPersona.providerNormal ||
        p == SuperTestPersona.providerBadged ||
        p == SuperTestPersona.providerEmergency ||
        p == SuperTestPersona.providerPestControl ||
        p == SuperTestPersona.providerPeriodicSpecialist ||
        p == SuperTestPersona.teamLeader ||
        p == SuperTestPersona.teamMember;
  }

  /// Teklif yazımı (istemci) — actor key’ler zorunlu.
  static bool canSubmitSelfTestOffer({
    required UserModel? actor,
    required JobCard job,
    required SuperTestPersona? activePersona,
  }) {
    return canBypassOwnJobForProviderOffer(
      actor: actor,
      job: job,
      activePersona: activePersona,
    );
  }
}
