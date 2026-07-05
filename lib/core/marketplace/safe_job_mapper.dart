import '../../models/job_card.dart';
import 'address_visibility_policy.dart';
import 'job_private_data.dart';

/// Maps raw or parsed job data to a viewer-safe [JobCard].
class SafeJobMapper {
  SafeJobMapper._();

  static const sensitiveMapKeys = {
    ...JobPrivateData.publicSensitiveFieldKeys,
    'locationText',
    'street',
    'buildingNo',
    'buildingNumber',
    'apartment',
    'doorNo',
    'doorNumber',
    'phone',
    'customerContact',
  };

  static JobCard forViewer(
    JobCard job, {
    required String? viewerUid,
    bool isAdminViewer = false,
  }) {
    if (isAdminViewer ||
        AddressVisibilityPolicy.isJobCustomer(job, viewerUid) ||
        AddressVisibilityPolicy.canViewFullAddress(job, viewerUid: viewerUid)) {
      return job;
    }
    return redactForProvider(job);
  }

  static JobCard fromRawMapForViewer(
    Map<String, dynamic> raw, {
    required String? viewerUid,
    bool isAdminViewer = false,
  }) {
    final job = JobCard.fromMap(raw);
    return forViewer(job, viewerUid: viewerUid, isAdminViewer: isAdminViewer);
  }

  static JobCard redactForProvider(JobCard job) {
    return JobCard.fromMap(
      redactRawMap(_publicMapFromJob(job)),
      allowLocationAsFullAddress: false,
    );
  }

  static Map<String, dynamic> redactRawMap(Map<String, dynamic> raw) {
    final map = Map<String, dynamic>.from(raw);
    final safeLocation =
        AddressVisibilityPolicy.approximateLocationText(_previewJobFromRaw(map));

    for (final key in sensitiveMapKeys) {
      map.remove(key);
    }
    map['location'] = safeLocation;
    map['publicLocationText'] = safeLocation;
    map['approximateLocationText'] = safeLocation;
    map.remove('locationText');
    map.remove('floor');
    map.remove('customerPhone');
    map.remove('siteConditions');
    return map;
  }

  static Map<String, dynamic> _publicMapFromJob(JobCard job) {
    return {
      'id': job.id,
      'customerId': job.customerId,
      if (job.customerName != null) 'customerName': job.customerName,
      'providerId': job.providerId,
      'title': job.title,
      'description': job.description,
      'category': job.category,
      if (job.subCategory != null) 'subCategory': job.subCategory,
      if (job.serviceType != null) 'serviceType': job.serviceType,
      'city': job.city,
      'district': job.district,
      if (job.neighborhood != null) 'neighborhood': job.neighborhood,
      'location': job.location,
      'status': job.firestoreStatus,
      if (job.offerStatus != null) 'offerStatus': job.offerStatus,
      'paymentStatus': job.paymentStatus.name,
      'addressLocked': job.addressLocked,
      'addressHiddenUntilPayment': job.addressHiddenUntilPayment,
      if (job.acceptedProviderId != null) 'acceptedProviderId': job.acceptedProviderId,
      if (job.media != null) 'media': job.media,
      if (job.mediaCount != null) 'mediaCount': job.mediaCount,
      'hasMedia': job.hasMedia,
      if (job.urgency == JobUrgency.hemen) 'urgency': 'emergency',
      if (job.urgency == JobUrgency.hemen) 'isEmergency': true,
      if (job.preferredDateType != null) 'preferredDateType': job.preferredDateType,
      if (job.preferredTimeRange != null) 'preferredTimeRange': job.preferredTimeRange,
      if (job.propertyType != null) 'propertyType': job.propertyType,
      if (job.elevatorAvailable != null) 'elevatorAvailable': job.elevatorAvailable,
      if (job.parkingAvailable != null) 'parkingAvailable': job.parkingAvailable,
      if (job.customerNote != null) 'customerNote': job.customerNote,
    };
  }

  static JobCard _previewJobFromRaw(Map<String, dynamic> map) {
    return JobCard(
      id: map['id']?.toString() ?? '',
      customerId: map['customerId']?.toString() ?? '',
      title: map['title']?.toString() ?? '',
      description: map['description']?.toString() ?? '',
      category: map['category']?.toString() ?? '',
      location: map['location']?.toString() ?? '',
      city: map['city'] as String?,
      district: map['district'] as String?,
      neighborhood: map['neighborhood'] as String?,
      createdAt: DateTime.now(),
    );
  }

  static Map<String, dynamic>? _sanitizeSiteConditions(Map<String, dynamic>? siteConditions) {
    if (siteConditions == null || siteConditions.isEmpty) return siteConditions;
    final sanitized = Map<String, dynamic>.from(siteConditions);
    sanitized.remove('accessNote');
    sanitized.remove('floor');
    sanitized.remove('doorNo');
    sanitized.remove('doorNumber');
    sanitized.remove('apartment');
    sanitized.remove('buildingNo');
    sanitized.remove('buildingNumber');
    sanitized.remove('street');
    sanitized.remove('addressLine');
    sanitized.remove('fullAddress');
    sanitized.remove('phone');
    sanitized.remove('customerPhone');
    return sanitized.isEmpty ? null : sanitized;
  }
}
