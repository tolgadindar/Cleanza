import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../jobs/job_display_formatter.dart';
import 'job_cancellation.dart';
import 'job_kind.dart';
import 'job_lifecycle.dart';
import 'job_status_mapper.dart';
import 'provider_job_privacy_view_model.dart';
import 'provider_offer_eligibility.dart';
import 'provider_permission_resolver.dart';

/// Provider-facing job detail copy and chip labels.
class ProviderJobDetailUx {
  ProviderJobDetailUx._();

  static const emergencyInfoBox =
      'Acil iş: 1-3 saat içinde müdahale bekleniyor. Tam adres, teklif müşteri tarafından kabul edildikten sonra paylaşılır.';

  static const emergencyChipLabel = 'Acil İş';
  static const emergencySlaChip = '1-3 saat';
  static const plannedChipLabel = 'Planlı İş';

  static String detailTitle(JobCard job) {
    return '${job.category} - ${job.displayServiceType}';
  }

  static String urgencyDetailLabel(JobCard job) {
    if (JobKind.isEmergency(job)) {
      return 'Acil İş - 1-3 saat içinde müdahale bekleniyor';
    }
    return 'Planlı İş';
  }

  static String statusChipLabel(JobCard job) {
    return JobStatusMapper.turkishLabelForJob(job);
  }

  static String locationChipLabel(JobCard job, {String? viewerUid}) {
    return ProviderJobPrivacyViewModel.forJob(
      job,
      currentProviderId: viewerUid,
    ).locationChipLabel(viewerUid: viewerUid);
  }

  static String offerBlockedMessage(UserModel? provider, JobCard job) {
    final acceptedId = job.acceptedProviderId ?? job.providerId;
    if (acceptedId != null &&
        provider != null &&
        acceptedId != provider.uid &&
        JobLifecycle.isAcceptedOrLater(job.firestoreStatus)) {
      return 'Bu iş için başka bir usta seçildi.';
    }

    if (JobKind.isEmergency(job) &&
        provider != null &&
        !ProviderPermissionResolver.canHandleEmergency(provider)) {
      return JobCancellation.providerOfferBlockedMessage;
    }

    if (provider != null) {
      final eligibility = ProviderOfferEligibility.evaluate(provider: provider, job: job);
      if (!eligibility.allowed && eligibility.userMessage != null) {
        return eligibility.userMessage!;
      }
    }

    return 'Bu iş için teklif veremezsiniz.';
  }

  static bool showsProviderOfferPanel(JobCard job, UserModel? provider) {
    if (job.isOpenForOffers) return true;
    if (provider == null) return false;
    final eligibility = ProviderOfferEligibility.evaluate(provider: provider, job: job);
    return eligibility.allowed &&
        ProviderPermissionResolver.canProposeDiscovery(provider) &&
        job.requiresDiscovery &&
        !job.discoveryReportCompleted;
  }

  static bool shouldShowEmergencyInfoBox(JobCard job) => JobKind.isEmergency(job);
}
