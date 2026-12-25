import 'package:cloud_functions/cloud_functions.dart';

import '../core/analytics/attribution_capture_service.dart';

String providerQuickLeadUserMessage(Object error) {
  if (error is FirebaseFunctionsException &&
      (error.code == 'invalid-argument' ||
          error.code == 'resource-exhausted')) {
    return error.message ?? 'Bilgileri kontrol edip tekrar deneyin.';
  }
  return 'Başvuru gönderilemedi. Lütfen tekrar deneyin.';
}

/// Shape check for the usta forms; the server validates again
/// (identity/provider_form_account.ts normalizeEmail).
bool isValidSignupEmail(String value) => RegExp(
  r'^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$',
).hasMatch(value.trim());

/// Anonymous "I want to apply" capture for the Usta ad funnel — see
/// functions/src/marketplace/provider_quick_lead.ts. The same submission opens
/// the usta account for this e-mail and phone.
class ProviderQuickLeadService {
  ProviderQuickLeadService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  /// Returns true when the usta can already sign in with this e-mail (Google)
  /// or phone (SMS).
  Future<bool> submit({
    required String fullName,
    required String phone,
    required String email,
    List<String> trades = const [],
    String? experienceBand,
  }) async {
    // First-touch campaign attribution (UTM) so cost per usta lead can be
    // measured per campaign — the backend keeps only known, short fields.
    final attribution = await AttributionCaptureService.read();
    final result = await _functions.httpsCallable('submitProviderQuickLead').call({
      'fullName': fullName,
      'phone': phone,
      'email': email,
      // Trade + experience let staff qualify the lead before calling — before
      // this the lead was only a name and a number.
      if (trades.isNotEmpty) 'trades': trades,
      if (experienceBand != null) 'experienceBand': experienceBand,
      if (attribution != null) 'attribution': attribution,
    });
    final data = result.data;
    return data is Map && data['accountReady'] == true;
  }
}
