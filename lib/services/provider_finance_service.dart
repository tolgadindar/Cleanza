import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';

class ProviderFinanceProfile {
  const ProviderFinanceProfile({
    required this.legalStatus,
    required this.reviewStatus,
    required this.paymentEligible,
    required this.requiredFields,
    this.ibanMasked,
    this.taxNumberMasked,
    this.identityNumberMasked,
    this.legalCompanyTitle,
    this.registeredTitle,
    this.taxOffice,
    this.verifiedAddress,
    this.contactName,
    this.contactSurname,
    this.email,
    this.phoneNumber,
    this.ibanBank,
    this.ibanValid,
    this.holderNameMatch = 'unknown',
  });

  final String? legalStatus;
  final String reviewStatus;
  final bool paymentEligible;
  final List<String> requiredFields;
  final String? ibanMasked;
  final String? taxNumberMasked;
  final String? identityNumberMasked;
  // Non-sensitive fields the server now returns in full, so the owner can
  // see exactly what is on file instead of a blank form after saving.
  final String? legalCompanyTitle;
  final String? registeredTitle;
  final String? taxOffice;
  final String? verifiedAddress;
  final String? contactName;
  final String? contactSurname;
  final String? email;
  final String? phoneNumber;

  /// Bank name read from the IBAN's bank code (null when unknown).
  final String? ibanBank;
  final bool? ibanValid;

  /// 'match' | 'mismatch' | 'unknown' - the name on the finance form compared
  /// with the name on the usta's account (server-computed).
  final String holderNameMatch;

  bool get hasSavedProfile => legalStatus != null;

  factory ProviderFinanceProfile.fromMap(Map<String, dynamic> map) =>
      ProviderFinanceProfile(
        legalStatus: map['legalStatus'] as String?,
        reviewStatus: map['reviewStatus'] as String? ?? 'draft',
        paymentEligible: map['paymentEligible'] == true,
        requiredFields: List<String>.from(
          map['requiredFields'] as List? ?? const [],
        ),
        ibanMasked: map['ibanMasked'] as String?,
        taxNumberMasked: map['taxNumberMasked'] as String?,
        identityNumberMasked: map['identityNumberMasked'] as String?,
        legalCompanyTitle: map['legalCompanyTitle'] as String?,
        registeredTitle: map['registeredTitle'] as String?,
        taxOffice: map['taxOffice'] as String?,
        verifiedAddress: map['verifiedAddress'] as String?,
        contactName: map['contactName'] as String?,
        contactSurname: map['contactSurname'] as String?,
        email: map['email'] as String?,
        phoneNumber: map['phoneNumber'] as String?,
        ibanBank: map['ibanBank'] as String?,
        ibanValid: map['ibanValid'] as bool?,
        holderNameMatch: map['holderNameMatch'] as String? ?? 'unknown',
      );
}

class ProviderExpenseVoucher {
  const ProviderExpenseVoucher({
    required this.voucherId,
    required this.serial,
    required this.state,
    required this.grossMinor,
    required this.withheldMinor,
    required this.netPayableMinor,
    this.serviceDescription,
    this.issuedAt,
    this.createdAt,
  });

  final String voucherId;
  final String? serial;
  final String state;
  final int grossMinor;
  final int withheldMinor;
  final int netPayableMinor;
  final String? serviceDescription;
  final DateTime? issuedAt;
  final DateTime? createdAt;

  factory ProviderExpenseVoucher.fromMap(Map<String, dynamic> map) =>
      ProviderExpenseVoucher(
        voucherId: map['voucherId'] as String? ?? '',
        serial: map['serial'] as String?,
        state: map['state'] as String? ?? 'draft',
        grossMinor: (map['grossMinor'] as num?)?.toInt() ?? 0,
        withheldMinor: (map['withheldMinor'] as num?)?.toInt() ?? 0,
        netPayableMinor: (map['netPayableMinor'] as num?)?.toInt() ?? 0,
        serviceDescription: map['serviceDescription'] as String?,
        issuedAt: (map['issuedAt'] as Timestamp?)?.toDate(),
        createdAt: (map['createdAt'] as Timestamp?)?.toDate(),
      );
}

class ProviderFinanceService {
  ProviderFinanceService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<ProviderFinanceProfile> loadMaskedProfile() async {
    final result = await _functions
        .httpsCallable('getProviderFinanceProfile')
        .call();
    return ProviderFinanceProfile.fromMap(
      Map<String, dynamic>.from(result.data['profile'] as Map),
    );
  }

  Future<ProviderFinanceProfile> save(Map<String, dynamic> values) async {
    final result = await _functions
        .httpsCallable('saveProviderFinanceProfile')
        .call(values);
    return ProviderFinanceProfile.fromMap(
      Map<String, dynamic>.from(result.data['profile'] as Map),
    );
  }

  Future<String> createWithdrawalRequest(double amount) async {
    final result = await _functions
        .httpsCallable('createProviderWithdrawalRequest')
        .call(<String, dynamic>{'amount': amount});
    return result.data['requestId'] as String;
  }

  Future<bool> ensureSandboxSubMerchant() async {
    final result = await _functions
        .httpsCallable('ensureIyzicoSubMerchant')
        .call();
    return result.data['ok'] == true;
  }

  Future<List<ProviderExpenseVoucher>> listMyVouchers() async {
    final result = await _functions
        .httpsCallable('listMyExpenseVouchers')
        .call();
    return (result.data['vouchers'] as List? ?? const [])
        .map(
          (item) => ProviderExpenseVoucher.fromMap(
            Map<String, dynamic>.from(item as Map),
          ),
        )
        .toList();
  }

  Future<List<Map<String, dynamic>>> listPendingReviews() async {
    final result = await _functions
        .httpsCallable('listProviderFinanceReviews')
        .call();
    return (result.data['reviews'] as List? ?? const [])
        .map((item) => Map<String, dynamic>.from(item as Map))
        .toList();
  }

  /// Every approved usta's finance-profile status, not just pending reviews
  /// — answers "who hasn't even filled in IBAN/tax info yet".
  Future<List<Map<String, dynamic>>> listAllProviderStatuses() async {
    final result = await _functions
        .httpsCallable('listAllProviderFinanceStatuses')
        .call();
    return (result.data['providers'] as List? ?? const [])
        .map((item) => Map<String, dynamic>.from(item as Map))
        .toList();
  }

  Future<void> review({
    required String providerId,
    required String status,
    bool acknowledgeHolderMismatch = false,
  }) async {
    await _functions.httpsCallable('reviewProviderFinanceProfile').call({
      'providerId': providerId,
      'status': status,
      if (acknowledgeHolderMismatch) 'acknowledgeHolderMismatch': true,
    });
  }
}
