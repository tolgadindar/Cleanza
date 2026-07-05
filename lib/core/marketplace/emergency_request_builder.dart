import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';

import '../../models/user_model.dart';
import '../../models/job_card.dart';
import 'emergency_job_categories.dart';
import 'job_lifecycle.dart';

/// Resolved location fields for an emergency request.
class EmergencyLocation {
  const EmergencyLocation({
    required this.city,
    required this.district,
    required this.locationText,
    required this.publicLocationText,
    required this.privateLocation,
    this.neighborhood,
    this.coordinates,
  });

  final String city;
  final String district;
  final String? neighborhood;
  final String locationText;
  final String publicLocationText;
  final String privateLocation;
  final Map<String, double>? coordinates;

  bool get hasCoordinates =>
      coordinates != null &&
      coordinates!['lat'] != null &&
      coordinates!['lng'] != null;

  bool get privateAddressExists => privateLocation.trim().isNotEmpty;
}

/// Structured debug logging for emergency request creation.
class EmergencyCreateLogger {
  EmergencyCreateLogger._();

  static const jobsCollection = 'jobs';
  static const notificationsCollection = 'emergency_notifications';

  static void start({
    required String? authUid,
    required String? authEmail,
    required String? selectedCategory,
    required String? selectedServiceType,
    required String description,
    required EmergencyLocation location,
  }) {
    debugPrint('[EmergencyCreate] START');
    debugPrint('[EmergencyCreate] authUid=$authUid');
    debugPrint('[EmergencyCreate] authEmail=$authEmail');
    debugPrint('[EmergencyCreate] selectedCategory=$selectedCategory');
    debugPrint('[EmergencyCreate] selectedServiceType=$selectedServiceType');
    debugPrint('[EmergencyCreate] description=$description');
    debugPrint('[EmergencyCreate] city=${location.city}');
    debugPrint('[EmergencyCreate] district=${location.district}');
    debugPrint('[EmergencyCreate] neighborhood=${location.neighborhood}');
    debugPrint('[EmergencyCreate] coordinates=${location.coordinates}');
    debugPrint('[EmergencyCreate] publicLocationText=${location.publicLocationText}');
    debugPrint('[EmergencyCreate] privateAddressExists=${location.privateAddressExists}');
  }

  static void payload(Map<String, dynamic> value) {
    debugPrint('[EmergencyCreate] payload=$value');
    debugPrint('[EmergencyCreate] targetCollection=$jobsCollection');
  }

  static void createJobResult(String jobId) {
    debugPrint('[EmergencyCreate] createJobResult=$jobId');
  }

  static void notificationTargetCount(int count) {
    debugPrint('[EmergencyCreate] notificationTargetCount=$count');
  }

  static void notificationWriteResult({
    required int successCount,
    required int failureCount,
  }) {
    debugPrint(
      '[EmergencyCreate] notificationWriteResult=success:$successCount failed:$failureCount',
    );
  }

  static void failure(Object error, [StackTrace? stack]) {
    if (error is FirebaseException) {
      debugPrint('[EmergencyCreate] ERROR_CODE=${error.code}');
      debugPrint('[EmergencyCreate] ERROR_MESSAGE=${error.message}');
    } else {
      debugPrint('[EmergencyCreate] ERROR_CODE=');
      debugPrint('[EmergencyCreate] ERROR_MESSAGE=$error');
    }
    if (stack != null) {
      debugPrint('[EmergencyCreate] ERROR_STACK=$stack');
    }
  }
}

/// Backward-compatible alias.
typedef EmergencyRequestCreateLogger = EmergencyCreateLogger;

/// Builds and validates emergency job payloads before Firestore writes.
class EmergencyRequestBuilder {
  EmergencyRequestBuilder._();

  static const userFacingCreateError =
      'Talep oluşturulamadı. Lütfen tekrar deneyin.';

  static const userFacingCreateSuccess =
      'Acil talebiniz oluşturuldu. Ustalar bilgilendirildi.';

  static const mapUnavailableUserMessage =
      'Harita yüklenemedi. Konum bilgisi metin olarak kullanılacak.';

  static const addressPrivacyMessage =
      'Tam adres, teklif müşteri tarafından kabul edilirse paylaşılır.';

  static String userMessageForError(Object error) {
    if (error is EmergencyRequestValidationException) {
      return error.message;
    }
    return userFacingCreateError;
  }

  static EmergencyLocation resolveLocation({
    required UserModel? user,
    double? latitude,
    double? longitude,
    String? fallbackAddress,
    String? city,
    String? district,
    String? neighborhood,
    String? fullAddress,
  }) {
    final normalized = _normalizeStructuredAddress(
      city: city ?? user?.city,
      district: district ?? user?.district,
      neighborhood: neighborhood,
      fullAddress: fullAddress ?? fallbackAddress ?? user?.address,
    );

    final coordinates = latitude != null && longitude != null
        ? {'lat': latitude, 'lng': longitude}
        : null;

    final publicLocationText = _buildPublicLocationText(
      neighborhood: normalized.neighborhood,
      district: normalized.district,
      city: normalized.city,
    );

    return EmergencyLocation(
      city: normalized.city,
      district: normalized.district,
      neighborhood: normalized.neighborhood,
      locationText: publicLocationText,
      publicLocationText: publicLocationText,
      privateLocation: normalized.fullAddress,
      coordinates: coordinates,
    );
  }

  static _NormalizedAddress _normalizeStructuredAddress({
    String? city,
    String? district,
    String? neighborhood,
    String? fullAddress,
  }) {
    final resolvedCity = _firstNonEmpty([city]) ?? 'Belirtilmedi';
    final resolvedDistrict = _firstNonEmpty([district]) ?? 'Belirtilmedi';
    final resolvedNeighborhood = _firstNonEmpty([neighborhood]);
    final resolvedFullAddress = _firstNonEmpty([fullAddress]) ??
        _composeFullAddress(
          neighborhood: resolvedNeighborhood,
          district: resolvedDistrict,
          city: resolvedCity,
        );
    return _NormalizedAddress(
      city: resolvedCity,
      district: resolvedDistrict,
      neighborhood: resolvedNeighborhood,
      fullAddress: resolvedFullAddress,
    );
  }

  static String _composeFullAddress({
    String? neighborhood,
    required String district,
    required String city,
  }) {
    final parts = [neighborhood, district, city]
        .whereType<String>()
        .where((part) => part.trim().isNotEmpty && part != 'Belirtilmedi')
        .toList();
    return parts.isNotEmpty ? parts.join(', ') : '$district, $city';
  }

  static String? validateCreateInput({
    required String? uid,
    required String? category,
    required String description,
    required EmergencyLocation location,
  }) {
    if (uid == null || uid.trim().isEmpty) {
      return 'Oturum bilgisi alınamadı. Lütfen tekrar giriş yap.';
    }
    if (category == null || category.trim().length < 2) {
      return 'Lütfen kategori seçin.';
    }
    if (!EmergencyJobCategories.isAllowed(category)) {
      return EmergencyJobCategories.validationError(category);
    }
    if (description.trim().length < 8) {
      return 'Acil durum açıklaması en az 8 karakter olmalı.';
    }
    final hasTextLocation = location.city.length >= 2 &&
        location.district.length >= 2 &&
        location.city != 'Belirtilmedi' &&
        location.district != 'Belirtilmedi';
    if (!hasTextLocation && !location.hasCoordinates) {
      return 'Konum bilgisi eksik. İl, ilçe ve mahalle seçin.';
    }
    if (location.neighborhood == null || location.neighborhood!.trim().length < 2) {
      return 'Lütfen mahalle seçin.';
    }
    return null;
  }

  static Map<String, dynamic> buildFirestorePayload({
    required String jobId,
    required String customerId,
    required String customerName,
    required String category,
    required String description,
    required EmergencyLocation location,
    String? extraNotes,
    List<Map<String, dynamic>> media = const [],
  }) {
    final serviceType = category.trim();
    final privateAddress = location.privateLocation.trim();

    final payload = <String, dynamic>{
      'id': jobId,
      'customerId': customerId,
      'customerName': customerName,
      'category': serviceType,
      'serviceType': serviceType,
      'title': 'Acil: $serviceType',
      'description': description.trim(),
      'city': location.city.trim(),
      'district': location.district.trim(),
      'locationText': location.publicLocationText.trim(),
      'publicLocationText': location.publicLocationText.trim(),
      'approximateLocationText': location.publicLocationText.trim(),
      'privateLocation': privateAddress,
      'privateAddress': privateAddress,
      'fullAddress': privateAddress,
      'addressLine': privateAddress,
      'location': location.publicLocationText.trim(),
      'status': JobLifecycleStatus.waitingOffers,
      'offerStatus': JobOfferStatus.waitingOffers,
      'urgency': 'emergency',
      'urgencyType': 'emergency',
      'isEmergency': true,
      'addressLocked': true,
      'fullAddressHidden': true,
      'fullAddressLocked': true,
      'addressHiddenUntilPayment': true,
      'offerCount': 0,
      'paymentStatus': PaymentStatus.odemeAlinmadi.name,
      'priority': 'urgent',
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
      'expiresAt': Timestamp.fromDate(
        DateTime.now().add(const Duration(hours: 24)),
      ),
    };

    if (extraNotes != null && extraNotes.trim().isNotEmpty) {
      payload['customerNote'] = extraNotes.trim();
      payload['extraNotes'] = extraNotes.trim();
    }

    if (location.neighborhood != null && location.neighborhood!.trim().isNotEmpty) {
      payload['neighborhood'] = location.neighborhood!.trim();
    } else {
      payload['neighborhood'] = location.district.trim();
    }
    if (location.hasCoordinates) {
      payload['coordinates'] = location.coordinates;
    }
    if (media.isNotEmpty) {
      payload['media'] = media;
      payload['mediaCount'] = media.length;
      payload['hasMedia'] = true;
    }

    return payload;
  }

  static Map<String, dynamic> buildNotificationPayload({
    required String jobId,
    required String customerId,
    required String category,
    required String providerId,
    required String city,
    required String district,
    required bool categoryMatch,
    required int relevanceScore,
    String? description,
  }) {
    return {
      'type': 'emergency_request',
      'jobId': jobId,
      'requestId': jobId,
      'providerId': providerId,
      'customerId': customerId,
      'createdBy': customerId,
      'category': category,
      'serviceType': category,
      'city': city,
      'district': district,
      'urgency': 'emergency',
      'title': 'Acil iş talebi',
      'message': 'Bölgenizde acil bir iş talebi var.',
      'description': description?.trim() ?? '',
      'isEmergency': true,
      'categoryMatch': categoryMatch,
      'relevanceScore': relevanceScore,
      'read': false,
      'status': 'pending',
      'createdAt': FieldValue.serverTimestamp(),
    };
  }

  static String? currentAuthUid() => FirebaseAuth.instance.currentUser?.uid;

  static String? _firstNonEmpty(List<String?> values) {
    for (final value in values) {
      final trimmed = value?.trim();
      if (trimmed != null && trimmed.isNotEmpty) return trimmed;
    }
    return null;
  }

  static String _resolvePrivateLocation({
    required UserModel? user,
    String? fallbackAddress,
    required String city,
    required String district,
  }) {
    final address = _firstNonEmpty([fallbackAddress, user?.address]);
    if (address != null) return address;
    return '$district, $city';
  }

  static String _buildPublicLocationText({
    String? neighborhood,
    required String district,
    required String city,
  }) {
    final parts = [neighborhood, district, city]
        .whereType<String>()
        .map((part) => part.trim())
        .where((part) => part.isNotEmpty && part != 'Belirtilmedi')
        .toList();
    if (parts.isNotEmpty) return parts.join(', ');
    return 'Bölge bilgisi';
  }

  static String _buildLocationText({
    required String district,
    required String city,
    String? address,
    required bool hasCoordinates,
  }) {
    if (address != null && address.trim().length >= 5) {
      return address.trim();
    }
    final parts = [district, city]
        .where((part) => part.trim().isNotEmpty && part != 'Belirtilmedi')
        .toList();
    if (parts.isNotEmpty) return parts.join(', ');
    if (hasCoordinates) return 'GPS konumu';
    return 'Konum belirtilmedi';
  }
}

class EmergencyRequestValidationException implements Exception {
  EmergencyRequestValidationException(this.message);

  final String message;

  @override
  String toString() => message;
}

class _NormalizedAddress {
  const _NormalizedAddress({
    required this.city,
    required this.district,
    this.neighborhood,
    required this.fullAddress,
  });

  final String city;
  final String district;
  final String? neighborhood;
  final String fullAddress;
}
