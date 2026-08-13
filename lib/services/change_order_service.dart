import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';

/// Change Order (ek iş / kapsam değişikliği) — provider proposes additional
/// or changed scope mid-job, customer accepts/rejects and pays the price
/// delta if any. Real payment goes through iyzico (createChangeOrderCheckoutSession);
/// activateContractChangeOrderMockPayment remains for isTestData jobs only.
class ChangeOrderService {
  ChangeOrderService({FirebaseFirestore? firestore, FirebaseFunctions? functions})
    : _db = firestore ?? FirebaseFirestore.instance,
      _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFirestore _db;
  final FirebaseFunctions _functions;

  Future<Map<String, dynamic>> createChangeOrder({
    required String jobId,
    required String changeReason,
    required List<String> requiredPartyUserIds,
    double? oldPriceAmount,
    double? newPriceAmount,
    bool isTestData = false,
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('createContractChangeOrder').call({
      'jobId': jobId,
      'changeType': 'scope',
      'changeReason': changeReason,
      'requiredPartyUserIds': requiredPartyUserIds,
      if (oldPriceAmount != null) 'oldPriceSnapshot': {'amount': oldPriceAmount},
      if (newPriceAmount != null) 'newPriceSnapshot': {'amount': newPriceAmount},
      'isTestData': isTestData,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> acceptChangeOrder(String changeOrderId) async {
    final result = await _functions
        .httpsCallable('acceptContractChangeOrder')
        .call({'changeOrderId': changeOrderId});
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> rejectChangeOrder(String changeOrderId) async {
    final result = await _functions
        .httpsCallable('rejectContractChangeOrder')
        .call({'changeOrderId': changeOrderId});
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// Real payment (non-test jobs) — returns a paymentPageUrl to open.
  Future<Map<String, dynamic>> createChangeOrderCheckoutSession(
    String changeOrderId,
  ) async {
    final result = await _functions
        .httpsCallable('createChangeOrderCheckoutSession')
        .call({'changeOrderId': changeOrderId});
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// Mock payment — isTestData jobs only (server enforces this).
  Future<Map<String, dynamic>> activateMockPayment(String changeOrderId) async {
    final result = await _functions
        .httpsCallable('activateContractChangeOrderMockPayment')
        .call({'changeOrderId': changeOrderId});
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// Pending (not yet rejected/activated) change orders for a job — the
  /// customer-facing accept/reject/pay list.
  Stream<List<Map<String, dynamic>>> watchPendingForJob(String jobId) {
    return _db
        .collection('contractChangeOrders')
        .where('jobId', isEqualTo: jobId)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => {...d.data(), 'changeOrderId': d.id})
              .where((co) => co['status'] != 'rejected' && co['status'] != 'cancelled')
              .toList(),
        );
  }
}
