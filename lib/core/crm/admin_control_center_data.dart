class AdminControlCenterSnapshot {
  const AdminControlCenterSnapshot({
    required this.environment,
    required this.generatedAt,
    required this.counts,
  });

  final String environment;
  final DateTime? generatedAt;
  final Map<String, dynamic> counts;

  bool get isSandbox => environment == 'sandbox';

  factory AdminControlCenterSnapshot.fromMap(Map<String, dynamic> map) {
    final environment = map['environment']?.toString() ?? '';
    if (environment != 'sandbox' && environment != 'live') {
      throw const FormatException('Yönetim ortamı geçersiz.');
    }
    return AdminControlCenterSnapshot(
      environment: environment,
      generatedAt: DateTime.tryParse(map['generatedAt']?.toString() ?? ''),
      counts: Map<String, dynamic>.from(map['counts'] as Map? ?? const {}),
    );
  }

  int count(String key, [String? nested]) {
    final value = counts[key];
    if (nested == null) return value is num ? value.toInt() : 0;
    if (value is! Map) return 0;
    final nestedValue = value[nested];
    return nestedValue is num ? nestedValue.toInt() : 0;
  }
}

const adminPrivateFieldNames = <String>{
  'taxNumber',
  'taxOffice',
  'iban',
  'verifiedAddress',
  'address',
  'identityNumber',
  'legalCompanyTitle',
  'contactName',
  'contactSurname',
  'email',
  'phoneNumber',
  'subMerchantKey',
  'apiKey',
  'secretKey',
};

bool containsAdminPrivateField(Object? value) {
  if (value is Map) {
    for (final entry in value.entries) {
      if (adminPrivateFieldNames.contains(entry.key.toString()) ||
          containsAdminPrivateField(entry.value)) {
        return true;
      }
    }
  } else if (value is Iterable) {
    return value.any(containsAdminPrivateField);
  }
  return false;
}
