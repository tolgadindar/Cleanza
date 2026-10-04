import 'package:cloud_functions/cloud_functions.dart';

import '../core/analytics/attribution_capture_service.dart';

String providerQuickLeadUserMessage(Object error) {
  if (error is FirebaseFunctionsException && error.code == 'invalid-argument') {
    return error.message ?? 'Bilgileri kontrol edip tekrar deneyin.';
  }
  return 'Başvuru gönderilemedi. Lütfen tekrar deneyin.';
}

/// Anonymous "I want to apply" lead capture for the Usta ad funnel — see
/// functions/src/marketplace/provider_quick_lead.ts.
class ProviderQuickLeadService {
  ProviderQuickLeadService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<void> submit({
    required String fullName,
    required String phone,
    List<String> trades = const [],
    String? experienceBand,
  }) async {
    // First-touch campaign attribution (UTM) so cost per usta lead can be
    // measured per campaign — the backend keeps only known, short fields.
    final attribution = await AttributionCaptureService.read();
    await _functions.httpsCallable('submitProviderQuickLead').call({
      'fullName': fullName,
      'phone': phone,
      // Trade + experience let staff qualify the lead before calling — before
      // this the lead was only a name and a number.
      if (trades.isNotEmpty) 'trades': trades,
      if (experienceBand != null) 'experienceBand': experienceBand,
      if (attribution != null) 'attribution': attribution,
    });
  }
}
