import '../../models/job_card.dart';
import '../../models/user_model.dart';
import 'provider_job_matcher.dart';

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

  static bool canSubmitOfferOnJob(UserModel provider, JobCard job) {
    if (!canSubmitOffer(provider)) return false;
    if (!ProviderJobMatcher.canProviderSeeJob(provider, job)) return false;
    if (_isEmergencyJob(job) && !canHandleEmergency(provider)) return false;
    return true;
  }

  static String readableTierLabel(UserModel provider) {
    if (provider.providerStatus == 'suspended') return 'Askıya Alındı';
    if (provider.shouldShowProviderPendingScreen) return 'İncelemede';
    if (provider.providerStatus == 'rejected') return 'Reddedildi';

    if (canHandleEmergency(provider) ||
        provider.resolvedProviderTier == ProviderTier.emergency) {
      return 'Acil Durum Ustası';
    }
    if (canProposeDiscovery(provider) ||
        provider.resolvedProviderTier == ProviderTier.discovery) {
      return 'Keşif Ustası';
    }
    if (isBadged(provider) || provider.resolvedProviderTier == ProviderTier.verified) {
      return 'Rozetli Usta';
    }
    if (isApproved(provider)) return 'Onaylı Usta';
    return ProviderTier.labelFor(provider.resolvedProviderTier);
  }

  static bool _isEmergencyJob(JobCard job) {
    return job.isUrgent || job.urgency == JobUrgency.hemen;
  }
}
