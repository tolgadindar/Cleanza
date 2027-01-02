import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../roles/cleanza_roles.dart';
import 'job_visibility_service.dart';
import 'usta_tier.dart';

/// Central provider tier and permission checks for marketplace UI.
class ProviderPermissionResolver {
  ProviderPermissionResolver._();

  static bool isApproved(UserModel provider) => provider.isApprovedProvider;

  static bool isBadged(UserModel provider) {
    if (UserModel.parseBool(provider.isBadged) == true) return true;
    if (provider.resolvedProviderTier == ProviderTier.verified) return true;
    final tier = provider.tier?.trim().toLowerCase() ?? '';
    if (tier.contains('rozet')) return true;
    final badge = provider.badgeLevel?.trim().toLowerCase() ?? '';
    return badge.isNotEmpty && badge != 'none';
  }

  static bool canSubmitOffer(UserModel provider) {
    return isApproved(provider) && provider.resolvedCanSubmitOffers;
  }

  static bool canProposeDiscovery(UserModel provider) {
    if (provider.resolvedProviderRoleKey == CleanzaRoles.providerDiscovery) return true;
    if (UserModel.parseBool(provider.canProposeDiscovery) == true) return true;
    if (UserModel.parseBool(provider.canDoDiscovery) == true) return true;
    if (UserModel.parseBool(provider.isDiscoveryProvider) == true) return true;
    if (UserModel.parseBool(provider.canHandleDiscovery) == true) return true;
    if (provider.resolvedProviderTier == ProviderTier.discovery) return true;
    return false;
  }

  static bool canHandleEmergency(UserModel provider) {
    if (UserModel.parseBool(provider.canHandleEmergency) == true) return true;
    if (UserModel.parseBool(provider.canReceiveEmergencyJobs) == true) return true;
    if (UserModel.parseBool(provider.isEmergencyProvider) == true) return true;
    if (provider.resolvedProviderTier == ProviderTier.emergency) return true;
    return false;
  }

  static bool canHandleDiscoveryJob(UserModel provider) => canProposeDiscovery(provider);

  static bool canSubmitOfferOnJob(UserModel provider, JobCard job) {
    return JobVisibilityService.canProviderOffer(provider, job);
  }

  static String readableTierLabel(UserModel provider) {
    if (provider.providerStatus == 'suspended') return 'Askıya Alındı';
    if (provider.shouldShowProviderPendingScreen) return 'İncelemede';
    if (provider.providerStatus == 'rejected') return 'Reddedildi';

    // "Rozetli" is only ever the earned tier, never a staff-set right.
    final badge = UstaTier.fromId(provider.ustaTier).badge;
    if (canHandleEmergency(provider) ||
        provider.resolvedProviderRoleKey == CleanzaRoles.providerBadgedEmergency) {
      return '${badge ?? 'Onaylı Usta'} · Acil Müdahale Yetkili';
    }
    if (badge != null) return badge;
    return isBadged(provider) && !canProposeDiscovery(provider) ? 'Onaylı Usta' : provider.providerRoleBadgeLabel;
  }
}
