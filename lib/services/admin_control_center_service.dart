import 'package:cloud_functions/cloud_functions.dart';

import '../core/crm/admin_control_center_data.dart';

class AdminControlCenterService {
  AdminControlCenterService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<AdminControlCenterSnapshot> load({required String environment}) async {
    final result = await _functions
        .httpsCallable('getAdminControlCenterSnapshot')
        .call<Map<String, dynamic>>({'environment': environment});
    final data = Map<String, dynamic>.from(result.data);
    if (containsAdminPrivateField(data)) {
      throw StateError('Yönetim görünümü güvenli biçimde hazırlanamadı.');
    }
    return AdminControlCenterSnapshot.fromMap(data);
  }
}
