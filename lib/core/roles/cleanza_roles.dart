/// Canonical Cleanza role identifiers — single source of truth.
///
/// Sistem anayasası: [CLEANZA_CORE_SPEC.md](../../CLEANZA_CORE_SPEC.md) — Bölüm 1 (Roller).
class CleanzaRoles {
  CleanzaRoles._();

  static const customer = 'customer';
  static const providerNormal = 'provider_normal';
  static const providerDiscovery = 'provider_discovery';
  static const providerBadgedEmergency = 'provider_badged_emergency';
  static const admin = 'admin';
  static const callCenterAgent = 'call_center_agent';

  static const providerRoles = {
    providerNormal,
    providerDiscovery,
    providerBadgedEmergency,
  };

  static const staffRoles = {admin, callCenterAgent};

  static String providerRoleLabel(String? role) {
    switch (role) {
      case providerBadgedEmergency:
        return 'Rozetli Usta';
      case providerDiscovery:
        return 'Keşif Ustası';
      case providerNormal:
        return 'Normal Usta';
      default:
        return 'Usta';
    }
  }

  static String? normalizeProviderRole(String? raw) {
    if (raw == null || raw.trim().isEmpty) return null;
    final value = raw.trim().toLowerCase();
    switch (value) {
      case 'normal':
      case 'provider_normal':
        return providerNormal;
      case 'discovery':
      case 'provider_discovery':
      case 'kesif':
        return providerDiscovery;
      case 'badged_emergency':
      case 'provider_badged_emergency':
      case 'emergency':
      case 'verified':
      case 'rozetli':
        return providerBadgedEmergency;
      default:
        return value;
    }
  }
}
