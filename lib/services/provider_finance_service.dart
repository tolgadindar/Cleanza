import 'package:cloud_functions/cloud_functions.dart';

class ProviderFinanceProfile {
  const ProviderFinanceProfile({
    required this.legalStatus,
    required this.reviewStatus,
    required this.paymentEligible,
    required this.requiredFields,
    this.ibanMasked,
  });

  final String? legalStatus;
  final String reviewStatus;
  final bool paymentEligible;
  final List<String> requiredFields;
  final String? ibanMasked;

  factory ProviderFinanceProfile.fromMap(Map<String, dynamic> map) =>
      ProviderFinanceProfile(
        legalStatus: map['legalStatus'] as String?,
        reviewStatus: map['reviewStatus'] as String? ?? 'draft',
        paymentEligible: map['paymentEligible'] == true,
        requiredFields: List<String>.from(
          map['requiredFields'] as List? ?? const [],
        ),
        ibanMasked: map['ibanMasked'] as String?,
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
}
