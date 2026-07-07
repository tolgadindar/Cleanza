import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';

import '../../models/payment_transaction.dart';
import 'payment_messages.dart';

class PaymentServiceException implements Exception {
  PaymentServiceException(this.message);

  final String message;

  @override
  String toString() => message;
}

/// Calls backend iyzico Cloud Functions (no secrets in Flutter).
class PaymentRepository {
  const PaymentRepository();

  static const _region = 'us-central1';

  Future<PaymentTransaction> createCheckoutSession({
    required String jobId,
    required double amount,
    String? providerId,
    String? offerId,
    String? purpose,
  }) async {
    debugPrint('IYZICO_SANDBOX_CHECKOUT_STARTED jobId=$jobId amount=$amount');
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) {
      debugPrint('IYZICO_SANDBOX_CHECKOUT_FAILED reason=auth_required');
      throw PaymentServiceException('Bu işlem için giriş yapmalısınız.');
    }

    try {
      final callable = FirebaseFunctions.instanceFor(region: _region)
          .httpsCallable('createIyzicoCheckoutSession');
      final result = await callable.call(<String, dynamic>{
        'jobId': jobId,
        'amount': amount,
        if (providerId != null) 'providerId': providerId,
        if (offerId != null) 'offerId': offerId,
        if (purpose != null) 'purpose': purpose,
      });

      final data = result.data;
      if (data is! Map) {
        debugPrint('IYZICO_SANDBOX_CHECKOUT_FAILED reason=invalid_response');
        throw PaymentServiceException(PaymentMessages.checkoutStartFailed);
      }

      final transaction = PaymentTransaction.fromCallableResult(data);
      debugPrint(
        'IYZICO_SANDBOX_CHECKOUT_SUCCESS paymentId=${transaction.id} '
        'hasUrl=${transaction.hasCheckoutUrl}',
      );
      return transaction;
    } on FirebaseFunctionsException catch (e, st) {
      debugPrint(
        'IYZICO_SANDBOX_CHECKOUT_FAILED code=${e.code} message=${e.message}\n$st',
      );
      throw PaymentServiceException(_userMessageForCheckoutCreate(e));
    } on PaymentServiceException {
      rethrow;
    } catch (e, st) {
      debugPrint('IYZICO_SANDBOX_CHECKOUT_FAILED error=$e\n$st');
      throw PaymentServiceException(PaymentMessages.checkoutStartFailed);
    }
  }

  Future<PaymentTransaction> getPaymentStatus(String paymentId) async {
    debugPrint('PAYMENT_STATUS_READ_STARTED paymentId=$paymentId');
    if (paymentId.trim().isEmpty) {
      debugPrint('PAYMENT_STATUS_READ_FAILED reason=empty_payment_id');
      throw PaymentServiceException('Ödeme kaydı bulunamadı.');
    }

    try {
      final callable = FirebaseFunctions.instanceFor(region: _region)
          .httpsCallable('retrieveIyzicoPaymentStatus');
      final result = await callable.call(<String, dynamic>{
        'paymentId': paymentId,
      });

      final data = result.data;
      if (data is! Map) {
        debugPrint('PAYMENT_STATUS_READ_FAILED reason=invalid_response');
        throw PaymentServiceException(PaymentMessages.verificationFailed);
      }

      return PaymentTransaction.fromCallableResult(data);
    } on FirebaseFunctionsException catch (e, st) {
      debugPrint(
        'PAYMENT_STATUS_READ_FAILED code=${e.code} message=${e.message}\n$st',
      );
      throw PaymentServiceException(_userMessageForPaymentStatus(e));
    } on PaymentServiceException {
      rethrow;
    } catch (e, st) {
      debugPrint('PAYMENT_STATUS_READ_FAILED error=$e\n$st');
      throw PaymentServiceException(PaymentMessages.verificationFailed);
    }
  }

  bool _isServiceNotConfigured(FirebaseFunctionsException error) {
    return error.code == 'failed-precondition';
  }

  String _userMessageForCheckoutCreate(FirebaseFunctionsException error) {
    if (_isServiceNotConfigured(error)) {
      return PaymentMessages.serviceNotConfigured;
    }
    switch (error.code) {
      case 'not-found':
      case 'unimplemented':
        return PaymentMessages.serviceNotConfigured;
      case 'unauthenticated':
        return 'Bu işlem için giriş yapmalısınız.';
      case 'permission-denied':
      case 'invalid-argument':
      case 'deadline-exceeded':
      case 'cancelled':
      case 'aborted':
      case 'internal':
      case 'unavailable':
      case 'unknown':
      default:
        return PaymentMessages.checkoutStartFailed;
    }
  }

  String _userMessageForPaymentStatus(FirebaseFunctionsException error) {
    if (_isServiceNotConfigured(error)) {
      return PaymentMessages.serviceNotConfigured;
    }
    switch (error.code) {
      case 'unauthenticated':
        return 'Bu işlem için giriş yapmalısınız.';
      case 'permission-denied':
      case 'invalid-argument':
      case 'not-found':
      default:
        return PaymentMessages.verificationFailed;
    }
  }
}
