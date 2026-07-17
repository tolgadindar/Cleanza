import '../marketplace/request_type.dart';

/// Corporate request types — includes recurring plans.
class CorporateRequestTypes {
  CorporateRequestTypes._();

  static const directService = 'direct_service';
  static const remotePreDiscovery = 'remote_pre_discovery';
  static const onsiteDiscovery = 'onsite_discovery';
  static const project = 'project';
  static const recurringPlan = 'recurring_plan';

  static const all = [
    directService,
    remotePreDiscovery,
    onsiteDiscovery,
    project,
    recurringPlan,
  ];

  static bool isSupported(String? raw) => all.contains((raw ?? '').trim());

  static RequestType toRequestType(String? raw) {
    switch ((raw ?? '').trim()) {
      case remotePreDiscovery:
        return RequestType.remotePreDiscovery;
      case onsiteDiscovery:
        return RequestType.onsiteDiscovery;
      case project:
        return RequestType.project;
      case recurringPlan:
        return RequestType.recurringPlan;
      case directService:
      default:
        return RequestType.directService;
    }
  }

  static String labelTr(String key) {
    switch (key) {
      case remotePreDiscovery:
        return 'Uzaktan ön keşif';
      case onsiteDiscovery:
        return 'Yerinde keşif';
      case project:
        return 'Proje';
      case recurringPlan:
        return 'Periyodik plan';
      case directService:
      default:
        return 'Doğrudan hizmet';
    }
  }
}

/// Ordered corporate request flow steps.
class CorporateRequestFlow {
  CorporateRequestFlow._();

  static const steps = [
    'organization',
    'branch_site_facility',
    'service_location',
    'category',
    'request_scope',
    'budget_approval',
    'offer_or_discovery',
    'canonical_project',
    'execution',
    'report_history',
  ];
}
