/// Canonical Cleanza request / fulfillment types — tek kaynak.
/// Ekranlar alternatif isim uydurmaz.
library;

/// Canonical talep tipleri (corporate includes [recurringPlan]).
enum RequestType {
  directService,
  remotePreDiscovery,
  onsiteDiscovery,
  project,
  recurringPlan,
}

extension RequestTypeKey on RequestType {
  String get key {
    switch (this) {
      case RequestType.directService:
        return 'direct_service';
      case RequestType.remotePreDiscovery:
        return 'remote_pre_discovery';
      case RequestType.onsiteDiscovery:
        return 'onsite_discovery';
      case RequestType.project:
        return 'project';
      case RequestType.recurringPlan:
        return 'recurring_plan';
    }
  }

  String get customerLabelTr {
    switch (this) {
      case RequestType.directService:
        return 'Doğrudan hizmet';
      case RequestType.remotePreDiscovery:
        return 'Uzaktan ön keşif';
      case RequestType.onsiteDiscovery:
        return 'Yerinde keşif';
      case RequestType.project:
        return 'Proje';
      case RequestType.recurringPlan:
        return 'Periyodik plan';
    }
  }

  static RequestType fromKey(String? raw) {
    switch ((raw ?? '').trim()) {
      case 'remote_pre_discovery':
        return RequestType.remotePreDiscovery;
      case 'onsite_discovery':
        return RequestType.onsiteDiscovery;
      case 'project':
        return RequestType.project;
      case 'recurring_plan':
        return RequestType.recurringPlan;
      case 'direct_service':
      default:
        return RequestType.directService;
    }
  }
}

/// Keşif tipi (yok / uzak / yerinde).
enum DiscoveryType { none, remote, onsite }

extension DiscoveryTypeKey on DiscoveryType {
  String get key {
    switch (this) {
      case DiscoveryType.none:
        return 'none';
      case DiscoveryType.remote:
        return 'remote';
      case DiscoveryType.onsite:
        return 'onsite';
    }
  }

  static DiscoveryType fromKey(String? raw) {
    switch ((raw ?? '').trim()) {
      case 'remote':
        return DiscoveryType.remote;
      case 'onsite':
        return DiscoveryType.onsite;
      default:
        return DiscoveryType.none;
    }
  }
}

/// Kanonik fulfillmentModel değerleri (JobFlowDecision çıktısı).
class FulfillmentModelKeys {
  FulfillmentModelKeys._();

  static const directOffer = 'direct_offer';
  static const fixedPriceDirect = 'fixed_price_direct';
  static const remotePreDiscovery = 'remote_pre_discovery';
  static const onsiteDiscovery = 'onsite_discovery';
  static const diagnosticThenRepair = 'diagnostic_then_repair';
  static const sequentialProject = 'sequential_project';
  static const teamProject = 'team_project';
  static const recurringPlan = 'recurring_plan';

  static const all = {
    directOffer,
    fixedPriceDirect,
    remotePreDiscovery,
    onsiteDiscovery,
    diagnosticThenRepair,
    sequentialProject,
    teamProject,
    recurringPlan,
  };
}
