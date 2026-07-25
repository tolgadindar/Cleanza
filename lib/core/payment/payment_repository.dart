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
    required String offerId,
    required double amount,
    String? providerId,
    String? purpose,
  }) async {
    debugPrint(
      'IYZICO_SANDBOX_CHECKOUT_STARTED jobId=$jobId offerId=$offerId amount=$amount',
    );
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) {
      debugPrint('IYZICO_SANDBOX_CHECKOUT_FAILED reason=auth_required');
      throw PaymentServiceException('Bu işlem için giriş yapmalısınız.');
    }

    final normalizedOfferId = offerId.trim();
    if (normalizedOfferId.isEmpty) {
      debugPrint('IYZICO_SANDBOX_CHECKOUT_FAILED reason=missing_offer_id');
      throw PaymentServiceException(PaymentMessages.missingAcceptedOffer);
    }

    try {
      final callable = FirebaseFunctions.instanceFor(
        region: _region,
      ).httpsCallable('createIyzicoCheckoutSession');
      final result = await callable.call(<String, dynamic>{
        'jobId': jobId,
        'offerId': normalizedOfferId,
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
      final callable = FirebaseFunctions.instanceFor(
        region: _region,
      ).httpsCallable('retrieveIyzicoPaymentStatus');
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

  Future<void> approveProviderRelease({
    required String paymentIntentId,
    String? jobId,
  }) async {
    final id = paymentIntentId.trim();
    if (id.isEmpty) {
      throw PaymentServiceException(PaymentMessages.verificationFailed);
    }

    try {
      final callable = FirebaseFunctions.instanceFor(
        region: _region,
      ).httpsCallable('approveIyzicoProviderRelease');
      await callable.call(<String, dynamic>{
        'paymentIntentId': id,
        if (jobId != null && jobId.trim().isNotEmpty) 'jobId': jobId.trim(),
      });
    } on FirebaseFunctionsException catch (e, st) {
      debugPrint(
        'PAYMENT_RELEASE_FAILED code=${e.code} message=${e.message}\n$st',
      );
      throw PaymentServiceException('Ödeme serbest bırakılamadı.');
    }
  }
}
