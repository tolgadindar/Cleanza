import '../../models/job_card.dart';
import 'job_kind.dart';
import 'job_status_mapper.dart';

/// Central address/location visibility for customer, provider, and admin views.
class AddressVisibilityPolicy {
  AddressVisibilityPolicy._();

  static const providerLockedAddressText =
      'Adres, ödeme tamamlandıktan sonra açılır.';

  static const providerClosedAddressText =
      'İş kapandığı için açık adres artık gösterilmez.';

  static const providerLockedPhoneText =
      'Telefon, ödeme tamamlandıktan sonra açılır.';

  static const providerLockedMessage = providerLockedAddressText;

  static const providerLockedPlaceholder = providerLockedAddressText;

  static const providerLockedPhonePlaceholder = providerLockedPhoneText;

  static const _customerCardUnlockStatuses = {
    JobStatusValue.paymentReceived,
    JobStatusValue.offerAccepted,
    JobStatusValue.providerOnTheWay,
    // At the door and on a return visit the usta still needs the address and
    // the phone; firestore.rules keeps them open until the job closes.
    JobStatusValue.providerArrived,
    JobStatusValue.workStarted,
    JobStatusValue.workCompleted,
    JobStatusValue.correctionRequired,
    JobStatusValue.correctionResubmitted,
    JobStatusValue.otpPending,
    // Phase 10: completed / cancelled must NOT unlock operational address.
  };

  static const _sensitiveFieldKeys = {
    'fullAddress',
    'addressLine',
    'privateLocation',
    'privateAddress',
    'location',
    'locationText',
    'street',
    'buildingNo',
    'buildingNumber',
    'apartment',
    'floor',
    'doorNo',
    'doorNumber',
    'customerPhone',
    'phone',
    'coordinates',
    'addressNote',
    'accessNote',
  };

  static bool isJobCustomer(JobCard job, String? viewerUid) {
    if (viewerUid == null || viewerUid.isEmpty) return false;
    return job.customerId == viewerUid;
  }

  static String? acceptedProviderId(JobCard job) {
    final accepted = job.acceptedProviderId?.trim();
    if (accepted != null && accepted.isNotEmpty) return accepted;
    return null;
  }

  static bool isAcceptedProvider(JobCard job, String? viewerUid) {
    if (viewerUid == null || viewerUid.isEmpty) return false;
    return acceptedProviderId(job) == viewerUid;
  }

  static bool canSeeFullAddress(
    JobCard job, {
    String? userId,
    String? viewerUid,
    bool isCustomerViewer = false,
    bool isAdminViewer = false,
  }) {
    if (isAdminViewer) return true;
    return canViewFullAddress(
      job,
      viewerUid: userId ?? viewerUid,
      isCustomerViewer: isCustomerViewer,
    );
  }

  static bool isAssignedDiscoveryOperator(JobCard job, String? viewerUid) {
    if (viewerUid == null || viewerUid.isEmpty) return false;
    final assigned = job.assignedDiscoveryOperatorId?.trim();
    return assigned != null && assigned.isNotEmpty && assigned == viewerUid;
  }

  static bool isAssignedTeamMemberOnJob(JobCard job, String? viewerUid) {
    if (viewerUid == null || viewerUid.isEmpty) return false;
    final assigned = job.assignedTeamMemberId?.trim();
    return assigned != null && assigned.isNotEmpty && assigned == viewerUid;
  }

  static bool isGrantedAddressViewer(JobCard job, String? viewerUid) {
    if (viewerUid == null || viewerUid.isEmpty) return false;
    final uids = job.addressViewerUids;
    if (uids == null || uids.isEmpty) return false;
    return uids.contains(viewerUid);
  }

  static bool canProviderSeeCustomerCard(JobCard job, String? viewerUid) {
    if (!isAcceptedProvider(job, viewerUid)) return false;
    if (!_isPaymentSuccessful(job)) return false;
    // Prefer resolved status so payment_pending + paid unlocks correctly.
    final status = JobStatusMapper.resolveStatus(job);
    return _customerCardUnlockStatuses.contains(status) ||
        status == JobStatusValue.paymentReceived;
  }

  /// Full address after payment for: accepted provider, assigned discovery
  /// operator, assigned team member, or grant list (Law 10 + Law 12).
  /// Membership alone must never unlock address ([isAssignedTeamMember]).
  static bool canViewFullAddress(
    JobCard job, {
    String? viewerUid,
    bool isCustomerViewer = false,
    bool isAssignedTeamMember = false,
  }) {
    if (isCustomerViewer || isJobCustomer(job, viewerUid)) return true;
    // Phase 10: post-closure operational address is revoked for providers.
    final resolved = JobStatusMapper.resolveStatus(job);
    if (resolved == JobStatusValue.completed ||
        resolved == JobStatusValue.cancelled) {
      return false;
    }
    if (canProviderSeeCustomerCard(job, viewerUid)) return true;
    if (!_isPaymentSuccessful(job)) return false;
    if (isAssignedDiscoveryOperator(job, viewerUid)) return true;
    if (isAssignedTeamMemberOnJob(job, viewerUid)) return true;
    if (isGrantedAddressViewer(job, viewerUid)) return true;
    if (isAssignedTeamMember) return true;
    return false;
  }

  static bool _isPaymentSuccessful(JobCard job) {
    switch (job.paymentStatus) {
      case PaymentStatus.mockPaid:
      case PaymentStatus.odemeAlindi:
      case PaymentStatus.isTamamlandi:
        return true;
      case PaymentStatus.pending:
      case PaymentStatus.odemeAlinmadi:
        return false;
    }
  }

  static bool canViewExactCoordinates(
    JobCard job, {
    String? viewerUid,
    bool isCustomerViewer = false,
    bool isAssignedTeamMember = false,
  }) {
    return canViewFullAddress(
      job,
      viewerUid: viewerUid,
      isCustomerViewer: isCustomerViewer,
      isAssignedTeamMember: isAssignedTeamMember,
    );
  }

  /// Location chip for provider UI — mahalle, ilçe, il only.
  static String providerLocationChipLabel(JobCard job) =>
      approximateLocationText(job);

  /// Why the full address is hidden: not paid yet, or the job is closed.
  static String providerLockedAddressCardText(JobCard job) =>
      JobStatusMapper.isTerminal(job.firestoreStatus, job: job)
      ? providerClosedAddressText
      : providerLockedAddressText;

  static String fullAddressForAcceptedProvider(JobCard job) =>
      _resolveFullAddress(job);

  static String? safeNeighborhoodLabel(String? neighborhood) {
    final value = neighborhood?.trim();
    if (value == null || value.isEmpty || value == 'Belirtilmedi') return null;
    if (looksLikeStreetAddress(value)) return null;
    return value;
  }

  static bool looksLikeStreetAddress(String value) =>
      _looksLikeStreetAddress(value);

  static String providerPhoneLabel(
    JobCard job, {
    String? viewerUid,
    bool isCustomerViewer = false,
  }) {
    if (canViewCustomerPhone(
      job,
      viewerUid: viewerUid,
      isCustomerViewer: isCustomerViewer,
    )) {
      final phone = job.customerPhone?.trim();
      if (phone != null && phone.isNotEmpty) return phone;
      return 'Telefon belirtilmedi';
    }
    return providerLockedPhonePlaceholder;
  }

  static bool canViewCustomerPhone(
    JobCard job, {
    String? viewerUid,
    bool isCustomerViewer = false,
  }) {
    if (isCustomerViewer || isJobCustomer(job, viewerUid)) return true;
    return canViewFullAddress(job, viewerUid: viewerUid);
  }

  /// İl / İlçe / Mahalle only — never reads location, fullAddress, or publicLocationText.
  static String approximateLocationText(JobCard job) =>
      _structuredLocalityText(job);

  /// Provider-facing label while address is locked (no street-level data).
  static String providerLockedLocationLabel(JobCard job) {
    final structured = _structuredLocalityText(job);
    if (structured.isNotEmpty && structured != 'Bölge bilgisi') {
      return structured;
    }
    return providerLockedPlaceholder;
  }

  static String _structuredLocalityText(JobCard job) {
    final parts = <String>[];
    for (final raw in [job.neighborhood, job.district, job.city]) {
      final part = raw?.trim();
      if (part == null || part.isEmpty || part == 'Belirtilmedi') continue;
      if (_looksLikeStreetAddress(part)) continue;
      parts.add(part);
    }
    return parts.isNotEmpty ? parts.join(', ') : 'Bölge bilgisi';
  }

  static String publicLocationForProvider(JobCard job, String? providerId) {
    return locationLabel(job, viewerUid: providerId);
  }

  static String fullAddressForCustomer(JobCard job, String? customerId) {
    if (!isJobCustomer(job, customerId)) return approximateLocationText(job);
    return _resolveFullAddress(job);
  }

  static Map<String, dynamic> safeJobForProvider(
    JobCard job,
    String? providerId,
  ) {
    final canSeeFull = canViewFullAddress(job, viewerUid: providerId);
    return {
      'id': job.id,
      'category': job.category,
      'serviceType': job.serviceType,
      'description': job.description,
      'city': job.city,
      'district': job.district,
      'neighborhood': job.neighborhood,
      'locationLabel': locationLabel(job, viewerUid: providerId),
      'approximateLocationText': approximateLocationText(job),
      'status': job.firestoreStatus,
      'paymentStatus': job.paymentStatus.name,
      'isEmergency': JobKind.isEmergency(job),
      'canViewFullAddress': canSeeFull,
      if (canSeeFull) 'fullAddress': _resolveFullAddress(job),
    };
  }

  static String locationLabel(
    JobCard job, {
    String? viewerUid,
    bool isCustomerViewer = false,
  }) {
    if (canViewFullAddress(
      job,
      viewerUid: viewerUid,
      isCustomerViewer: isCustomerViewer,
    )) {
      return _resolveFullAddress(job);
    }
    if (isCustomerViewer || isJobCustomer(job, viewerUid)) {
      return _resolveFullAddress(job);
    }
    return providerLocationChipLabel(job);
  }

  static bool shouldShowPrivacyNotice(
    JobCard job, {
    String? viewerUid,
    bool isCustomerViewer = false,
  }) {
    if (isCustomerViewer || isJobCustomer(job, viewerUid)) return false;
    return !canViewFullAddress(job, viewerUid: viewerUid);
  }

  static bool isSensitiveFieldKey(String key) =>
      _sensitiveFieldKeys.contains(key);

  static String _resolveFullAddress(JobCard job) {
    for (final candidate in [job.fullAddress, job.privateLocation]) {
      final value = candidate?.trim();
      if (value != null && value.isNotEmpty) return value;
    }
    return approximateLocationText(job);
  }

  static bool _looksLikeStreetAddress(String value) {
    final text = value.trim().toLowerCase();
    if (text.isEmpty) return false;
    if (RegExp(
      r'\b(no|numara|numara:|apt|apartman|daire|kat|sokak|sk\.|\bsk\b|cad\.|cadde|bulvar|blv\.|blok|bina|kapı|kapi|daireno|daire no)\b',
    ).hasMatch(text)) {
      return true;
    }
    if (RegExp(r'\d+\s*/\s*\d+').hasMatch(text)) return true;
    if (RegExp(r'^\d+\s').hasMatch(text)) return true;
    if (RegExp(r'^\d+[a-zA-ZğüşıöçĞÜŞİÖÇ]').hasMatch(text)) return true;
    return false;
  }
}

/// Backward-compatible alias used across the app.
typedef JobPrivacyFormatter = AddressVisibilityPolicy;
