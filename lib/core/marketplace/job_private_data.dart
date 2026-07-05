/// Firestore path and field names for job customer private data.
class JobPrivateData {
  JobPrivateData._();

  static const collection = 'private';
  static const customerDocId = 'customer';

  static const publicFlag = 'hasPrivateCustomerData';

  static const privateFieldKeys = {
    'fullAddress',
    'addressLine',
    'privateLocation',
    'privateAddress',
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
    'customerContact',
  };

  static const publicSensitiveFieldKeys = {
    'fullAddress',
    'addressLine',
    'privateLocation',
    'privateAddress',
    'customerPhone',
    'coordinates',
    'addressNote',
  };

  /// Extracts sensitive customer fields for `jobs/{jobId}/private/customer`.
  static Map<String, dynamic> extractFromPayload(
    Map<String, dynamic> payload, {
    required String customerId,
  }) {
    final privateData = <String, dynamic>{
      'customerId': customerId,
      'userId': customerId,
      'updatedAt': payload['updatedAt'],
    };

    for (final key in privateFieldKeys) {
      if (!payload.containsKey(key)) continue;
      final value = payload[key];
      if (value == null) continue;
      if (value is String && value.trim().isEmpty) continue;
      privateData[key] = value;
      payload.remove(key);
    }

    return privateData;
  }

  /// Removes sensitive fields that must not remain on the public job document.
  static void stripPublicSensitiveFields(Map<String, dynamic> payload) {
    for (final key in publicSensitiveFieldKeys) {
      payload.remove(key);
    }
    payload[publicFlag] = true;
  }

  /// Builds the provider-safe public payload used for Firestore writes.
  static Map<String, dynamic> buildPublicWritePayload(
    Map<String, dynamic> payload, {
    required String customerId,
  }) {
    final publicPayload = Map<String, dynamic>.from(payload);
    extractFromPayload(publicPayload, customerId: customerId);
    stripPublicSensitiveFields(publicPayload);
    return publicPayload;
  }

  /// Merges private customer document into a parsed [JobCard] map.
  static Map<String, dynamic> mergePrivateIntoMap(
    Map<String, dynamic> publicMap,
    Map<String, dynamic>? privateMap,
  ) {
    if (privateMap == null || privateMap.isEmpty) return publicMap;
    final merged = Map<String, dynamic>.from(publicMap);
    for (final entry in privateMap.entries) {
      if (entry.key == 'customerId' || entry.key == 'updatedAt') continue;
      merged[entry.key] = entry.value;
    }
    return merged;
  }
}
