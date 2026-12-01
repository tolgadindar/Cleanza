import 'package:cloud_functions/cloud_functions.dart';

import '../core/analytics/attribution_capture_service.dart';

String customerQuickLeadUserMessage(Object error) {
  if (error is FirebaseFunctionsException && error.code == 'invalid-argument') {
    return error.message ?? 'Bilgileri kontrol edip tekrar deneyin.';
  }
  return 'Talebiniz gönderilemedi. Lütfen tekrar deneyin.';
}

/// Anonymous, SMS-free "Cleanza Halletsin" request for the Müşteri ad funnel —
/// see functions/src/marketplace/customer_quick_lead.ts. Creates a CRM lead,
/// never a job (createCustomerJobRequest stays the only job creation path).
class CustomerQuickLeadService {
  CustomerQuickLeadService({FirebaseFunctions? functions})
    : _functionsOverride = functions;

  final FirebaseFunctions? _functionsOverride;

  FirebaseFunctions get _functions =>
      _functionsOverride ?? FirebaseFunctions.instance;

  Future<void> submit({
    required String category,
    required String phone,
    String? fullName,
    String? note,
  }) async {
    // First-touch campaign attribution (UTM) so cost per customer request can
    // be measured per campaign — the backend keeps only known, short fields.
    final attribution = await AttributionCaptureService.read();
    await _functions.httpsCallable('submitCustomerQuickLead').call({
      'category': category,
      'phone': phone,
      if ((fullName ?? '').trim().isNotEmpty) 'fullName': fullName!.trim(),
      if ((note ?? '').trim().isNotEmpty) 'note': note!.trim(),
      if (attribution != null) 'attribution': attribution,
    });
  }
}
