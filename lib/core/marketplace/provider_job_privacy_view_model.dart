import '../../models/job_card.dart';
import 'address_visibility_policy.dart';

/// Provider-facing privacy output for job detail and listing surfaces.
class ProviderCustomerCard {
  const ProviderCustomerCard({
    required this.fullName,
    required this.city,
    required this.district,
    required this.neighborhood,
    required this.fullAddress,
    required this.phone,
  });

  final String fullName;
  final String city;
  final String district;
  final String neighborhood;
  final String fullAddress;
  final String phone;
}

class ProviderJobPrivacyViewModel {
  const ProviderJobPrivacyViewModel({
    required this.job,
    required this.currentProviderId,
  });

  final JobCard job;
  final String? currentProviderId;

  factory ProviderJobPrivacyViewModel.forJob(
    JobCard job, {
    String? currentProviderId,
  }) {
    return ProviderJobPrivacyViewModel(
      job: job,
      currentProviderId: currentProviderId,
    );
  }

  bool get canProviderSeeCustomerCard =>
      AddressVisibilityPolicy.canProviderSeeCustomerCard(job, currentProviderId);

  String get safeLocationText => AddressVisibilityPolicy.approximateLocationText(job);

  String get lockedAddressText => AddressVisibilityPolicy.providerLockedAddressText;

  String get lockedPhoneText => AddressVisibilityPolicy.providerLockedPhoneText;

  String locationChipLabel({String? viewerUid}) {
    if (canProviderSeeCustomerCard) {
      return AddressVisibilityPolicy.locationLabel(
        job,
        viewerUid: viewerUid ?? currentProviderId,
      );
    }
    return safeLocationText;
  }

  ProviderCustomerCard? customerCard({String? customerName}) {
    if (!canProviderSeeCustomerCard) return null;

    final nameFromJob = (job.customerPublicName ?? job.customerName)?.trim();
    final resolvedName = (nameFromJob != null && nameFromJob.isNotEmpty)
        ? nameFromJob
        : ((customerName?.trim().isNotEmpty ?? false) ? customerName!.trim() : 'Müşteri');

    final neighborhood = AddressVisibilityPolicy.safeNeighborhoodLabel(job.neighborhood);
    final phone = job.customerPhone?.trim();

    return ProviderCustomerCard(
      fullName: resolvedName,
      city: _fieldOrDefault(job.city),
      district: _fieldOrDefault(job.district),
      neighborhood: neighborhood ?? 'Belirtilmedi',
      fullAddress: AddressVisibilityPolicy.fullAddressForAcceptedProvider(job),
      phone: (phone != null && phone.isNotEmpty) ? phone : 'Telefon belirtilmedi',
    );
  }

  static String _fieldOrDefault(String? value) {
    final trimmed = value?.trim();
    if (trimmed == null || trimmed.isEmpty || trimmed == 'Belirtilmedi') {
      return 'Belirtilmedi';
    }
    return trimmed;
  }
}
