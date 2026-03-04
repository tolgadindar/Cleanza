import 'package:cloud_functions/cloud_functions.dart';

class PaytrService {
  /// PayTR Iframe Token'ı alır (Cloud Functions üzerinden güvenli).
  Future<String?> getPaymentToken({
    required double amount,
    required String userEmail,
    required String userName,
    required String userAddress,
    required String userPhone,
    required String merchantOid,
    String userIp = '127.0.0.1', 
  }) async {
    try {
      final functions = FirebaseFunctions.instanceFor(region: 'us-central1'); // Bölgenizi kontrol edin
      final callable = functions.httpsCallable('getPaytrToken');
      
      final result = await callable.call({
        'amount': amount,
        'userEmail': userEmail,
        'userName': userName,
        'userAddress': userAddress,
        'userPhone': userPhone,
        'merchantOid': merchantOid,
        // IP backend tarafından da alınabilir ama request body'de de gönderiyoruz
      });
      
      final data = result.data as Map<dynamic, dynamic>;
      
      if (data.containsKey('token')) {
        return data['token'] as String;
      }
      return null;
    } catch (e) {
      throw Exception('Payment Token alınamadı (Cloud Function): $e');
    }
  }

  /// Yardımcı: Fiyatı string formatına çevir
  String priceToString(double price) {
    return price.toStringAsFixed(2);
  }
}
