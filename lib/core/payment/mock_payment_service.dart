import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';

/// Client for server-side mock payment confirmation (test accounts / admin only).
class MockPaymentService {
  MockPaymentService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  static final MockPaymentService instance = MockPaymentService();

  final FirebaseFunctions _functions;

  Future<void> markMockPaymentReceived({required String jobId}) async {
    debugPrint('MOCK_PAYMENT_STARTED jobId=$jobId');
    try {
      final result = await _functions
          .httpsCallable('markMockPaymentReceived')
          .call({'jobId': jobId});
      debugPrint('MOCK_PAYMENT_SUCCESS jobId=$jobId result=$result');
    } on FirebaseFunctionsException catch (e) {
      debugPrint(
        'MOCK_PAYMENT_FAILED jobId=$jobId code=${e.code} message=${e.message}',
      );
      throw MockPaymentException(
        code: e.code,
        message: e.message ?? 'Test ödemesi işlenemedi',
        jobId: jobId,
      );
    } catch (e) {
      debugPrint('MOCK_PAYMENT_FAILED jobId=$jobId error=$e');
      rethrow;
    }
  }
}

class MockPaymentException implements Exception {
  MockPaymentException({
    required this.code,
    required this.message,
    required this.jobId,
    this.status,
    this.paymentStatus,
  });

  final String code;
  final String message;
  final String jobId;
  final String? status;
  final String? paymentStatus;

  @override
  String toString() => '[$code] $message (jobId=$jobId)';
}
