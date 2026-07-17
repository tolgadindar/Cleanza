enum SuperTestPersona {
  customer,
  corporateRequester,
  providerNormal,
  providerBadged,
  providerEmergency,
  providerPestControl,
  providerPeriodicSpecialist,
  discoveryOperator,
  teamOwner,
  teamManager,
  teamLeader,
  teamMember,
}

extension SuperTestPersonaX on SuperTestPersona {
  String get storageValue {
    switch (this) {
      case SuperTestPersona.customer:
        return 'customer';
      case SuperTestPersona.corporateRequester:
        return 'corporate_requester';
      case SuperTestPersona.providerNormal:
        return 'provider_normal';
      case SuperTestPersona.providerBadged:
        return 'provider_badged';
      case SuperTestPersona.providerEmergency:
        return 'provider_emergency';
      case SuperTestPersona.providerPestControl:
        return 'provider_pest_control';
      case SuperTestPersona.providerPeriodicSpecialist:
        return 'provider_periodic_specialist';
      case SuperTestPersona.discoveryOperator:
        return 'discovery_operator';
      case SuperTestPersona.teamOwner:
        return 'team_owner';
      case SuperTestPersona.teamManager:
        return 'team_manager';
      case SuperTestPersona.teamLeader:
        return 'team_leader';
      case SuperTestPersona.teamMember:
        return 'team_member';
    }
  }

  String get labelTr {
    switch (this) {
      case SuperTestPersona.customer:
        return 'Müşteri';
      case SuperTestPersona.corporateRequester:
        return 'Kurumsal Talep Sahibi';
      case SuperTestPersona.providerNormal:
        return 'Onaylı Usta';
      case SuperTestPersona.providerBadged:
        return 'Rozetli Usta';
      case SuperTestPersona.providerEmergency:
        return 'Acil Destek Ustası';
      case SuperTestPersona.providerPestControl:
        return 'İlaçlama Ustası (Test)';
      case SuperTestPersona.providerPeriodicSpecialist:
        return 'Periyodik Kontrol Uzmanı (Test)';
      case SuperTestPersona.discoveryOperator:
        return 'Keşif Operatörü';
      case SuperTestPersona.teamOwner:
        return 'Ekip Sahibi';
      case SuperTestPersona.teamManager:
        return 'Ekip Yöneticisi';
      case SuperTestPersona.teamLeader:
        return 'Ekip Lideri';
      case SuperTestPersona.teamMember:
        return 'Ekip Üyesi';
    }
  }

  String get badgeLabel => 'Süper Test Hesabı — Aktif Rol: $labelTr';

  String get actorKey {
    switch (this) {
      case SuperTestPersona.customer:
        return 'supertest:customer';
      case SuperTestPersona.corporateRequester:
        return 'supertest:corporate_requester';
      case SuperTestPersona.providerNormal:
        return 'supertest:provider_normal';
      case SuperTestPersona.providerBadged:
        return 'supertest:provider_badged';
      case SuperTestPersona.providerEmergency:
        return 'supertest:provider_emergency';
      case SuperTestPersona.providerPestControl:
        return 'supertest:provider_pest_control';
      case SuperTestPersona.providerPeriodicSpecialist:
        return 'supertest:provider_periodic_specialist';
      case SuperTestPersona.discoveryOperator:
        return 'supertest:discovery_operator';
      case SuperTestPersona.teamOwner:
        return 'supertest:team_owner';
      case SuperTestPersona.teamManager:
        return 'supertest:team_manager';
      case SuperTestPersona.teamLeader:
        return 'supertest:team_leader';
      case SuperTestPersona.teamMember:
        return 'supertest:team_member';
    }
  }

  bool get isTeamWorkspace =>
      this == SuperTestPersona.teamOwner ||
      this == SuperTestPersona.teamManager ||
      this == SuperTestPersona.teamLeader ||
      this == SuperTestPersona.teamMember;

  bool get isProviderWorkspace =>
      this == SuperTestPersona.providerNormal ||
      this == SuperTestPersona.providerBadged ||
      this == SuperTestPersona.providerEmergency ||
      this == SuperTestPersona.providerPestControl ||
      this == SuperTestPersona.providerPeriodicSpecialist;

  bool get isCorporateWorkspace => this == SuperTestPersona.corporateRequester;

  static SuperTestPersona canonicalize(SuperTestPersona persona) {
    switch (persona) {
      case SuperTestPersona.teamOwner:
      case SuperTestPersona.teamManager:
        return SuperTestPersona.teamLeader;
      default:
        return persona;
    }
  }

  static SuperTestPersona? tryParse(String? raw) {
    switch (raw?.trim().toLowerCase()) {
      case 'customer':
        return SuperTestPersona.customer;
      case 'corporate':
      case 'corporate_requester':
      case 'kurumsal':
        return SuperTestPersona.corporateRequester;
      case 'provider':
      case 'provider_normal':
      case 'normal':
        return SuperTestPersona.providerNormal;
      case 'provider_badged':
      case 'badged':
      case 'rozet':
        return SuperTestPersona.providerBadged;
      case 'provider_emergency':
      case 'emergency':
      case 'acil':
        return SuperTestPersona.providerEmergency;
      case 'provider_pest_control':
      case 'pest_control':
      case 'ilaclama':
        return SuperTestPersona.providerPestControl;
      case 'provider_periodic_specialist':
      case 'periodic_specialist':
        return SuperTestPersona.providerPeriodicSpecialist;
      case 'discovery':
      case 'discovery_operator':
      case 'provider_discovery':
        return SuperTestPersona.discoveryOperator;
      case 'team':
      case 'team_owner':
      case 'ekip':
      case 'team_manager':
      case 'manager':
      case 'team_leader':
      case 'leader':
        return SuperTestPersona.teamLeader;
      case 'team_member':
      case 'member':
        return SuperTestPersona.teamMember;
      default:
        return null;
    }
  }
}
