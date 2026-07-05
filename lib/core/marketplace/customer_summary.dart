import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../jobs/job_display_formatter.dart';
import '../users/public_display_name.dart';
import 'job_address_privacy.dart';

/// Customer-facing summary for provider job detail — never mixes provider profile data.
class CustomerSummary {
  const CustomerSummary({
    required this.displayName,
    required this.locationSummary,
    required this.phoneSummary,
    required this.note,
    required this.addressLocked,
    required this.phoneLocked,
  });

  final String displayName;
  final String locationSummary;
  final String phoneSummary;
  final String note;
  final bool addressLocked;
  final bool phoneLocked;

  factory CustomerSummary.fromJob(
    JobCard job, {
    UserModel? customerUser,
    String? viewerUid,
    bool isCustomerViewer = false,
  }) {
    final nameFromJob = (job.customerPublicName ?? job.customerName)?.trim();
    final nameFromCustomer = customerUser != null &&
            _isCustomerIdentity(customerUser)
        ? customerUser.abbreviatedPublicName
        : null;

    final note = job.customerNote?.trim();
    final canViewPhone = JobAddressPrivacy.canViewCustomerPhone(
      job,
      viewerUid: viewerUid,
      isCustomer: isCustomerViewer,
    );

    return CustomerSummary(
      displayName: (nameFromJob != null && nameFromJob.isNotEmpty)
          ? nameFromJob
          : (nameFromCustomer ?? 'Müşteri'),
      locationSummary: JobDisplayFormatter.formatLocationSummary(
        job,
        viewerUid: viewerUid,
        isCustomer: isCustomerViewer,
      ),
      phoneSummary: JobAddressPrivacy.providerPhoneLabel(
        job,
        viewerUid: viewerUid,
        isCustomer: isCustomerViewer,
      ),
      note: (note != null && note.isNotEmpty) ? note : 'Ek not belirtilmedi.',
      addressLocked: !JobAddressPrivacy.canViewFullAddress(
        job,
        viewerUid: viewerUid,
        isCustomer: isCustomerViewer,
      ),
      phoneLocked: !canViewPhone,
    );
  }

  static bool _isCustomerIdentity(UserModel user) {
    if (user.isCustomer == true) return true;
    if (user.roles?.contains('customer') == true) return true;
    if (user.userType == 'customer') return true;
    return !user.isProviderRole;
  }
}
