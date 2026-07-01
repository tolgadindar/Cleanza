import 'package:cloud_functions/cloud_functions.dart';

class IyzicoService {
  Future<String?> getPaymentUrl({
    required String jobId,
    required double amount,
    required String userEmail,
    required String userName,
    required String userAddress,
    required String userPhone,
    required String merchantOid,
  }) async {
    try {
      final functions = FirebaseFunctions.instanceFor(region: 'us-central1');
      final callable = functions.httpsCallable('getIyzicoPaymentUrl');

      final result = await callable.call({
        'jobId': jobId,
        'price': amount,
        'userEmail': userEmail,
        'userName': userName,
        'userAddress': userAddress,
        'userPhone': userPhone,
        'merchantOid': merchantOid,
      });

      final data = result.data as Map<dynamic, dynamic>;

      if (data.containsKey('paymentPageUrl')) {
        return data['paymentPageUrl'] as String;
      }
      return null;
    } catch (e) {
      throw Exception('Iyzico Payment URL alınamadı (Cloud Function): $e');
    }
  }

  String priceToString(double price) {
    return price.toStringAsFixed(2);
  }
}
