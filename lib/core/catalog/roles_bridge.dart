import '../roles/cleanza_roles.dart';

/// Provider-type lists used by category registry (descriptive only).
class RolesBridge {
  RolesBridge._();

  static const defaultProviders = [
    CleanzaRoles.providerNormal,
    CleanzaRoles.providerBadged,
  ];

  static const regulatedPest = [
    CleanzaRoles.providerPestControl,
    CleanzaRoles.providerBadged,
  ];

  static const regulatedPeriodic = [
    CleanzaRoles.providerPeriodicSpecialist,
    CleanzaRoles.providerBadged,
  ];

  static const emergencyCapable = [
    CleanzaRoles.providerEmergency,
    CleanzaRoles.providerBadgedEmergency,
    CleanzaRoles.providerBadged,
  ];
}
