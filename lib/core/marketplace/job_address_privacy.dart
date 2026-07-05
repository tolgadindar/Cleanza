import '../../models/job_card.dart';
import 'address_visibility_policy.dart';
import 'safe_job_mapper.dart';

/// Resolves what location/contact data a viewer may see for a job.
class JobAddressPrivacy {
  JobAddressPrivacy._();

  static const providerLockedMessage = AddressVisibilityPolicy.providerLockedMessage;

  static const providerLockedPlaceholder = AddressVisibilityPolicy.providerLockedPlaceholder;

  static const providerLockedPhonePlaceholder =
      AddressVisibilityPolicy.providerLockedPhonePlaceholder;

  static String? acceptedProviderId(JobCard job) =>
      AddressVisibilityPolicy.acceptedProviderId(job);

  static bool isAcceptedProvider(JobCard job, String? viewerUid) =>
      AddressVisibilityPolicy.isAcceptedProvider(job, viewerUid);

  static bool canProviderSeeCustomerCard(JobCard job, {String? viewerUid, bool isCustomer = false}) =>
      AddressVisibilityPolicy.canProviderSeeCustomerCard(job, viewerUid);

  static bool canViewFullAddress(JobCard job, {String? viewerUid, bool isCustomer = false}) =>
      AddressVisibilityPolicy.canViewFullAddress(
        job,
        viewerUid: viewerUid,
        isCustomerViewer: isCustomer,
      );

  static bool canViewExactCoordinates(JobCard job, {String? viewerUid, bool isCustomer = false}) =>
      AddressVisibilityPolicy.canViewExactCoordinates(
        job,
        viewerUid: viewerUid,
        isCustomerViewer: isCustomer,
      );

  static bool canViewCustomerPhone(JobCard job, {String? viewerUid, bool isCustomer = false}) =>
      AddressVisibilityPolicy.canViewCustomerPhone(
        job,
        viewerUid: viewerUid,
        isCustomerViewer: isCustomer,
      );

  static String publicLocationText(JobCard job) =>
      AddressVisibilityPolicy.approximateLocationText(job);

  static String providerLockedLocationLabel(JobCard job) =>
      AddressVisibilityPolicy.providerLockedLocationLabel(job);

  static String providerLocationChipLabel(JobCard job) =>
      AddressVisibilityPolicy.providerLocationChipLabel(job);

  static String providerLockedAddressCardText(JobCard job) =>
      AddressVisibilityPolicy.providerLockedAddressCardText(job);

  static String providerPhoneLabel(
    JobCard job, {
    String? viewerUid,
    bool isCustomer = false,
  }) =>
      AddressVisibilityPolicy.providerPhoneLabel(
        job,
        viewerUid: viewerUid,
        isCustomerViewer: isCustomer,
      );

  static JobCard safeJobForProviderViewer(JobCard job, String? providerId) =>
      SafeJobMapper.forViewer(job, viewerUid: providerId);

  static String providerLocationLabel(
    JobCard job, {
    String? viewerUid,
    bool isCustomer = false,
  }) =>
      AddressVisibilityPolicy.locationLabel(
        job,
        viewerUid: viewerUid,
        isCustomerViewer: isCustomer,
      );

  static String publicLocationForProvider(JobCard job, String? providerId) =>
      AddressVisibilityPolicy.publicLocationForProvider(job, providerId);

  static String fullAddressForCustomer(JobCard job, String? customerId) =>
      AddressVisibilityPolicy.fullAddressForCustomer(job, customerId);

  static Map<String, dynamic> safeJobForProvider(JobCard job, String? providerId) =>
      AddressVisibilityPolicy.safeJobForProvider(job, providerId);

  static bool shouldShowPrivacyNotice(
    JobCard job, {
    String? viewerUid,
    bool isCustomer = false,
  }) =>
      AddressVisibilityPolicy.shouldShowPrivacyNotice(
        job,
        viewerUid: viewerUid,
        isCustomerViewer: isCustomer,
      );
}
