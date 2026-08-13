import 'package:cloud_functions/cloud_functions.dart';

class CustomerSupportCaseSummary {
  CustomerSupportCaseSummary({
    required this.supportCaseId,
    required this.caseNumber,
    required this.subject,
    required this.categoryLabelTr,
    required this.customerStatus,
  });

  final String supportCaseId;
  final String caseNumber;
  final String subject;
  final String categoryLabelTr;
  final String customerStatus;

  factory CustomerSupportCaseSummary.fromMap(Map<String, dynamic> map) {
    return CustomerSupportCaseSummary(
      supportCaseId: map['supportCaseId']?.toString() ?? '',
      caseNumber: map['caseNumber']?.toString() ?? '',
      subject: map['subject']?.toString() ?? '',
      categoryLabelTr: map['categoryLabelTr']?.toString() ?? '',
      customerStatus: map['customerStatus']?.toString() ?? 'Alındı',
    );
  }
}

class CustomerSupportService {
  CustomerSupportService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<Map<String, dynamic>> submit({
    required String subject,
    required String description,
    required String category,
    String? relatedJobId,
    bool preferredCallback = false,
    String? testRunId,
  }) async {
    final callable = _functions.httpsCallable('submitCustomerSupportCase');
    final result = await callable.call<Map<String, dynamic>>({
      'subject': subject,
      'description': description,
      'category': category,
      if (relatedJobId != null && relatedJobId.isNotEmpty)
        'relatedJobId': relatedJobId,
      'preferredCallback': preferredCallback,
      if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
      'environment': testRunId != null ? 'sandbox' : 'live',
    });
    return Map<String, dynamic>.from(result.data);
  }

  Future<List<CustomerSupportCaseSummary>> listMine() async {
    final callable = _functions.httpsCallable('listCustomerSupportCases');
    final result = await callable.call<Map<String, dynamic>>();
    final raw = result.data['cases'];
    if (raw is! List) return const [];
    return raw
        .whereType<Map>()
        .map(
          (e) =>
              CustomerSupportCaseSummary.fromMap(Map<String, dynamic>.from(e)),
        )
        .toList();
  }
}
