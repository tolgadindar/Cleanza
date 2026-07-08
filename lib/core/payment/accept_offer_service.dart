import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';

class AcceptOfferResult {
  const AcceptOfferResult({
    required this.jobId,
    required this.status,
    required this.paymentStatus,
    this.acceptedOfferId,
    this.acceptedProviderId,
  });

  final String jobId;
  final String status;
  final String paymentStatus;
  final String? acceptedOfferId;
  final String? acceptedProviderId;
}

/// Server-side offer acceptance — provider lock requires admin SDK.
class AcceptOfferService {
  AcceptOfferService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;

  static final AcceptOfferService instance = AcceptOfferService();

  final FirebaseFunctions _functions;

  Future<AcceptOfferResult> acceptOfferForJob({
    required String jobId,
    required String offerId,
    required String providerId,
  }) async {
    debugPrint(
      'PAYMENT_FLOW_ACCEPT_OFFER_CLICKED jobId=$jobId offerId=$offerId providerId=$providerId',
    );
    try {
      final result = await _functions.httpsCallable('acceptOfferForJob').call({
        'jobId': jobId,
        'offerId': offerId,
        'providerId': providerId,
      });
      final data = Map<String, dynamic>.from(result.data as Map);
      final accepted = AcceptOfferResult(
        jobId: (data['jobId'] ?? jobId).toString(),
        status: (data['status'] ?? 'payment_pending').toString(),
        paymentStatus: (data['paymentStatus'] ?? 'pending').toString(),
        acceptedOfferId: data['acceptedOfferId'] as String?,
        acceptedProviderId: data['acceptedProviderId'] as String?,
      );
      debugPrint(
        'PAYMENT_FLOW_ACCEPT_OFFER_SUCCESS jobId=${accepted.jobId} '
        'status=${accepted.status} paymentStatus=${accepted.paymentStatus}',
      );
      return accepted;
    } on FirebaseFunctionsException catch (e) {
      debugPrint(
        'PAYMENT_FLOW_ACCEPT_OFFER_FAILED jobId=$jobId code=${e.code} message=${e.message}',
      );
      throw Exception(e.message ?? 'Teklif kabul edilemedi');
    } catch (e) {
      debugPrint('PAYMENT_FLOW_ACCEPT_OFFER_FAILED jobId=$jobId error=$e');
      rethrow;
    }
  }
}
