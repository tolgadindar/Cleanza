import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../jobs/job_display_formatter.dart';

/// Customer-facing summary for provider job detail — never mixes provider profile data.
class CustomerSummary {
  const CustomerSummary({
    required this.displayName,
    required this.locationSummary,
    required this.note,
    required this.addressLocked,
    required this.phoneLocked,
  });

  final String displayName;
  final String locationSummary;
  final String note;
  final bool addressLocked;
  final bool phoneLocked;

  factory CustomerSummary.fromJob(JobCard job, {UserModel? customerUser}) {
    final nameFromJob = job.customerName?.trim();
    final nameFromCustomer = customerUser != null &&
            _isCustomerIdentity(customerUser) &&
            (customerUser.displayName?.trim().isNotEmpty ?? false)
        ? customerUser.displayName!.trim()
        : null;

    final note = job.customerNote?.trim();

    return CustomerSummary(
      displayName: (nameFromJob != null && nameFromJob.isNotEmpty)
          ? nameFromJob
          : (nameFromCustomer ?? 'Müşteri'),
      locationSummary: JobDisplayFormatter.formatLocationSummary(job),
      note: (note != null && note.isNotEmpty) ? note : 'Ek not belirtilmedi.',
      addressLocked: job.addressHiddenUntilPayment,
      phoneLocked: job.customerPhone == null || job.customerPhone!.trim().isEmpty,
    );
  }

  static bool _isCustomerIdentity(UserModel user) {
    if (user.isCustomer == true) return true;
    if (user.roles?.contains('customer') == true) return true;
    if (user.userType == 'customer') return true;
    return !user.isProviderRole;
  }
}
