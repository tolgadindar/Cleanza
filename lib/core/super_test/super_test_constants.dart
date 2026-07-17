import '../payment/mock_payment_policy.dart';

/// Tek oturumlu süper test hesabı sabitleri.
class SuperTestConstants {
  SuperTestConstants._();

  static const email = 'cleanza.supertest@cleanza.com.tr';
  // Auth password is server-only (ensureSuperTestAccount). Never store in client.
  static const phone = '+905550000199';
  static const displayName = 'Cleanza Süper Test';
  static const createdFor = 'cleanza_super_test';

  static const corporateOrgDisplayName = 'Cleanza Süper Test Kurumu';

  static const actorCustomer = 'supertest:customer';
  static const actorCorporateRequester = 'supertest:corporate_requester';
  static const actorProvider = 'supertest:provider'; // legacy alias
  static const actorProviderNormal = 'supertest:provider_normal';
  static const actorProviderBadged = 'supertest:provider_badged';
  static const actorProviderEmergency = 'supertest:provider_emergency';
  static const actorDiscovery = 'supertest:discovery_operator';
  static const actorPestControl = 'supertest:provider_pest_control';
  static const actorPeriodicSpecialist =
      'supertest:provider_periodic_specialist';
  static const actorTeam = 'supertest:team';
  static const actorTeamOwner = 'supertest:team_owner';
  static const actorTeamManager = 'supertest:team_manager';
  static const actorTeamLeader = 'supertest:team_leader';
  static const actorTeamMember = 'supertest:team_member';

  static const allActorKeys = {
    actorCustomer,
    actorCorporateRequester,
    actorProvider,
    actorProviderNormal,
    actorProviderBadged,
    actorProviderEmergency,
    actorDiscovery,
    actorPestControl,
    actorPeriodicSpecialist,
    actorTeam,
    actorTeamOwner,
    actorTeamManager,
    actorTeamLeader,
    actorTeamMember,
  };

  static const requesterActorKeys = {actorCustomer, actorCorporateRequester};

  static const providerSideActorKeys = {
    actorProvider,
    actorProviderNormal,
    actorProviderBadged,
    actorProviderEmergency,
    actorDiscovery,
    actorPestControl,
    actorPeriodicSpecialist,
    actorTeam,
    actorTeamOwner,
    actorTeamManager,
    actorTeamLeader,
    actorTeamMember,
  };

  static bool isRequesterActorKey(String? key) =>
      requesterActorKeys.contains((key ?? '').trim());

  static bool isProviderSideActorKey(String? key) =>
      providerSideActorKeys.contains((key ?? '').trim());

  static bool isValidActorKey(String? key) =>
      allActorKeys.contains((key ?? '').trim());

  static bool isSuperTestEmail(String? email) {
    if (email == null || email.trim().isEmpty) return false;
    return email.trim().toLowerCase() == SuperTestConstants.email;
  }

  /// Localhost / debug / test ortamı — üretimde persona katmanı kapalı.
  static bool isTestRuntime() => MockPaymentPolicy.isLocalhostOrDebug();
}
